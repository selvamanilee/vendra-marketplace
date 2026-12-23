import "server-only";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { brand } from "@/config/brand";
import { env, localDataDir, localDriversAllowed } from "@/config/env";

export type Email = {
  to: string;
  subject: string;
  heading: string;
  paragraphs: string[];
  action?: { label: string; url: string };
};

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function renderEmail(mail: Email) {
  const text = [mail.heading, ...mail.paragraphs, mail.action && `${mail.action.label}: ${mail.action.url}`, brand.name].filter(Boolean).join("\n\n");
  const html = `<!doctype html><html lang="en"><body style="margin:0;background:#eef3f0;padding:32px 16px;font:16px/1.6 system-ui,sans-serif;color:#14211b">
<div style="max-width:520px;margin:auto;background:#fff;border-radius:12px;padding:32px">
<p style="margin:0 0 24px;font-weight:700;color:#0f4a36">${escape(brand.name)}</p>
<h1 style="margin:0 0 16px;font-size:22px;line-height:1.3">${escape(mail.heading)}</h1>
${mail.paragraphs.map((p) => `<p style="margin:0 0 16px">${escape(p)}</p>`).join("\n")}
${mail.action ? `<p style="margin:24px 0"><a href="${escape(mail.action.url)}" style="background:#0f4a36;color:#fff;text-decoration:none;padding:12px 20px;border-radius:8px;display:inline-block">${escape(mail.action.label)}</a></p>` : ""}
</div></body></html>`;
  return { text, html };
}

export async function sendEmail(mail: Email): Promise<void> {
  const e = env();
  const { text, html } = renderEmail(mail);
  if (e.RESEND_API_KEY && e.EMAIL_FROM) {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${e.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: e.EMAIL_FROM, to: [mail.to], subject: mail.subject, html, text }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`Email provider responded ${res.status}`);
    return;
  }
  if (!localDriversAllowed()) throw new Error("Email is not configured. Set RESEND_API_KEY and EMAIL_FROM.");
  const dir = path.join(localDataDir(), "mail");
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, `${Date.now()}-${Math.random().toString(36).slice(2, 7)}.json`), JSON.stringify({ ...mail, text }, null, 2));
}
