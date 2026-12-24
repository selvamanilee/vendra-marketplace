import { readFileSync } from "node:fs";
import type { PrismaClient } from "../src/generated/prisma/client";
import type { PolicyType } from "../src/generated/prisma/enums";

type Attr = { key: string; label: string; type: "text" | "number" | "select"; options?: string[]; unit?: string; required?: boolean; filterable?: boolean };
type Cat = { slug: string; name: string; icon: string; description?: string; attributes?: Attr[]; children: { slug: string; name: string; attributes?: Attr[] }[] };

const select = (key: string, label: string, options: string[], required = false): Attr => ({ key, label, type: "select", options, required, filterable: true });
const number = (key: string, label: string, unit?: string, required = false): Attr => ({ key, label, type: "number", unit, required, filterable: true });
const text = (key: string, label: string): Attr => ({ key, label, type: "text" });
const fuel = select("fuel", "Fuel", ["Petrol", "Diesel", "CNG", "Electric", "Hybrid"], true);

export const CATEGORIES: Cat[] = [
  { slug: "phones", name: "Phones", icon: "smartphone", description: "Smartphones, tablets and wearables", children: [
    { slug: "smartphones", name: "Smartphones", attributes: [select("brand", "Brand", ["Apple", "Samsung", "OnePlus", "Xiaomi", "Realme", "Vivo", "Oppo", "Google", "Motorola", "Nothing", "Other"], true), select("storage", "Storage", ["32 GB", "64 GB", "128 GB", "256 GB", "512 GB", "1 TB"], true), text("model", "Model")] },
    { slug: "tablets", name: "Tablets", attributes: [select("brand", "Brand", ["Apple", "Samsung", "Lenovo", "Xiaomi", "Other"], true)] },
    { slug: "wearables", name: "Watches and wearables" }, { slug: "phone-accessories", name: "Phone accessories" },
  ] },
  { slug: "electronics", name: "Electronics", icon: "laptop", description: "Computers, cameras, audio and TVs", children: [
    { slug: "laptops", name: "Laptops and computers", attributes: [select("brand", "Brand", ["Apple", "Dell", "HP", "Lenovo", "Asus", "Acer", "MSI", "Other"], true), number("ram", "Memory", "GB"), number("storageGb", "Storage", "GB")] },
    { slug: "cameras", name: "Cameras and lenses", attributes: [select("brand", "Brand", ["Canon", "Nikon", "Sony", "Fujifilm", "Panasonic", "GoPro", "Other"], true)] },
    { slug: "audio", name: "Audio" }, { slug: "tvs", name: "TVs", attributes: [number("screen", "Screen size", "inches")] }, { slug: "gaming", name: "Gaming" },
  ] },
  { slug: "vehicles", name: "Vehicles", icon: "car", description: "Cars, bikes and scooters", children: [
    { slug: "cars", name: "Cars", attributes: [number("year", "Year", undefined, true), number("km", "Distance driven", "km", true), fuel, select("transmission", "Transmission", ["Manual", "Automatic"], true)] },
    { slug: "motorcycles", name: "Motorcycles", attributes: [number("year", "Year", undefined, true), number("km", "Distance driven", "km", true)] },
    { slug: "scooters", name: "Scooters", attributes: [number("year", "Year", undefined, true), number("km", "Distance driven", "km", true), select("fuel", "Fuel", ["Petrol", "Electric"], true)] },
    { slug: "bicycles", name: "Bicycles", attributes: [select("frame", "Frame size", ["Kids", "Small", "Medium", "Large", "Extra large"])] },
    { slug: "vehicle-parts", name: "Parts and garage tools" },
  ] },
  { slug: "home", name: "Home and furniture", icon: "sofa", description: "Furniture, appliances and decor", children: [
    { slug: "furniture", name: "Furniture", attributes: [select("material", "Material", ["Solid wood", "Engineered wood", "Metal", "Fabric", "Leather", "Cane", "Other"])] },
    { slug: "appliances", name: "Appliances", attributes: [text("brand", "Brand")] }, { slug: "decor", name: "Decor and lighting" }, { slug: "kitchen", name: "Kitchen" }, { slug: "garden", name: "Plants and garden" },
  ] },
  { slug: "fashion", name: "Fashion", icon: "shirt", description: "Clothing, shoes and jewellery", children: [
    { slug: "women", name: "Women", attributes: [text("size", "Size")] }, { slug: "men", name: "Men", attributes: [text("size", "Size")] }, { slug: "shoes", name: "Shoes", attributes: [number("size", "UK size")] }, { slug: "bags", name: "Bags" }, { slug: "jewellery", name: "Jewellery" },
  ] },
  { slug: "hobbies", name: "Books and hobbies", icon: "book", description: "Books, instruments and collectibles", children: [
    { slug: "books", name: "Books", attributes: [text("author", "Author"), select("language", "Language", ["English", "Hindi", "Tamil", "Telugu", "Bengali", "Marathi", "Kannada", "Malayalam", "Gujarati", "Other"])] },
    { slug: "instruments", name: "Musical instruments" }, { slug: "collectibles", name: "Collectibles" }, { slug: "art", name: "Art supplies" },
  ] },
  { slug: "sports", name: "Sports and fitness", icon: "dumbbell", children: [{ slug: "gym", name: "Gym equipment" }, { slug: "cricket", name: "Cricket" }, { slug: "outdoor", name: "Camping and outdoor" }, { slug: "other-sports", name: "Other sports" }] },
  { slug: "kids", name: "Baby and kids", icon: "baby", children: [{ slug: "prams", name: "Prams and car seats" }, { slug: "toys", name: "Toys" }, { slug: "kids-clothing", name: "Kids clothing" }, { slug: "kids-furniture", name: "Kids furniture" }] },
];

const policy = (type: PolicyType, title: string, file: string, requiresConsent = false) => ({ type, title, requiresConsent, body: readFileSync(new URL(`./policies/${file}.md`, import.meta.url), "utf8") });

/** Safe to run on every deploy: it only adds what is missing and never overwrites an admin's edits. */
export async function seedReferenceData(prisma: PrismaClient) {
  for (const [position, { children, attributes, ...parent }] of CATEGORIES.entries()) {
    const row = await prisma.category.upsert({ where: { slug: parent.slug }, update: {}, create: { ...parent, attributes: attributes ?? [], position } });
    for (const [i, child] of children.entries()) {
      await prisma.category.upsert({ where: { slug: child.slug }, update: {}, create: { slug: child.slug, name: child.name, attributes: child.attributes ?? [], icon: parent.icon, parentId: row.id, position: i } });
    }
  }
  const policies = [
    policy("TERMS", "Terms of use", "terms", true), policy("PRIVACY", "Privacy policy", "privacy", true), policy("SELLER_AGREEMENT", "Seller agreement", "seller-agreement", true),
    policy("REFUND", "Cancellation and refund policy", "refund"), policy("PROHIBITED_ITEMS", "Prohibited items", "prohibited-items"), policy("GRIEVANCE", "Grievance redressal", "grievance"), policy("COOKIES", "Cookie policy", "cookies"),
  ];
  for (const p of policies) {
    if (await prisma.policyDocument.count({ where: { type: p.type } })) continue;
    await prisma.policyDocument.create({ data: { ...p, version: 1, status: "PUBLISHED", publishedAt: new Date(), changeNote: "First version" } });
  }
}
