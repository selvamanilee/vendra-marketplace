import { NextResponse } from "next/server";
import { checkDatabase } from "@/modules/maintenance/service";

export const dynamic = "force-dynamic";

export async function GET() {
  const database = await checkDatabase();
  return NextResponse.json({ ok: database, checks: { database } }, { status: database ? 200 : 503, headers: { "Cache-Control": "no-store" } });
}
