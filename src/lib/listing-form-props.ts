import "server-only";
import { cities } from "@/config/locations";
import { storageDriver } from "@/integrations/storage";
import { getCategoryTree } from "@/modules/categories/service";
import type { Actor } from "@/modules/identity/domain";
import { getOwnSellerProfile, hasActivePayoutAccount } from "@/modules/sellers/service";

/** Everything the listing editor needs besides the listing itself. */
export async function listingFormProps(actor: Actor) {
  const [categories, profile, canSellOnline] = await Promise.all([getCategoryTree(), getOwnSellerProfile(actor), hasActivePayoutAccount(actor.id)]);
  return { categories, cities: cities.map((c) => c.name), actorId: actor.id, direct: storageDriver() === "blob", canPublish: actor.emailVerified, canSellOnline, defaultCity: profile.city };
}
