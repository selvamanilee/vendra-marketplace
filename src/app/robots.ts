import type { MetadataRoute } from "next";
import { appUrl } from "@/config/env";
export const dynamic = "force-dynamic";
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/buyer", "/seller", "/admin", "/account", "/consent"] }, sitemap: appUrl("/sitemap.xml") };
}
