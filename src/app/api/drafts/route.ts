import { NextResponse } from "next/server";
import { createDbClient } from "@/lib/supabase/server";

export async function GET() {
  const supabase = await createDbClient();

  const { data, error } = await supabase
    .from("drafts")
    .select("*, events(name)")
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json(data);
}
