import { NextResponse } from "next/server";
import { chromeStatus, openChrome } from "@/lib/publisher/run";

export const runtime = "nodejs";

export async function GET() {
  return NextResponse.json(await chromeStatus());
}

export async function POST() {
  const status = await chromeStatus();
  if (status.running) {
    return NextResponse.json({ ok: true, alreadyRunning: true });
  }
  const result = openChrome();
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
