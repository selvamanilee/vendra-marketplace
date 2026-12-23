/** One point per calendar day, including days with no activity. */
export function fillDays(rows: { day: string; value: number }[], days: number, today: string): { day: string; value: number }[] {
  const values = new Map(rows.map((r) => [r.day, r.value]));
  const end = Date.parse(`${today}T00:00:00Z`);
  return Array.from({ length: days }, (_, i) => {
    const day = new Date(end - (days - 1 - i) * 86_400_000).toISOString().slice(0, 10);
    return { day, value: values.get(day) ?? 0 };
  });
}
export const percentChange = (now: number, before: number): number | null => (before === 0 ? null : Math.round(((now - before) / before) * 100));
