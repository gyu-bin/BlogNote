import { NextResponse } from "next/server";
import { createDbClient } from "@/lib/supabase/server";

export async function GET() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (
    !url ||
    !anonKey ||
    url.includes("your-project") ||
    anonKey === "your-anon-key"
  ) {
    return NextResponse.json([]);
  }

  const supabase = await createDbClient();
  const { data, error } = await supabase
    .from("events")
    .select("*")
    .order("order_no", { ascending: true, nullsFirst: false })
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json(data ?? []);
}

export async function POST(request: Request) {
  const supabase = await createDbClient();
  const body = await request.json();

  const { data, error } = await supabase
    .from("events")
    .insert({
      order_no: body.order_no ?? null,
      name: body.name,
      event_period: body.event_period ?? null,
      location: body.location ?? null,
      feature: body.feature ?? null,
      search_volume: body.search_volume ?? null,
      scheduled_date: body.scheduled_date ?? null,
      is_uploaded: body.is_uploaded ?? false,
      official_url: body.official_url ?? null,
    })
    .select()
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json(data, { status: 201 });
}
