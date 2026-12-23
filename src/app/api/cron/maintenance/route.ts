import { NextResponse, type NextRequest } from "next/server";
import { assertCron } from "@/lib/cron";
import { failure } from "@/lib/http";
import { runMaintenance } from "@/modules/maintenance/service";

export const maxDuration = 60;

export async function GET(req: NextRequest) {
  try {
    assertCron(req);
    return NextResponse.json({ ok: true, data: await runMaintenance() });
  } catch (error) {
    return failure(error);
  }
}
