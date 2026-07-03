import { NextResponse } from "next/server";
import { createDbClient } from "@/lib/supabase/server";
import {
  collectMonthlyEventCandidates,
  filterByThreshold,
} from "@/lib/collectEvents";

export async function POST(request: Request) {
  const supabase = await createDbClient();
  const body = await request.json().catch(() => ({}));
  const threshold = body.threshold ?? 5000;

  try {
    const candidates = await collectMonthlyEventCandidates();
    const filtered = filterByThreshold(candidates, threshold);

    const { data: existing } = await supabase.from("events").select("name");
    const existingNames = new Set(existing?.map((e) => e.name) ?? []);

    const { count } = await supabase
      .from("events")
      .select("*", { count: "exact", head: true });

    let orderNo = (count ?? 0) + 1;
    const inserted = [];

    for (const candidate of filtered) {
      if (existingNames.has(candidate.name)) continue;

      const { data, error } = await supabase
        .from("events")
        .insert({
          order_no: orderNo++,
          name: candidate.name,
          event_period: candidate.event_period,
          location: candidate.location,
          feature: candidate.feature,
          search_volume: candidate.search_volume,
          scheduled_date: candidate.scheduled_date,
          official_url: candidate.official_url,
        })
        .select()
        .single();

      if (!error && data) {
        inserted.push(data);
        existingNames.add(candidate.name);
      }
    }

    return NextResponse.json({
      total: candidates.length,
      filtered: filtered.length,
      inserted: inserted.length,
      events: inserted,
      candidates: filtered,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "수집 실패";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
