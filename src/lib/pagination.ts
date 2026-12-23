import { z } from "zod";

export const pageSchema = z.object({
  page: z.coerce.number().int().min(1).max(500).catch(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(60).catch(24).default(24),
});
export type PageInput = z.infer<typeof pageSchema>;

export type Page<T> = { items: T[]; total: number; page: number; pageSize: number; pages: number };

export const paged = <T>(items: T[], total: number, { page, pageSize }: PageInput): Page<T> => ({
  items, total, page, pageSize, pages: Math.max(1, Math.ceil(total / pageSize)),
});
export const window = ({ page, pageSize }: PageInput) => ({ skip: (page - 1) * pageSize, take: pageSize });
