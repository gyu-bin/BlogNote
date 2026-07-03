import { NextResponse } from "next/server";
import { enrichEventInfo } from "@/lib/enrichEventInfo";
import { fetchAndParseOfficialInfo } from "@/lib/fetchOfficialInfo";
import { fetchFestivalDetail } from "@/lib/festivalDetail";
import type { DraftEventInput, OfficialInfo } from "@/types/database";

export const maxDuration = 60;

function detailToEvent(
  detail: NonNullable<Awaited<ReturnType<typeof fetchFestivalDetail>>>
): DraftEventInput {
  return {
    name: detail.title,
    event_period: detail.period,
    location: detail.eventPlace || detail.address,
    region: detail.region,
    feature: detail.overview.slice(0, 400) || detail.program.slice(0, 400),
    official_url: detail.homepage || null,
    content_id: detail.contentId,
    tel: detail.tel || null,
    image_url: detail.images[0] ?? null,
  };
}

export async function POST(
  _request: Request,
  { params }: { params: { contentId: string } }
) {
  const detail = await fetchFestivalDetail(params.contentId);
  if (!detail) {
    return NextResponse.json({ error: "행사를 찾을 수 없습니다." }, { status: 404 });
  }

  const event = detailToEvent(detail);
  let officialInfo: OfficialInfo | null = null;

  if (detail.homepage) {
    try {
      const parsed = await fetchAndParseOfficialInfo(detail.homepage);
      officialInfo = {
        period: parsed.period,
        location: parsed.location,
        admission: parsed.admission,
        lineup: parsed.lineup,
        hours: parsed.hours,
        transport: parsed.transport,
      };
    } catch {
      // 공식 홈페이지 수집 실패 시 구석구석+AI만 진행
    }
  }

  try {
    const enriched = await enrichEventInfo(event, officialInfo);
    return NextResponse.json(enriched);
  } catch (err) {
    const message = err instanceof Error ? err.message : "정보 보강 실패";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
