import {
  buildVisitKoreaUrl,
  fetchTourDetail,
  fetchTourFestivalIntro,
  tourDateToIso,
  type TourFestivalIntro,
} from "./tourApiData";
import type { DraftEventInput, OfficialInfo } from "@/types/database";

export type TourEventResearch = {
  contentId: string;
  visitkoreaUrl: string;
  title: string;
  overview: string;
  tel: string;
  homepage: string;
  address: string;
  image: string | null;
  intro: TourFestivalIntro | null;
  notesBlock: string;
};

function formatYmd(yyyymmdd: string): string {
  const iso = tourDateToIso(yyyymmdd);
  return iso ? iso.replace(/-/g, ".") : yyyymmdd;
}

function formatIntroPeriod(intro: TourFestivalIntro | null): string {
  if (!intro?.eventstartdate) return "";
  const start = formatYmd(intro.eventstartdate);
  const end = intro.eventenddate ? formatYmd(intro.eventenddate) : start;
  return start === end ? start : `${start} ~ ${end}`;
}

export function extractTourContentId(event: DraftEventInput): string | null {
  if (event.content_id?.trim()) return event.content_id.trim();
  const url = event.visitkorea_url?.trim();
  if (!url) return null;
  const match = url.match(/contentId=(\d+)/i);
  return match?.[1] ?? null;
}

function field(label: string, value?: string): string {
  const v = value?.trim();
  if (!v) return "";
  return `- ${label}: ${v}`;
}

function buildNotesBlock(
  common: Awaited<ReturnType<typeof fetchTourDetail>>,
  intro: TourFestivalIntro | null,
  visitkoreaUrl: string
): string {
  const lines = [
    "### 🏛 구석구석(한국관광공사) 공식 데이터",
    `출처: ${visitkoreaUrl}`,
    field("행사명", common.title),
    field("개요", common.overview?.slice(0, 800)),
    field("주소", common.address),
    field("문의", common.tel),
    field("홈페이지", common.homepage),
    field("행사기간", formatIntroPeriod(intro)),
    field("행사장소", intro?.eventplace),
    field("행사홈페이지", intro?.eventhomepage),
    field("이용요금", intro?.discountinfofestival),
    field("관람등급", intro?.agelimit),
    field("행사시간", intro?.usetimefestival),
    field("공연시간", intro?.playtime),
    field("행사프로그램", intro?.program),
    field("관람소요", intro?.spendtimefestival),
    field("예매처", intro?.bookingplace),
    field("행사장소안내", intro?.placeinfo),
    field("축제등급", intro?.festivalgrade),
  ].filter(Boolean);

  return lines.join("\n");
}

export function tourResearchToOfficialInfo(
  tour: TourEventResearch,
  event: DraftEventInput
): OfficialInfo {
  const intro = tour.intro;
  const period =
    formatIntroPeriod(intro) || event.event_period || "";
  const location =
    intro?.eventplace?.trim() ||
    tour.address?.trim() ||
    event.location ||
    "";
  const admission = intro?.discountinfofestival?.trim() ?? "";
  const lineup = [
    intro?.program?.trim(),
    intro?.placeinfo?.trim(),
    tour.overview?.slice(0, 400),
  ]
    .filter(Boolean)
    .join("\n\n");
  const hours = [intro?.usetimefestival, intro?.playtime, intro?.spendtimefestival]
    .map((s) => s?.trim())
    .filter(Boolean)
    .join(" / ");
  const transport = intro?.placeinfo?.trim() ?? "";

  return {
    period,
    location,
    admission,
    lineup,
    hours,
    transport,
  };
}

export async function fetchTourEventResearch(
  event: DraftEventInput
): Promise<TourEventResearch | null> {
  const contentId = extractTourContentId(event);
  if (!contentId) return null;

  try {
    const [common, intro] = await Promise.all([
      fetchTourDetail(contentId),
      fetchTourFestivalIntro(contentId),
    ]);

    const visitkoreaUrl =
      event.visitkorea_url?.trim() || buildVisitKoreaUrl(contentId);

    return {
      contentId,
      visitkoreaUrl,
      title: common.title || event.name,
      overview: common.overview,
      tel: common.tel || event.tel || "",
      homepage: common.homepage || intro?.eventhomepage || event.official_url || "",
      address: common.address,
      image: common.image || event.image_url || null,
      intro,
      notesBlock: buildNotesBlock(common, intro, visitkoreaUrl),
    };
  } catch {
    return null;
  }
}
