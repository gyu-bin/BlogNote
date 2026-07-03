import {
  fetchTourDetail,
  fetchTourDetailImages,
  fetchTourFestivalIntro,
  tourDateToIso,
  type TourFestivalIntro,
} from "./tourApiData";
import { normalizeRegion } from "./searchEventsUtils";

export type FestivalDetail = {
  contentId: string;
  title: string;
  region: string;
  overview: string;
  overviewHtml: string;
  tel: string;
  homepage: string;
  address: string;
  images: string[];
  mapx: string;
  mapy: string;
  period: string;
  eventPlace: string;
  fee: string;
  ageLimit: string;
  useTime: string;
  playTime: string;
  program: string;
  spendTime: string;
  bookingPlace: string;
  placeInfo: string;
  festivalGrade: string;
  intro: TourFestivalIntro | null;
};

function formatYmd(yyyymmdd: string): string {
  const iso = tourDateToIso(yyyymmdd);
  return iso ? iso.replace(/-/g, ".") : yyyymmdd;
}

function formatPeriod(intro: TourFestivalIntro | null): string {
  if (!intro?.eventstartdate) return "";
  const start = formatYmd(intro.eventstartdate);
  const end = intro.eventenddate ? formatYmd(intro.eventenddate) : start;
  return start === end ? start : `${start} ~ ${end}`;
}

/** TourAPI 좌표 → WGS84 */
export function tourCoordsToLatLng(
  mapx?: string,
  mapy?: string
): { lat: number; lng: number } | null {
  if (!mapx || !mapy) return null;
  let lng = parseFloat(mapx);
  let lat = parseFloat(mapy);
  if (Number.isNaN(lng) || Number.isNaN(lat)) return null;

  if (Math.abs(lng) > 180 || Math.abs(lat) > 90) {
    if (Math.abs(lng) > 1_000_000) lng /= 1_000_000;
    if (Math.abs(lat) > 1_000_000) lat /= 1_000_000;
    if (Math.abs(lng) > 180) lng /= 10;
    if (Math.abs(lat) > 90) lat /= 10;
  }

  if (Math.abs(lng) > 180 || Math.abs(lat) > 90) return null;
  return { lat, lng };
}

export function buildMapEmbedUrl(address: string, mapx?: string, mapy?: string): string {
  const coords = tourCoordsToLatLng(mapx, mapy);
  if (coords) {
    return `https://maps.google.com/maps?q=${coords.lat},${coords.lng}&z=15&hl=ko&output=embed`;
  }
  if (address) {
    return `https://maps.google.com/maps?q=${encodeURIComponent(address)}&hl=ko&output=embed`;
  }
  return "";
}

export function stripHtml(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export async function fetchFestivalDetail(
  contentId: string
): Promise<FestivalDetail | null> {
  try {
    const [common, intro, gallery] = await Promise.all([
      fetchTourDetail(contentId),
      fetchTourFestivalIntro(contentId),
      fetchTourDetailImages(contentId),
    ]);

    if (!common.title && !intro) return null;

    const images = [common.image, ...gallery].filter((u): u is string => Boolean(u));
    const uniqueImages = Array.from(new Set(images));

    const address = common.address || intro?.eventplace || "";

    return {
      contentId,
      title: common.title || "행사",
      region: normalizeRegion("", address),
      overview: stripHtml(common.overview),
      overviewHtml: common.overview,
      tel: common.tel,
      homepage: common.homepage || intro?.eventhomepage || "",
      address,
      images: uniqueImages,
      mapx: common.mapx,
      mapy: common.mapy,
      period: formatPeriod(intro),
      eventPlace: intro?.eventplace?.trim() ?? "",
      fee: intro?.discountinfofestival?.trim() ?? "",
      ageLimit: intro?.agelimit?.trim() ?? "",
      useTime: intro?.usetimefestival?.trim() ?? "",
      playTime: intro?.playtime?.trim() ?? "",
      program: intro?.program?.trim() ?? "",
      spendTime: intro?.spendtimefestival?.trim() ?? "",
      bookingPlace: intro?.bookingplace?.trim() ?? "",
      placeInfo: intro?.placeinfo?.trim() ?? "",
      festivalGrade: intro?.festivalgrade?.trim() ?? "",
      intro,
    };
  } catch {
    return null;
  }
}
