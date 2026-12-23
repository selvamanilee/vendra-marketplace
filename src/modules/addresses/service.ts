import "server-only";
import type { z } from "zod";
import { db } from "@/lib/db";
import { conflict, notFound } from "@/lib/errors";
import type { Actor } from "@/modules/identity/domain";
import type { addressSchema } from "./schemas";

export const listAddresses = (actor: Actor) => db.address.findMany({ where: { userId: actor.id }, orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }] });

export async function saveAddress(actor: Actor, id: string | null, input: z.output<typeof addressSchema>) {
  return db.$transaction(async (tx) => {
    const count = await tx.address.count({ where: { userId: actor.id } });
    if (!id && count >= 10) throw conflict("You can save up to 10 addresses. Delete one first.");
    if (id && !(await tx.address.findFirst({ where: { id, userId: actor.id } }))) throw notFound("Address");
    const isDefault = input.isDefault || (!id && count === 0);
    if (isDefault) await tx.address.updateMany({ where: { userId: actor.id }, data: { isDefault: false } });
    const data = { ...input, isDefault };
    return id ? tx.address.update({ where: { id }, data }) : tx.address.create({ data: { ...data, userId: actor.id } });
  });
}

export async function deleteAddress(actor: Actor, id: string) {
  const { count } = await db.address.deleteMany({ where: { id, userId: actor.id } });
  if (!count) throw notFound("Address");
  return { deleted: true };
}

/** A frozen copy for an order; later edits to the address book must not change it. */
export async function snapshotAddress(actor: Actor, id: string) {
  const a = await db.address.findFirst({ where: { id, userId: actor.id } });
  if (!a) throw notFound("Address");
  return { recipient: a.recipient, phone: a.phone, line1: a.line1, line2: a.line2, city: a.city, state: a.state, pincode: a.pincode, country: a.country };
}
export type AddressSnapshot = Awaited<ReturnType<typeof snapshotAddress>>;
