/* eslint-disable @typescript-eslint/no-explicit-any -- this fake reads arbitrary JSON as the providers would */
import { createHmac, randomUUID } from "node:crypto";
import { createServer, type IncomingMessage, type Server } from "node:http";

type Pay = { id: string; amount: number; currency: string; status: string; method: string };
type Rfnd = { id: string; amount: number; status: string; receipt: string; body: Record<string, unknown> };

/**
 * A local HTTP server that speaks the Razorpay and Cashfree wire formats, as defined by the
 * types in their official SDKs. It lets the real adapters be tested over real HTTP.
 */
export class TestGateway {
  private server?: Server;
  readonly orders = new Map<string, { body: Record<string, any>; payments: Pay[]; refunds: Rfnd[]; status: string }>();
  readonly requests: { method: string; path: string; body: any; headers: IncomingMessage["headers"] }[] = [];
  /** "down" replies 500. "drop-refund-reply" performs the refund, then replies 500. */
  mode: "ok" | "down" | "drop-refund-reply" | "reject-refund" = "ok";
  refundStatus = "processed";

  /** The most recent order opened at the provider. */
  latest = () => [...this.orders.keys()].at(-1)!;
  start = (port = Number(new URL(process.env.PAYMENTS_TEST_BASE_URL!).port)) => new Promise<void>((resolve) => {
    this.server = createServer(async (req, res) => {
      const chunks: Buffer[] = [];
      for await (const c of req) chunks.push(c as Buffer);
      const body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : undefined;
      const path = req.url!.split("?")[0]!;
      this.requests.push({ method: req.method!, path, body, headers: req.headers });
      const [status, reply] = this.handle(req.method!, path, body);
      res.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(reply));
    }).listen(port, "127.0.0.1", resolve);
  });
  stop = () => new Promise((r) => this.server!.close(r));
  reset() { this.orders.clear(); this.requests.length = 0; this.mode = "ok"; this.refundStatus = "processed"; }

  private handle(method: string, path: string, body: any): [number, unknown] {
    if (this.mode === "down") return [500, {}];
    const all = () => [...this.orders.values()];
    let m: RegExpMatchArray | null;
    if (path === "/v1/orders" && method === "POST") {
      const id = `order_${randomUUID().slice(0, 14)}`;
      this.orders.set(id, { body, payments: [], refunds: [], status: "created" });
      return [200, { id, ...body }];
    }
    if ((m = path.match(/^\/v1\/orders\/([^/]+)\/payments$/))) return [200, { items: this.orders.get(m[1]!)!.payments.map((p) => ({ ...p, order_id: m![1] })) }];
    if ((m = path.match(/^\/v1\/payments\/([^/]+)\/refunds$/))) {
      const o = all().find((x) => x.payments.some((p) => p.id === m![1]))!;
      return [200, { items: o.refunds.map((r) => ({ id: r.id, amount: r.amount, status: r.status, receipt: r.receipt, notes: { refund_id: r.receipt } })) }];
    }
    if ((m = path.match(/^\/v1\/payments\/([^/]+)\/refund$/)) && method === "POST") {
      if (this.mode === "reject-refund") return [400, { error: { description: "The payment has been fully refunded already" } }];
      const o = all().find((x) => x.payments.some((p) => p.id === m![1]))!;
      const r = { id: `rfnd_${randomUUID().slice(0, 10)}`, amount: body.amount, status: this.refundStatus, receipt: body.receipt, body };
      o.refunds.push(r);
      return this.mode === "drop-refund-reply" ? [500, {}] : [200, { id: r.id, amount: r.amount, status: r.status, receipt: r.receipt, notes: body.notes }];
    }
    if (path === "/pg/orders" && method === "POST") {
      this.orders.set(body.order_id, { body, payments: [], refunds: [], status: "ACTIVE" });
      return [200, { order_id: body.order_id, payment_session_id: `session_${body.order_id}`, order_status: "ACTIVE" }];
    }
    if ((m = path.match(/^\/pg\/orders\/([^/]+)$/))) return [200, { order_id: m[1], order_status: this.orders.get(m[1]!)!.status }];
    if ((m = path.match(/^\/pg\/orders\/([^/]+)\/payments$/))) {
      return [200, this.orders.get(m[1]!)!.payments.map((p) => ({ cf_payment_id: p.id, payment_status: p.status === "captured" ? "SUCCESS" : "FAILED", order_amount: p.amount / 100, order_currency: p.currency, payment_group: p.method }))];
    }
    if ((m = path.match(/^\/pg\/orders\/([^/]+)\/refunds$/))) {
      const o = this.orders.get(m[1]!)!;
      const view = (r: Rfnd) => ({ cf_refund_id: r.id, refund_id: r.receipt, refund_status: r.status === "processed" ? "SUCCESS" : r.status.toUpperCase() });
      if (method === "GET") return [200, o.refunds.map(view)];
      const r = { id: randomUUID().slice(0, 8), amount: Math.round(body.refund_amount * 100), status: this.refundStatus, receipt: body.refund_id, body };
      o.refunds.push(r);
      return [200, view(r)];
    }
    return [404, { error: { description: "unknown path" } }];
  }

  /** The buyer completes checkout at the provider. */
  pay(providerOrderId: string, over: Partial<Pay> = {}): Pay {
    const o = this.orders.get(providerOrderId)!;
    const amount = o.body.amount ?? Math.round(o.body.order_amount * 100);
    const p = { id: `pay_${randomUUID().slice(0, 14)}`, amount, currency: "INR", status: "captured", method: "upi", ...over };
    o.payments.push(p);
    return p;
  }
  razorpayWebhook(event: string, payload: unknown, eventId: string = randomUUID(), secret = "rzp_webhook") {
    const raw = JSON.stringify({ event, payload });
    return { raw, headers: new Headers({ "x-razorpay-signature": createHmac("sha256", secret).update(raw).digest("hex"), "x-razorpay-event-id": eventId }) };
  }
  cashfreeWebhook(type: string, data: unknown, secret = "cf_secret") {
    const raw = JSON.stringify({ type, data });
    const ts = String(Date.now());
    return { raw, headers: new Headers({ "x-webhook-timestamp": ts, "x-webhook-signature": createHmac("sha256", secret).update(ts + raw).digest("base64") }) };
  }
}
