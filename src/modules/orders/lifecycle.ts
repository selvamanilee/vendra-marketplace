import "server-only";
import type { Order } from "@/generated/prisma/client";
import type { Tx } from "@/lib/db";
import { notFound } from "@/lib/errors";

/** Row lock: every change to an order or its money takes this first, so changes are serialised. */
export async function lockOrder(tx: Tx, orderId: string): Promise<Order> {
  await tx.$queryRaw`SELECT 1 FROM "Order" WHERE "id" = ${orderId} FOR UPDATE`;
  const order = await tx.order.findUnique({ where: { id: orderId } });
  if (!order) throw notFound("Order");
  return order;
}

export const recordEvent = (tx: Tx, orderId: string, type: string, actorId: string | null = null, note: string | null = null) =>
  tx.orderEvent.create({ data: { orderId, type, actorId, note } });

export const confirmPaidOrder = async (tx: Tx, orderId: string) => {
  await tx.order.update({ where: { id: orderId }, data: { status: "CONFIRMED", paymentStatus: "PAID", confirmedAt: new Date(), paymentDueAt: null } });
  await recordEvent(tx, orderId, "paid");
};
