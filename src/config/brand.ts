/** Everything that names the product. Change the environment, not the code. */
export const brand = {
  name: process.env.NEXT_PUBLIC_BRAND_NAME || "Vendra",
  tagline: process.env.NEXT_PUBLIC_BRAND_TAGLINE || "Buy it from someone nearby",
  description:
    "Buy and sell new and used things across India. Message the seller, agree a price, and pay in person or online.",
  supportEmail: process.env.NEXT_PUBLIC_SUPPORT_EMAIL || "support@example.com",
  themeColor: { light: "#0f4a36", dark: "#0c1f18" },
} as const;

/** The launch market. Adding a market means adding a row here and its locations. */
export const market = {
  country: "IN",
  currency: "INR",
  locale: "en-IN",
  timeZone: "Asia/Kolkata",
  phonePattern: /^[6-9]\d{9}$/,
  postcodePattern: /^[1-9]\d{5}$/,
} as const;
