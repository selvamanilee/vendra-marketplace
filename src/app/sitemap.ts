import type { MetadataRoute } from "next";
import { appUrl } from "@/config/env";
import { getSitemapListings } from "@/modules/listings/service";
import { policySlug } from "@/modules/policies/domain";
import { getPublishedPolicies } from "@/modules/policies/service";

export const dynamic = "force-dynamic";
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [listings, policies] = await Promise.all([getSitemapListings(), getPublishedPolicies()]);
  return [
    { url: appUrl("/"), changeFrequency: "hourly", priority: 1 }, { url: appUrl("/search"), changeFrequency: "hourly" },
    ...listings.map((l) => ({ url: appUrl(`/l/${l.slug}`), lastModified: l.updatedAt })),
    ...policies.map((p) => ({ url: appUrl(`/legal/${policySlug(p.type)}`), lastModified: p.publishedAt ?? undefined })),
  ];
}
