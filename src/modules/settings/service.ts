import "server-only";
import { db } from "@/lib/db";
import { invalid } from "@/lib/errors";
import { fieldErrors } from "@/lib/validation";
import { audit } from "@/modules/audit/service";
import { assertCan, type Actor } from "@/modules/identity/domain";
import { settingSchemas, type SettingKey, type Settings } from "./schemas";

export async function getSetting<K extends SettingKey>(key: K): Promise<Settings[K]> {
  const row = await db.setting.findUnique({ where: { key } });
  const parsed = settingSchemas[key].safeParse(row?.value ?? {});
  // An unreadable value (for example after a schema change) falls back to safe defaults.
  return (parsed.success ? parsed.data : settingSchemas[key].parse({})) as Settings[K];
}

export async function getAllSettings(actor: Actor): Promise<Settings> {
  assertCan(actor, "admin:settings");
  const [moderation, commerce, grievance, business] = await Promise.all([
    getSetting("moderation"), getSetting("commerce"), getSetting("grievance"), getSetting("business"),
  ]);
  return { moderation, commerce, grievance, business };
}

export async function updateSetting(actor: Actor, key: SettingKey, input: unknown) {
  assertCan(actor, "admin:settings");
  const parsed = settingSchemas[key].safeParse(input);
  if (!parsed.success) throw invalid("Check the highlighted fields.", fieldErrors(parsed.error));
  const before = await getSetting(key);
  await db.$transaction(async (tx) => {
    await tx.setting.upsert({
      where: { key },
      create: { key, value: parsed.data, updatedById: actor.id },
      update: { value: parsed.data, updatedById: actor.id },
    });
    await audit({ actorId: actor.id, action: "settings.updated", entityType: "Setting", entityId: key, metadata: { before, after: parsed.data } }, tx);
  });
  return parsed.data;
}
