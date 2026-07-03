import { NextResponse } from "next/server";
import { loadDraftMedia } from "@/lib/festivalMedia";
import type { DraftEventInput } from "@/types/database";

export async function POST(request: Request) {
  const body = await request.json();
  const event = body.event as DraftEventInput;

  if (!event?.name) {
    return NextResponse.json({ error: "행사 정보가 필요합니다." }, { status: 400 });
  }

  try {
    const media = await loadDraftMedia(event);
    return NextResponse.json({ media });
  } catch (err) {
    const message = err instanceof Error ? err.message : "사진 수집 실패";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
