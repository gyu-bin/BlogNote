import { NextResponse } from "next/server";
import { createDbClient } from "@/lib/supabase/server";
import { fetchAndParseOfficialInfo } from "@/lib/fetchOfficialInfo";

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
  const url = body.url ?? event.official_url;

  if (!url) {
    return NextResponse.json(
      { error: "공식 홈페이지 URL이 필요합니다." },
      { status: 400 }
    );
  }

  try {
    const result = await fetchAndParseOfficialInfo(url);

    if (url !== event.official_url) {
      await supabase
        .from("events")
        .update({ official_url: url, updated_at: new Date().toISOString() })
        .eq("id", id);
    }

    return NextResponse.json({
      officialInfo: {
        period: result.period,
        location: result.location,
        admission: result.admission,
        lineup: result.lineup,
        hours: result.hours,
        transport: result.transport,
      },
      missing: result.missing,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "수집 실패";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
