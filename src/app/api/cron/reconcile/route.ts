import { NextResponse, type NextRequest } from "next/server";
import { assertCron } from "@/lib/cron";
import { failure } from "@/lib/http";
import { reconcile } from "@/modules/payments/service";

export const maxDuration = 60;

export async function GET(req: NextRequest) {
  try {
    assertCron(req);
    return NextResponse.json({ ok: true, data: await reconcile("cron") });
  } catch (error) {
    return failure(error);
  }
}
