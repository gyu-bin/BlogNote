import { NextResponse } from "next/server";
import { sanitizeVisitName } from "@/lib/publisher/paths";
import { draftPath } from "@/lib/publisher/visits";
import { runLint } from "@/lib/publisher/run";

export const runtime = "nodejs";

export async function POST(_request: Request, { params }: { params: { name: string } }) {
  const name = sanitizeVisitName(decodeURIComponent(params.name));
  if (!name) return NextResponse.json({ error: "잘못된 이름" }, { status: 400 });

  const result = await runLint(draftPath(name));
  const lines = (result.stdout + "\n" + result.stderr)
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  return NextResponse.json({
    ok: result.ok,
    blockers: lines.filter((l) => l.startsWith("BLOCK:")).map((l) => l.slice(6).trim()),
    warnings: lines.filter((l) => l.startsWith("WARN:")).map((l) => l.slice(5).trim()),
    raw: lines,
  });
}
