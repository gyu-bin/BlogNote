import { NextResponse } from "next/server";
import { createDbClient } from "@/lib/supabase/server";

type RouteParams = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: RouteParams) {
  const { id } = await params;
  const supabase = await createDbClient();
  const { is_uploaded } = await request.json();

  const { data: event, error: eventError } = await supabase
    .from("events")
    .update({
      is_uploaded,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .select()
    .single();

  if (eventError) {
    return NextResponse.json({ error: eventError.message }, { status: 500 });
  }

  if (is_uploaded) {
    await supabase
      .from("drafts")
      .update({ status: "uploaded" })
      .eq("event_id", id);
  }

  return NextResponse.json(event);
}
