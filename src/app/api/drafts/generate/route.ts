import { NextResponse } from "next/server";
import { enrichEventInfo } from "@/lib/enrichEventInfo";
import { fetchAndParseOfficialInfo } from "@/lib/fetchOfficialInfo";
import { loadDraftMedia } from "@/lib/festivalMedia";
import { generateDraft } from "@/lib/generateDraft";
import { createDbClient, isSupabaseConfigured } from "@/lib/supabase/server";
import type { DraftEventInput, OfficialInfo } from "@/types/database";

export async function POST(request: Request) {
  const body = await request.json();
  const event = body.event as DraftEventInput;

  if (!event?.name) {
    return NextResponse.json({ error: "행사 정보가 필요합니다." }, { status: 400 });
  }

  let officialInfo: OfficialInfo | null = body.officialInfo ?? null;
  let missingInfo: string[] = body.missing ?? [];
  let researchNotes: string | undefined = body.researchNotes;
  let officialUrl = event.official_url;

  try {
    if (!officialInfo) {
      if (event.official_url && body.fetchOfficial !== false) {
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
          missingInfo = parsed.missing;
        } catch {
          // 공식정보 수집 실패 시 AI 보강으로 진행
        }
      }

      const enriched = await enrichEventInfo(event, officialInfo);
      officialInfo = enriched.info;
      missingInfo = enriched.missing;
      researchNotes = enriched.researchNotes;
      if (enriched.official_url) {
        officialUrl = enriched.official_url;
      }
    }

    const draft = await generateDraft(
      { ...event, official_url: officialUrl },
      officialInfo,
      missingInfo,
      researchNotes
    );

    const media = await loadDraftMedia({ ...event, official_url: officialUrl });

    let draftId: string | null = null;

    if (isSupabaseConfigured()) {
      const supabase = await createDbClient();

      const { data: savedEvent, error: eventError } = await supabase
        .from("events")
        .insert({
          name: event.name,
          event_period: event.event_period,
          location: event.location,
          feature: event.feature,
          scheduled_date: event.scheduled_date ?? null,
          official_url: officialUrl,
        })
        .select()
        .single();

      if (!eventError && savedEvent) {
        const { data: savedDraft, error: draftError } = await supabase
          .from("drafts")
          .insert({
            event_id: savedEvent.id,
            title: draft.title,
            content: draft.content,
            missing_info: draft.missing_info,
            poster_image_url: media.hero ?? null,
            section_images: {
              ...(media.parking ? { parking: media.parking } : {}),
              ...(media.program ? { program: media.program } : {}),
              ...(media.visit ? { visit: media.visit } : {}),
              ...(media.course ? { course: media.course } : {}),
              ...(media.stay1 ? { stay1: media.stay1 } : {}),
              ...(media.stay2 ? { stay2: media.stay2 } : {}),
            },
            status: "draft",
          })
          .select()
          .single();

        if (!draftError && savedDraft) {
          draftId = savedDraft.id;
        }
      }
    }

    return NextResponse.json({
      id: draftId,
      title: draft.title,
      content: draft.content,
      missing_info: draft.missing_info,
      event_name: event.name,
      officialInfo,
      saved_to_db: !!draftId,
      media,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "초안 생성 실패";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
