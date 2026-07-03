import { NextResponse } from "next/server";
import { createDbClient } from "@/lib/supabase/server";

const DEFAULT_THRESHOLD = "5000";

export async function GET() {
  const supabase = await createDbClient();

  const { data } = await supabase
    .from("app_settings")
    .select("value")
    .eq("key", "search_volume_threshold")
    .single();

  return NextResponse.json({
    threshold: parseInt(data?.value ?? DEFAULT_THRESHOLD, 10),
  });
}

export async function PUT(request: Request) {
  const supabase = await createDbClient();
  const { threshold } = await request.json();

  const { error } = await supabase.from("app_settings").upsert({
    key: "search_volume_threshold",
    value: String(threshold),
    updated_at: new Date().toISOString(),
  });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ threshold });
}
