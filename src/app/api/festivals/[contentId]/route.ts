import { NextResponse } from "next/server";
import { fetchFestivalDetail } from "@/lib/festivalDetail";

export async function GET(
  _request: Request,
  { params }: { params: { contentId: string } }
) {
  const detail = await fetchFestivalDetail(params.contentId);
  if (!detail) {
    return NextResponse.json({ error: "행사를 찾을 수 없습니다." }, { status: 404 });
  }
  return NextResponse.json(detail);
}
