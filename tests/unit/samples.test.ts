import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { reviewFlags } from "@/modules/listings/domain";
import { settingSchemas } from "@/modules/settings/schemas";
import { CATEGORIES } from "../../prisma/reference-data";
import { SAMPLE_PRODUCTS } from "../../prisma/sample-products";

describe("sample listings", () => {
  it.each(CATEGORIES.map((c) => c.slug))("has at least 50 in %s", (slug) => {
    expect(SAMPLE_PRODUCTS.filter((p) => p.parent === slug).length).toBeGreaterThanOrEqual(50);
  });
  it("are distinct, belong to a real category and pass the site's own rules", () => {
    expect(new Set(SAMPLE_PRODUCTS.map((p) => p.id)).size).toBe(SAMPLE_PRODUCTS.length);
    const { blockedKeywords } = settingSchemas.moderation.parse({});
    for (const p of SAMPLE_PRODUCTS) {
      const category = CATEGORIES.find((c) => c.slug === p.parent)!.children.find((c) => c.slug === p.category);
      expect(category, p.title).toBeDefined();
      for (const a of category!.attributes ?? []) {
        const value = p.attributes[a.key];
        if (a.required) expect(value, `${p.title}: ${a.key}`).toBeTruthy();
        if (value !== undefined && a.type === "select") expect(a.options, p.title).toContain(value);
        if (value !== undefined && a.type === "number") expect(value, p.title).toSatisfy(Number.isFinite);
      }
      expect(reviewFlags({ title: p.title, description: "", priceMinor: p.rupees * 100 }, blockedKeywords), p.title).toEqual([]);
      for (const n of [1, 2, 3]) expect(existsSync(`public/samples/${p.art}-${n}.webp`), p.art).toBe(true);
    }
  });
});
