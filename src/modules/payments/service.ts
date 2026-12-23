import "server-only";
import type { z } from "zod";
import { appUrl } from "@/config/env";
import type { Order, Payment, Prisma } from "@/generated/prisma/client";
import type { PaymentProvider, PaymentStatus, RefundStatus } from "@/generated/prisma/enums";
import { db, isUniqueViolation, type Tx } from "@/lib/db";
import { AppError, conflict, forbidden, invalid, notFound, unavailable } from "@/lib/errors";
import { logger } from "@/lib/logger";
import { formatMoney } from "@/lib/money";
import { paged, window, type PageInput } from "@/lib/pagination";
import { checkoutConfig, gatewayFor, GatewayError, WebhookSignatureError, type GatewayEvent, type PaymentState, type RefundState } from "@/integrations/payments";
import { audit } from "@/modules/audit/service";
import { assertCan, can, type Actor } from "@/modules/identity/domain";
import { notify, notifyAdmins } from "@/modules/notifications/service";
import { canPay, paymentStatusAfterRefunds } from "@/modules/orders/domain";
import { confirmPaidOrder, lockOrder, recordEvent } from "@/modules/orders/lifecycle";
import { getActivePayoutAccount } from "@/modules/sellers/service";
import { getSetting } from "@/modules/settings/service";
import { decide, refundable, sellerPart } from "./domain";
import type { refundSchema } from "./schemas";

// ── Checkout ────────────────────────────────────────────────────────

export type Checkout = {
  paymentId: string; provider: PaymentProvider; amountMinor: number; currency: string; orderNumber: string;
  razorpay: { keyId: string; orderId: string } | null;
  cashfree: { sessionId: string; mode: "sandbox" | "production" } | null;
  prefill: { name: string; email: string; phone: string };
};

/** Opens (or resumes) the single live payment attempt for an order. */
export async function startPayment(actor: Actor, orderId: string): Promise<Checkout> {
  const order = await db.order.findFirst({ where: { id: orderId, buyerId: actor.id } });
  if (!order) throw notFound("Order");
  if (!canPay(order) || (order.paymentDueAt && order.paymentDueAt < new Date())) throw conflict("This order can no longer be paid online.");
  const phone = actor.phone ?? (order.shippingAddress as { phone?: string } | null)?.phone;
  if (!phone) throw invalid("Add a mobile number to your account first. The payment provider needs it.");
  const respond = (p: Payment): Checkout => {
    const config = checkoutConfig();
    return {
      paymentId: p.id, provider: p.provider, amountMinor: p.amountMinor, currency: p.currency, orderNumber: order.number,
      razorpay: p.provider === "RAZORPAY" ? { keyId: config.razorpayKeyId!, orderId: p.providerOrderId! } : null,
      cashfree: p.provider === "CASHFREE" ? { sessionId: p.providerSession!, mode: config.cashfreeMode } : null,
      prefill: { name: actor.name, email: actor.email, phone },
    };
  };

  const open = await db.payment.findFirst({ where: { orderId, status: { in: ["CREATED", "PENDING"] } } });
  if (open?.status === "PENDING") return respond(open);
  if (open) {
    if (open.createdAt > new Date(Date.now() - 60_000)) throw conflict("Your payment is being prepared. Try again in a moment.");
    // A crash between our insert and the provider's reply: the buyer never received that attempt, so nobody can pay it.
    await db.payment.updateMany({ where: { id: open.id, status: "CREATED" }, data: { status: "FAILED", failureReason: "Checkout was interrupted" } });
  }

  const commerce = await getSetting("commerce");
  const account = commerce.onlinePaymentsEnabled ? await getActivePayoutAccount(order.sellerId, commerce.preferredProvider) : null;
  if (!account) throw unavailable("This seller cannot accept online payments right now.");
  const gateway = gatewayFor(account.provider);
  // Providers need a minimum validity, so a buyer who starts late gets a short extension, once.
  const dueAt = new Date(Math.max(order.paymentDueAt?.getTime() ?? 0, Date.now() + 20 * 60_000));
  let payment: Payment;
  try {
    payment = await db.payment.create({
      data: { orderId, provider: account.provider, amountMinor: order.totalMinor, currency: order.currency, payoutAccountId: account.providerAccountId!, sellerShareMinor: order.totalMinor - order.platformFeeMinor },
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw conflict("Your payment is being prepared. Try again in a moment.");
    throw error;
  }
  try {
    const created = await gateway.createOrder({
      paymentId: payment.id, orderNumber: order.number, amountMinor: payment.amountMinor, currency: payment.currency,
      sellerShareMinor: payment.sellerShareMinor, payoutAccountId: payment.payoutAccountId,
      buyer: { id: actor.id, name: actor.name, email: actor.email, phone },
      returnUrl: appUrl(`/buyer/orders/${orderId}?payment=${payment.id}`), notifyUrl: appUrl(`/api/v1/webhooks/${account.provider.toLowerCase()}`), expiresAt: dueAt,
    });
    payment = await db.$transaction(async (tx) => {
      const locked = await lockOrder(tx, orderId);
      if (locked.status === "AWAITING_PAYMENT") await tx.order.update({ where: { id: orderId }, data: { paymentDueAt: dueAt } });
      await recordEvent(tx, orderId, "payment-started", actor.id);
      return tx.payment.update({ where: { id: payment.id }, data: { status: "PENDING", providerOrderId: created.providerOrderId, providerSession: created.session } });
    });
    return respond(payment);
  } catch (error) {
    await db.payment.updateMany({ where: { id: payment.id, status: "CREATED" }, data: { status: "FAILED", failureReason: "Checkout could not be opened" } });
    if (!(error instanceof GatewayError)) throw error;
    logger.error("gateway order failed", { provider: account.provider, status: error.status, paymentId: payment.id, error });
    throw unavailable("The payment provider did not respond. You have not been charged. Try again in a minute.");
  }
}

// ── Applying gateway state ──────────────────────────────────────────

/**
 * The one place where a payment changes state. Webhooks, the return from checkout and
 * reconciliation all end here, so replays and races converge on the same result.
 */
export async function applyPaymentState(paymentId: string, state: PaymentState, source: string) {
  const { orderId } = await db.payment.findUniqueOrThrow({ where: { id: paymentId }, select: { orderId: true } });
  const result = await db.$transaction(async (tx) => {
    const order = await lockOrder(tx, orderId);
    const payment = await tx.payment.findUniqueOrThrow({ where: { id: paymentId } });
    const outcome = decide(payment, order, state);
    const paid = { providerPaymentId: state.providerPaymentId, method: state.method, capturedAt: new Date() };
    let refundId: string | null = null;
    if (outcome === "confirm") {
      await tx.payment.update({ where: { id: paymentId }, data: { status: "CAPTURED", failureReason: null, ...paid } });
      await confirmPaidOrder(tx, orderId);
    } else if (outcome === "refund-late") {
      await tx.payment.update({ where: { id: paymentId }, data: { status: "CAPTURED", failureReason: null, ...paid } });
      if (order.paymentStatus === "UNPAID") await tx.order.update({ where: { id: orderId }, data: { paymentStatus: "PAID" } });
      refundId = (await openRefund(tx, paymentId, { reason: "The payment arrived after the order was closed", actorId: null }))?.id ?? null;
    } else if (outcome === "mismatch") {
      await tx.payment.update({ where: { id: paymentId }, data: { status: "MISMATCH", failureReason: `Expected ${payment.amountMinor} ${payment.currency}, received ${state.amountMinor} ${state.currency}`, ...paid } });
      await recordEvent(tx, orderId, "payment-mismatch");
    } else if (outcome === "fail") {
      await tx.payment.update({ where: { id: paymentId }, data: { status: "FAILED", failureReason: state.failureReason } });
    } else if (outcome === "note-failure") {
      await tx.payment.update({ where: { id: paymentId }, data: { failureReason: state.failureReason?.slice(0, 300) } });
    }
    if (!["ignore", "note-failure"].includes(outcome)) {
      await audit({ actorId: null, action: `payment.${outcome}`, entityType: "Payment", entityId: paymentId, metadata: { source, orderId, amountMinor: state.amountMinor } }, tx);
    }
    return { outcome, order, refundId };
  });

  const { outcome, order, refundId } = result;
  if (outcome === "confirm") {
    const amount = formatMoney(order.totalMinor, order.currency);
    await notify({ userId: order.sellerId, type: "order", channel: "orders", title: "You have a paid order", body: `${amount} was paid for “${order.itemTitle}”. Get it ready to hand over or ship.`, href: `/seller/orders/${orderId}` });
    await notify({ userId: order.buyerId, type: "order", channel: "orders", title: "Payment received", body: `Your payment of ${amount} for “${order.itemTitle}” went through.`, href: `/buyer/orders/${orderId}` });
  }
  if (outcome === "mismatch") await notifyAdmins({ type: "payment", title: "A payment amount does not match", body: `Order ${order.number} needs a manual check.`, href: `/admin/orders/${orderId}` });
  if (refundId) await dispatchRefund(refundId);
  return outcome;
}

/** Asks the gateway directly. Used when the buyer returns from checkout; the browser's word is never used. */
export async function syncPayment(paymentId: string, source: string) {
  const payment = await db.payment.findUniqueOrThrow({ where: { id: paymentId } });
  if (!payment.providerOrderId || !["PENDING", "FAILED"].includes(payment.status)) return "ignore" as const;
  const state = await gatewayFor(payment.provider).fetchPayment(payment.providerOrderId);
  await db.payment.update({ where: { id: paymentId }, data: { lastReconciledAt: new Date() } });
  return applyPaymentState(paymentId, state, source);
}

export async function syncOwnPayment(actor: Actor, paymentId: string) {
  const payment = await db.payment.findFirst({ where: { id: paymentId, order: { buyerId: actor.id } }, select: { id: true, orderId: true } });
  if (!payment) throw notFound("Payment");
  try {
    await syncPayment(payment.id, "checkout-return");
  } catch (error) {
    if (!(error instanceof GatewayError)) throw error;
    throw unavailable("We could not reach the payment provider. If you paid, this page updates by itself.");
  }
  const [fresh, order] = await Promise.all([
    db.payment.findUniqueOrThrow({ where: { id: paymentId }, select: { status: true, failureReason: true } }),
    db.order.findUniqueOrThrow({ where: { id: payment.orderId }, select: { status: true, paymentStatus: true } }),
  ]);
  return { payment: fresh.status, failureReason: fresh.failureReason, order: order.status, paymentStatus: order.paymentStatus };
}

// ── Webhooks ────────────────────────────────────────────────────────

export async function receiveWebhook(provider: PaymentProvider, rawBody: string, headers: Headers) {
  let verified;
  try {
    verified = gatewayFor(provider).verifyWebhook(rawBody, headers);
  } catch (error) {
    if (error instanceof WebhookSignatureError || error instanceof SyntaxError) {
      logger.warn("webhook rejected", { provider });
      throw new AppError("UNAUTHENTICATED", "Invalid signature.");
    }
    throw error;
  }
  const { eventId, type, event } = verified;
  const key = { provider_eventId: { provider, eventId } };
  try {
    await db.webhookEvent.create({ data: { provider, eventId, type, payload: (event ?? {}) as Prisma.InputJsonObject } });
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;
    if ((await db.webhookEvent.findUniqueOrThrow({ where: key })).processedAt) return { duplicate: true };
  }
  await processWebhook(provider, eventId, event);
  return { duplicate: false };
}

/** Leaves processedAt empty on failure, so the provider's retry or the reconciler picks it up. */
async function processWebhook(provider: PaymentProvider, eventId: string, event: GatewayEvent | null) {
  const where = { provider_eventId: { provider, eventId } };
  try {
    let note: string | null = null;
    if (event?.kind === "payment") {
      const payment = await db.payment.findUnique({ where: { provider_providerOrderId: { provider, providerOrderId: event.providerOrderId } } });
      if (payment) await applyPaymentState(payment.id, event.state, "webhook");
      else note = "No matching payment";
    } else if (event?.kind === "refund") {
      const refund = await db.refund.findFirst({
        where: { payment: { provider }, OR: [...(event.refundId ? [{ id: event.refundId }] : []), ...(event.state.providerRefundId ? [{ providerRefundId: event.state.providerRefundId }] : [])] },
      });
      if (refund) await applyRefundState(refund.id, event.state, "webhook");
      else note = "No matching refund";
    }
    if (note) logger.warn("webhook unmatched", { provider, eventId, note });
    await db.webhookEvent.update({ where, data: { processedAt: new Date(), error: note } });
  } catch (error) {
    await db.webhookEvent.update({ where, data: { error: String((error as Error).message).slice(0, 500) } });
    throw error;
  }
}

// ── Refunds ─────────────────────────────────────────────────────────

/** Records the decision to refund. The caller must hold the order lock and dispatch after commit. */
export async function openRefund(tx: Tx, paymentId: string, input: { amountMinor?: number; reason: string; actorId: string | null }) {
  const payment = await tx.payment.findUniqueOrThrow({ where: { id: paymentId }, include: { refunds: true } });
  const left = refundable(payment.amountMinor, payment.refunds);
  const amountMinor = input.amountMinor ?? left;
  if (left <= 0) return null;
  if (amountMinor > left) throw invalid(`You can refund up to ${formatMoney(left, payment.currency)}.`, { amount: `The most you can refund is ${formatMoney(left, payment.currency)}` });
  const refund = await tx.refund.create({ data: { paymentId, orderId: payment.orderId, amountMinor, reason: input.reason, requestedById: input.actorId } });
  await recordEvent(tx, payment.orderId, "refund-requested", input.actorId, `${formatMoney(amountMinor, payment.currency)}: ${input.reason}`);
  await audit({ actorId: input.actorId, action: "refund.requested", entityType: "Refund", entityId: refund.id, metadata: { orderId: payment.orderId, amountMinor, reason: input.reason } }, tx);
  return refund;
}

/**
 * Sends a refund to the gateway. If an earlier attempt had an unknown outcome, the gateway
 * is asked first whether it already has this refund, so money is never sent twice.
 */
export async function dispatchRefund(refundId: string): Promise<void> {
  const claimed = await db.refund.updateMany({
    where: { id: refundId, status: "REQUESTED", OR: [{ attempts: 0 }, { updatedAt: { lt: new Date(Date.now() - 60_000) } }] }, data: { attempts: { increment: 1 } },
  });
  if (!claimed.count) return;
  const refund = await db.refund.findUniqueOrThrow({ where: { id: refundId }, include: { payment: true } });
  const { payment } = refund;
  const input = {
    refundId, providerOrderId: payment.providerOrderId!, providerPaymentId: payment.providerPaymentId!, amountMinor: refund.amountMinor,
    sellerShareMinor: sellerPart(refund.amountMinor, payment), payoutAccountId: payment.payoutAccountId, note: refund.reason,
  };
  let state: RefundState;
  try {
    const gateway = gatewayFor(payment.provider);
    const known = refund.attempts > 1 ? await gateway.fetchRefund(input) : null;
    state = known ?? (await gateway.createRefund(input));
  } catch (error) {
    if (error instanceof GatewayError && error.rejected) state = { status: "FAILED", failureReason: error.message };
    else {
      logger.error("refund not sent, will retry", { refundId, error });
      return;
    }
  }
  await applyRefundState(refundId, state, "dispatch");
}

export async function applyRefundState(refundId: string, state: RefundState, source: string) {
  const { orderId } = await db.refund.findUniqueOrThrow({ where: { id: refundId }, select: { orderId: true } });
  const change = await db.$transaction(async (tx) => {
    const order = await lockOrder(tx, orderId);
    const refund = await tx.refund.findUniqueOrThrow({ where: { id: refundId } });
    if (refund.status === "PROCESSED" || (refund.status === state.status && refund.providerRefundId)) return null;
    await tx.refund.update({
      where: { id: refundId },
      data: { status: state.status, failureReason: state.failureReason?.slice(0, 300) ?? null, ...(state.providerRefundId && { providerRefundId: state.providerRefundId }), ...(state.status === "PROCESSED" && { processedAt: new Date() }) },
    });
    if (state.status === "PENDING") return null;
    const [captured, refunded] = [
      await tx.payment.aggregate({ where: { orderId, status: "CAPTURED" }, _sum: { amountMinor: true } }),
      await tx.refund.aggregate({ where: { orderId, status: "PROCESSED" }, _sum: { amountMinor: true } }),
    ];
    await tx.order.update({ where: { id: orderId }, data: { paymentStatus: paymentStatusAfterRefunds(captured._sum.amountMinor ?? 0, refunded._sum.amountMinor ?? 0) } });
    await recordEvent(tx, orderId, state.status === "PROCESSED" ? "refund-processed" : "refund-failed", null, formatMoney(refund.amountMinor, order.currency));
    await audit({ actorId: null, action: `refund.${state.status.toLowerCase()}`, entityType: "Refund", entityId: refundId, metadata: { source, orderId } }, tx);
    return { order, refund };
  });
  if (!change) return;
  const { order, refund } = change;
  if (state.status === "PROCESSED") {
    await notify({ userId: order.buyerId, type: "refund", channel: "orders", title: "Your refund is on its way", body: `${formatMoney(refund.amountMinor, order.currency)} for “${order.itemTitle}” was refunded. Banks usually take 5 to 7 working days to show it.`, href: `/buyer/orders/${orderId}` });
  } else {
    await notifyAdmins({ type: "refund", title: "A refund failed", body: `Order ${order.number}: ${state.failureReason ?? "no reason given"}.`, href: `/admin/orders/${orderId}` });
  }
}

export async function refundOrder(actor: Actor, orderId: string, input: z.output<typeof refundSchema>) {
  const order = await db.order.findUnique({ where: { id: orderId } });
  if (!order || (order.sellerId !== actor.id && !can(actor, "admin:payments"))) throw notFound("Order");
  if (order.paymentMethod !== "ONLINE") throw forbidden("You were paid directly for this order, so refund the buyer directly too.");
  const refund = await db.$transaction(async (tx) => {
    await lockOrder(tx, orderId);
    const payment = await tx.payment.findFirst({ where: { orderId, status: "CAPTURED" }, orderBy: { capturedAt: "asc" } });
    const refund = payment && (await openRefund(tx, payment.id, { amountMinor: input.amount, reason: input.reason, actorId: actor.id }));
    if (!refund) throw conflict("There is nothing left to refund on this order.");
    return refund;
  });
  await dispatchRefund(refund.id);
  return db.refund.findUniqueOrThrow({ where: { id: refund.id }, select: { id: true, status: true, amountMinor: true } });
}

/** Refunds whatever is captured on a cancelled order. Runs inside the cancelling transaction. */
export async function openRefundsForCancellation(tx: Tx, order: Order, reason: string, actorId: string | null): Promise<string[]> {
  const payments = await tx.payment.findMany({ where: { orderId: order.id, status: "CAPTURED" } });
  const ids: string[] = [];
  for (const p of payments) {
    const refund = await openRefund(tx, p.id, { reason, actorId });
    if (refund) ids.push(refund.id);
  }
  return ids;
}

// ── Reconciliation ──────────────────────────────────────────────────

/** Compares every unsettled record with the gateway and repairs the difference. */
export async function reconcile(trigger: string, options: { olderThanMinutes?: number; take?: number } = {}) {
  const { olderThanMinutes = 5, take = 100 } = options;
  const run = await db.reconciliationRun.create({ data: { trigger } });
  const cutoff = new Date(Date.now() - olderThanMinutes * 60_000);
  const details: { kind: string; id: string; result: string }[] = [];
  const tally = { checked: 0, corrected: 0, mismatched: 0, errors: 0 };
  const attempt = async (kind: string, id: string, work: () => Promise<string>) => {
    tally.checked++;
    try {
      const result = await work();
      if (result === "mismatch") tally.mismatched++;
      else if (result !== "ignore" && result !== "note-failure") tally.corrected++;
      else return;
      details.push({ kind, id, result });
    } catch (error) {
      tally.errors++;
      details.push({ kind, id, result: `error: ${(error as Error).message}`.slice(0, 200) });
      logger.error("reconciliation item failed", { kind, id, error });
    }
  };

  const events = await db.webhookEvent.findMany({ where: { processedAt: null, receivedAt: { lte: cutoff } }, orderBy: { receivedAt: "asc" }, take });
  for (const e of events) {
    await attempt("webhook", e.eventId, async () => {
      const event = e.payload as unknown as Partial<GatewayEvent>;
      await processWebhook(e.provider, e.eventId, event.kind ? (event as GatewayEvent) : null);
      return "reprocessed";
    });
  }
  // Least recently checked first, so one stuck row cannot starve the others.
  const payments = await db.payment.findMany({ where: { status: "PENDING", createdAt: { lte: cutoff } }, include: { order: true }, orderBy: [{ lastReconciledAt: { sort: "asc", nulls: "first" } }, { createdAt: "asc" }], take });
  for (const p of payments) {
    await attempt("payment", p.id, async () => {
      const outcome = await syncPayment(p.id, trigger);
      const abandoned = p.order.status === "CANCELLED" && p.createdAt < new Date(Date.now() - 86_400_000);
      if (["ignore", "note-failure"].includes(outcome) && abandoned) return applyPaymentState(p.id, { status: "FAILED", failureReason: "Not paid before the order closed" }, trigger);
      return outcome;
    });
  }
  const refunds = await db.refund.findMany({ where: { status: { in: ["REQUESTED", "PENDING"] }, updatedAt: { lte: cutoff } }, include: { payment: true }, orderBy: { updatedAt: "asc" }, take });
  for (const r of refunds) {
    await attempt("refund", r.id, async () => {
      if (r.status === "REQUESTED") await dispatchRefund(r.id);
      else {
        const state = await gatewayFor(r.payment.provider).fetchRefund({ refundId: r.id, providerOrderId: r.payment.providerOrderId!, providerPaymentId: r.payment.providerPaymentId! });
        if (state) await applyRefundState(r.id, state, trigger);
      }
      const after = await db.refund.update({ where: { id: r.id }, data: { updatedAt: new Date() } });
      return after.status === r.status ? "ignore" : after.status.toLowerCase();
    });
  }
  return db.reconciliationRun.update({ where: { id: run.id }, data: { ...tally, details, finishedAt: new Date() } });
}

export async function reconcileNow(actor: Actor) {
  assertCan(actor, "admin:payments");
  await audit({ actorId: actor.id, action: "payments.reconciled", entityType: "ReconciliationRun" });
  return reconcile("admin", { olderThanMinutes: 0, take: 50 });
}

/** An admin has checked a mismatched payment with the provider and returns all of it. */
export async function resolveMismatch(actor: Actor, paymentId: string) {
  assertCan(actor, "admin:payments");
  const { orderId, status, provider, providerOrderId } = await db.payment.findUniqueOrThrow({ where: { id: paymentId } }).catch(() => { throw notFound("Payment"); });
  if (status !== "MISMATCH") throw conflict("This payment is not waiting for a check.");
  const actual = await gatewayFor(provider).fetchPayment(providerOrderId!);
  if (actual.status !== "CAPTURED" || !actual.amountMinor) throw conflict("The provider does not show a captured payment.");
  const refund = await db.$transaction(async (tx) => {
    await lockOrder(tx, orderId);
    // Record what was really received, so that exactly that amount goes back.
    await tx.payment.update({ where: { id: paymentId }, data: { status: "CAPTURED", amountMinor: actual.amountMinor, sellerShareMinor: { set: Math.min(actual.amountMinor!, (await tx.payment.findUniqueOrThrow({ where: { id: paymentId } })).sellerShareMinor) } } });
    return openRefund(tx, paymentId, { reason: "The amount received did not match the order", actorId: actor.id });
  });
  if (refund) await dispatchRefund(refund.id);
  return { refundId: refund?.id ?? null };
}

// ── Administration ──────────────────────────────────────────────────

export async function listPayments(actor: Actor, filter: PageInput & { status?: PaymentStatus }) {
  assertCan(actor, "admin:payments");
  const where = filter.status ? { status: filter.status } : {};
  const [items, total] = await Promise.all([
    db.payment.findMany({ where, orderBy: { createdAt: "desc" }, ...window(filter), include: { order: { select: { id: true, number: true, itemTitle: true } }, refunds: { select: { amountMinor: true, status: true } } } }),
    db.payment.count({ where }),
  ]);
  return paged(items, total, filter);
}

export async function listRefunds(actor: Actor, statuses: RefundStatus[]) {
  assertCan(actor, "admin:payments");
  return db.refund.findMany({ where: { status: { in: statuses } }, orderBy: { createdAt: "desc" }, take: 100, include: { order: { select: { id: true, number: true } }, payment: { select: { provider: true, currency: true } } } });
}

export async function getPaymentHealth(actor: Actor) {
  assertCan(actor, "admin:payments");
  const [runs, unprocessed, mismatched] = await Promise.all([
    db.reconciliationRun.findMany({ orderBy: { startedAt: "desc" }, take: 10 }),
    db.webhookEvent.count({ where: { processedAt: null } }),
    db.payment.findMany({ where: { status: "MISMATCH" }, include: { order: { select: { id: true, number: true } } } }),
  ]);
  return { runs, unprocessed, mismatched };
}
