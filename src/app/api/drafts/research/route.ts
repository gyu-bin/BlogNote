import { NextResponse } from "next/server";
import { enrichEventInfo } from "@/lib/enrichEventInfo";
import { fetchAndParseOfficialInfo } from "@/lib/fetchOfficialInfo";
import type { DraftEventInput, OfficialInfo } from "@/types/database";

export async function POST(request: Request) {
  const body = await request.json();
  const event = body.event as DraftEventInput;

  if (!event?.name) {
    return NextResponse.json({ error: "행사 정보가 필요합니다." }, { status: 400 });
  }

  let officialInfo: OfficialInfo | null = null;

  if (body.fetchOfficial !== false && event.official_url) {
    try {
      const parsed = await fetchAndParseOfficialInfo(event.official_url);
      officialInfo = {
        period: parsed.period,
        location: parsed.location,
        admission: parsed.admission,
        lineup: parsed.lineup,
        hours: parsed.hours,
        transport: parsed.transport,
      };
    } catch {
      // 공식 fetch 실패 시 AI 보강만 진행
    }
  }

  try {
    const enriched = await enrichEventInfo(event, officialInfo);
    return NextResponse.json({
      officialInfo: enriched.info,
      researchNotes: enriched.researchNotes,
      missing: enriched.missing,
      official_url: enriched.official_url,
      tourResearchUsed: enriched.tourResearchUsed,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "정보 보강 실패";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
