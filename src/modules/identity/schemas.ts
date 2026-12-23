import { z } from "zod";
import { market } from "@/config/brand";

const COMMON = new Set(["password123", "1234567890", "qwertyuiop", "password1234", "iloveyou123", "india12345", "admin12345", "welcome123"]);

export const emailSchema = z.string().trim().toLowerCase().pipe(z.email("Enter an email address like name@example.com").max(254));
export const passwordSchema = z
  .string()
  .min(10, "Use at least 10 characters")
  .max(128, "Use at most 128 characters")
  .refine((p) => !COMMON.has(p.toLowerCase()) && new Set(p).size >= 5, "This password is easy to guess. Try a longer phrase.");
export const nameSchema = z.string().trim().min(2, "Enter your name").max(80);
export const phoneSchema = z
  .string()
  .transform((v) => v.replace(/[\s-]/g, "").replace(/^(\+?91|0)(?=\d{10}$)/, ""))
  .pipe(z.string().regex(market.phonePattern, "Enter a 10-digit Indian mobile number"));

export const optionalText = (max: number) =>
  z.string().trim().max(max).nullish().transform((v) => v || null);

export const registerSchema = z.object({
  name: nameSchema,
  email: emailSchema,
  password: passwordSchema,
  phone: z.union([z.literal("").transform(() => null), z.null(), phoneSchema]).optional(),
  acceptPolicies: z.literal(true, "Accept the terms and privacy policy to create an account"),
  marketing: z.boolean().default(false),
});

export const updateProfileSchema = z.object({
  name: nameSchema,
  phone: z.union([z.literal("").transform(() => null), z.null(), phoneSchema]),
});
export const changePasswordSchema = z.object({ currentPassword: z.string().max(128).default(""), newPassword: passwordSchema });
export const emailOnlySchema = z.object({ email: emailSchema });
export const tokenSchema = z.object({ token: z.string().min(20).max(100) });
export const resetPasswordSchema = tokenSchema.extend({ password: passwordSchema });
export const deleteAccountSchema = z.object({
  confirm: z.literal("DELETE", "Type DELETE to confirm"),
  password: z.string().max(128).default(""),
});
export const credentialsSchema = z.object({ email: emailSchema, password: z.string().min(1).max(128) });
