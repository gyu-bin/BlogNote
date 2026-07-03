import { NextResponse } from "next/server";
import { createDbClient } from "@/lib/supabase/server";
import { generateDraft } from "@/lib/generateDraft";
import type { DraftEventInput, OfficialInfo } from "@/types/database";

type RouteParams = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: RouteParams) {
  const { id } = await params;
  const supabase = await createDbClient();

  const { data: event, error } = await supabase
    .from("events")
    .select("*")
    .eq("id", id)
    .single();

  if (error || !event) {
    return NextResponse.json({ error: "이벤트를 찾을 수 없습니다." }, { status: 404 });
  }

  const body = await request.json().catch(() => ({}));
  const officialInfo: OfficialInfo | null = body.officialInfo ?? null;
  const missingInfo: string[] = body.missing ?? [];

  try {
    const draft = await generateDraft(
      event as DraftEventInput,
      officialInfo,
      missingInfo
    );

    const { data, error: insertError } = await supabase
      .from("drafts")
      .insert({
        event_id: id,
        title: draft.title,
        content: draft.content,
        missing_info: draft.missing_info,
        status: "draft",
      })
      .select()
      .single();

    if (insertError) {
      return NextResponse.json({ error: insertError.message }, { status: 500 });
    }

    return NextResponse.json(data, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "초안 생성 실패";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
