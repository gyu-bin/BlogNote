import { NextResponse } from "next/server";
import { sanitizeVisitName } from "@/lib/publisher/paths";
import { generateVisitDraft } from "@/lib/publisher/generate";

export const runtime = "nodejs";
export const maxDuration = 120;

export async function POST(_request: Request, { params }: { params: { name: string } }) {
  const name = sanitizeVisitName(decodeURIComponent(params.name));
  if (!name) return NextResponse.json({ error: "잘못된 이름" }, { status: 400 });

  try {
    const draft = await generateVisitDraft(name);
    return NextResponse.json({ draft });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    );
  }
}
