import { route } from "@/lib/http";
import { NextResponse } from "next/server";
import { exportAccount } from "@/modules/identity/service";

export const GET = route({ auth: "user", skipConsent: true, rate: { name: "export", limit: 5, windowSec: 3600 } }, async ({ actor }) =>
  new NextResponse(JSON.stringify(await exportAccount(actor), null, 2), {
    headers: { "Content-Type": "application/json", "Content-Disposition": 'attachment; filename="my-data.json"', "Cache-Control": "no-store" },
  }));
