import type { NextConfig } from "next";

const config: NextConfig = {
  poweredByHeader: false,
  agentRules: false,
  experimental: { agentUpgrade: false },
  serverExternalPackages: ["sharp", "pg"],
  // Read at run time to draw the brand name on photos. Servers have no fonts of their own.
  outputFileTracingIncludes: { "/api/v1/media": ["./node_modules/@fontsource/anek-latin/files/anek-latin-latin-700-normal.woff"] },
  images: {
    localPatterns: [{ pathname: "/api/v1/media/files/**" }, { pathname: "/samples/**" }],
    remotePatterns: [{ protocol: "https", hostname: "*.public.blob.vercel-storage.com" }],
    formats: ["image/avif", "image/webp"],
    minimumCacheTTL: 86_400,
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Strict-Transport-Security", value: "max-age=63072000" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: 'camera=(self), geolocation=(), microphone=(), payment=(self "https://api.razorpay.com" "https://checkout.razorpay.com" "https://sdk.cashfree.com")' },
          // The payment providers open pop-ups for some banks, so those may keep their opener.
          { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
        ],
      },
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache" }, { key: "Service-Worker-Allowed", value: "/" }] },
    ];
  },
};
export default config;
