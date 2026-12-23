import type { CategoryAttribute } from "./schemas";

export type AttributeValues = Record<string, string | number>;

/** Checks submitted attributes against the category definition and drops unknown keys. */
export function validateAttributes(defs: CategoryAttribute[], input: Record<string, unknown>): { values: AttributeValues; errors: Record<string, string> } {
  const values: AttributeValues = {};
  const errors: Record<string, string> = {};
  for (const def of defs) {
    const raw = input[def.key];
    const text = raw === null || raw === undefined ? "" : String(raw).trim();
    const field = `attributes.${def.key}`;
    if (!text) {
      if (def.required) errors[field] = `Add the ${def.label.toLowerCase()}`;
      continue;
    }
    if (def.type === "number") {
      const n = Number(text);
      if (!Number.isFinite(n) || n < 0 || n > 1e9) errors[field] = `${def.label} must be a positive number`;
      else values[def.key] = n;
    } else if (def.type === "select" && !def.options.includes(text)) {
      errors[field] = `Choose one of the listed options`;
    } else if (text.length > 80) {
      errors[field] = "Use at most 80 characters";
    } else {
      values[def.key] = text;
    }
  }
  return { values, errors };
}

/** True if placing `id` under `parentId` would create a loop or a third level. */
export function breaksTree(id: string | null, parentId: string | null, rows: { id: string; parentId: string | null }[]): boolean {
  if (!parentId) return false;
  const parent = rows.find((r) => r.id === parentId);
  return !parent || parent.id === id || parent.parentId !== null || rows.some((r) => id !== null && r.parentId === id);
}
