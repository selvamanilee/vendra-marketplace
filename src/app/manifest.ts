import type { MetadataRoute } from "next";
import { brand } from "@/config/brand";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/", name: brand.name, short_name: brand.name, description: brand.description, start_url: "/", scope: "/", display: "standalone",
    background_color: "#eef3f0", theme_color: brand.themeColor.light, lang: "en-IN", categories: ["shopping"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }, { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [{ name: "Sell something", url: "/seller/listings/new" }, { name: "Search", url: "/search" }],
  };
}
