import { NextResponse } from "next/server";
import { loadFestivals } from "@/lib/festivalData";
import { fetchYearlyEventsFromAI } from "@/lib/searchEvents";

export async function GET() {
  try {
    const { events, source, tourPrimary, tourCount, cultureAdded, withImage, tourError } =
      await loadFestivals();
    return NextResponse.json({
      events,
      total: events.length,
      source,
      tourPrimary,
      tourCount,
      cultureAdded,
      withImage,
      tourError,
      tourEnriched: tourPrimary,
      tourMatched: tourCount,
      tourAdded: cultureAdded,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "행사 조회 실패";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const source = body.source ?? "official";

  try {
    if (source === "ai") {
      const events = await fetchYearlyEventsFromAI();
      return NextResponse.json({ events, total: events.length, source: "ai" });
    }

    const result = await loadFestivals();
    return NextResponse.json({
      events: result.events,
      total: result.events.length,
      source: result.source,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "행사 조회 실패";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
