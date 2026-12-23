import { z } from "zod";

export const settingSchemas = {
  moderation: z.object({
    /** ALL: a person reviews every listing. FLAGGED_ONLY: clean listings publish at once. */
    mode: z.enum(["ALL", "FLAGGED_ONLY"]).default("ALL"),
    blockedKeywords: z.array(z.string().trim().toLowerCase().min(2).max(60)).max(500).default([
      "gun", "pistol", "rifle", "ammunition", "explosive", "firecracker", "ganja", "cannabis", "charas", "cocaine", "heroin",
      "ivory", "tiger skin", "pangolin", "sandalwood log", "kidney", "human organ", "prescription drug", "steroid", "e-cigarette",
      "vape", "fake id", "driving licence", "aadhaar card", "pan card", "lottery ticket", "first copy", "replica", "voter id",
      "radio jammer", "antique idol", "satellite phone",
    ]),
  }),
  commerce: z.object({
    onlinePaymentsEnabled: z.boolean().default(true),
    preferredProvider: z.enum(["RAZORPAY", "CASHFREE"]).default("RAZORPAY"),
    /** 250 = 2.5%. Taken only from online payments, as a split at the provider. */
    platformFeeBps: z.coerce.number().int().min(0).max(3000).default(0),
    requestExpiryHours: z.coerce.number().int().min(1).max(336).default(48),
    paymentWindowMinutes: z.coerce.number().int().min(20).max(1440).default(30),
    autoCompleteDays: z.coerce.number().int().min(1).max(90).default(14),
    listingLifetimeDays: z.coerce.number().int().min(7).max(365).default(60),
  }),
  grievance: z.object({
    officerName: z.string().trim().max(120).default(""),
    officerEmail: z.union([z.literal(""), z.email()]).default(""),
    officerPhone: z.string().trim().max(30).default(""),
    officeAddress: z.string().trim().max(400).default(""),
    acknowledgeHours: z.coerce.number().int().min(1).max(720).default(24),
    resolveDays: z.coerce.number().int().min(1).max(90).default(15),
  }),
  business: z.object({
    legalName: z.string().trim().max(200).default(""),
    registeredAddress: z.string().trim().max(400).default(""),
    registrationNumber: z.string().trim().max(60).default(""),
  }),
};

export type SettingKey = keyof typeof settingSchemas;
export type Settings = { [K in SettingKey]: z.output<(typeof settingSchemas)[K]> };
export const settingKeySchema = z.enum(Object.keys(settingSchemas) as [SettingKey, ...SettingKey[]]);
