import type { SearchEvent } from "@/types/database";
import {
  getTodayString,
  getYearEndString,
  normalizeRegion,
} from "./searchEventsUtils";
import {
  areaCodeToRegion,
  buildVisitKoreaUrl,
  fetchTourDetailsBatch,
  fetchTourFestivals,
  pickTourImage,
  tourDateToIso,
  type TourFestivalItem,
} from "./tourApiData";

function todayYmd(): string {
  return getTodayString().replace(/-/g, "");
}

function yearEndYmd(): string {
  return getYearEndString().replace(/-/g, "");
}

function formatPeriod(start: string, end: string): string {
  const s = start.replace(/-/g, ".");
  const e = end.replace(/-/g, ".");
  if (start === end) return s;
  const startParts = s.split(".");
  const endParts = e.split(".");
  if (startParts[0] === endParts[0] && startParts[1] === endParts[1]) {
    return `${startParts[0]}.${startParts[1]}.${startParts[2]} ~ ${endParts[2]}`;
  }
  return `${s} ~ ${e}`;
}

function normalizeName(name: string): string {
  return name
    .toLowerCase()
    .replace(/\s+/g, "")
    .replace(/제?\d+회/g, "")
    .replace(/\d{4}년?/g, "")
    .replace(/[^가-힣a-z0-9]/g, "");
}

function eventMatchKey(name: string, startDate: string): string {
  return `${normalizeName(name)}|${startDate}`;
}

function namesLikelyMatch(a: string, b: string): boolean {
  const na = normalizeName(a);
  const nb = normalizeName(b);
  if (!na || !nb) return false;
  if (na === nb) return true;
  if (na.length >= 4 && nb.length >= 4) {
    return na.includes(nb) || nb.includes(na);
  }
  return false;
}

function datesClose(isoA: string, isoB: string): boolean {
  if (!isoA || !isoB) return false;
  if (isoA === isoB) return true;
  const diff = Math.abs(new Date(isoA).getTime() - new Date(isoB).getTime());
  return diff <= 7 * 24 * 60 * 60 * 1000;
}

/** 종료일이 오늘 이후인 축제 (진행 중·예정 포함) */
export function isActiveTourFestival(tour: TourFestivalItem): boolean {
  const today = todayYmd();
  const yearEnd = yearEndYmd();
  const start = tour.eventstartdate;
  const end = tour.eventenddate || start;
  if (!start || start.length < 8) return false;
  return end >= today && start <= yearEnd;
}

export function mapTourItemToSearchEvent(tour: TourFestivalItem): SearchEvent | null {
  const start = tourDateToIso(tour.eventstartdate);
  const end = tourDateToIso(tour.eventenddate);
  if (!start) return null;

  const regionSource = tour.addr1?.trim() ?? "";
  const region = areaCodeToRegion(tour.areacode) ?? normalizeRegion("", regionSource);

  return {
    name: tour.title,
    event_period: formatPeriod(start, end || start),
    location: [tour.addr1, tour.addr2].filter(Boolean).join(" "),
    region,
    regionSource,
    feature: tour.overview?.slice(0, 200) ?? "",
    scheduled_date: start,
    event_end_date: end || start,
    official_url: tour.homepage?.trim() || null,
    image_url: pickTourImage(tour),
    visitkorea_url: buildVisitKoreaUrl(tour.contentid),
    tel: tour.tel?.trim() || null,
    content_id: tour.contentid,
  };
}

function filterUpcoming(events: SearchEvent[]): SearchEvent[] {
  const today = getTodayString();
  const yearEnd = getYearEndString();
  return events
    .filter((e) => {
      const end = e.event_end_date ?? e.scheduled_date;
      return end >= today && e.scheduled_date <= yearEnd;
    })
    .sort((a, b) => a.scheduled_date.localeCompare(b.scheduled_date));
}

async function enrichTourDetails(events: SearchEvent[]): Promise<SearchEvent[]> {
  const needsDetail = events.filter(
    (e) => e.content_id && (!e.image_url || !e.feature?.trim())
  );
  const detailIds = Array.from(new Set(needsDetail.map((e) => e.content_id!))).slice(0, 80);
  if (detailIds.length === 0) return events;

  const details = await fetchTourDetailsBatch(detailIds, 8);

  return events.map((event) => {
    if (!event.content_id) return event;
    const detail = details.get(event.content_id);
    if (!detail) return event;
    return {
      ...event,
      feature: event.feature?.trim() ? event.feature : detail.overview.slice(0, 200),
      image_url: event.image_url || detail.image,
      official_url: event.official_url || detail.homepage || null,
      tel: event.tel || detail.tel || null,
    };
  });
}

export async function buildTourSearchEvents(): Promise<SearchEvent[]> {
  const tourItems = await fetchTourFestivals();
  const events = tourItems
    .filter(isActiveTourFestival)
    .map(mapTourItemToSearchEvent)
    .filter((e): e is SearchEvent => e !== null);

  return enrichTourDetails(events);
}

function isDuplicateOfTour(culture: SearchEvent, tourEvents: SearchEvent[]): boolean {
  const key = eventMatchKey(culture.name, culture.scheduled_date);
  if (tourEvents.some((t) => eventMatchKey(t.name, t.scheduled_date) === key)) {
    return true;
  }
  return tourEvents.some(
    (t) =>
      namesLikelyMatch(t.name, culture.name) &&
      datesClose(t.scheduled_date, culture.scheduled_date)
  );
}

export type MergeResult = {
  events: SearchEvent[];
  tourPrimary: boolean;
  tourCount: number;
  cultureAdded: number;
  withImage: number;
  tourError?: string;
};

/** 구석구석(TourAPI) 우선 + 공공데이터 보완 */
export async function mergeFestivalsTourPrimary(
  cultureEvents: SearchEvent[]
): Promise<MergeResult> {
  let tourEvents: SearchEvent[] = [];
  let tourError: string | undefined;

  try {
    tourEvents = await buildTourSearchEvents();
  } catch (err) {
    tourError = err instanceof Error ? err.message : "TourAPI 실패";
    console.warn("TourAPI 조회 실패, 공공데이터만 사용:", tourError);
    const events = filterUpcoming(cultureEvents);
    return {
      events,
      tourPrimary: false,
      tourCount: 0,
      cultureAdded: events.length,
      withImage: events.filter((e) => e.image_url).length,
      tourError,
    };
  }

  const cultureExtras = cultureEvents.filter((c) => !isDuplicateOfTour(c, tourEvents));
  const merged = filterUpcoming([...tourEvents, ...cultureExtras]);

  return {
    events: merged,
    tourPrimary: true,
    tourCount: tourEvents.length,
    cultureAdded: cultureExtras.length,
    withImage: merged.filter((e) => e.image_url).length,
    tourError,
  };
}

/** @deprecated enrichFestivalsWithTourApi — use mergeFestivalsTourPrimary */
export async function enrichFestivalsWithTourApi(
  baseEvents: SearchEvent[]
): Promise<{
  events: SearchEvent[];
  tourMatched: number;
  tourAdded: number;
  tourAvailable: boolean;
  tourError?: string;
}> {
  const result = await mergeFestivalsTourPrimary(baseEvents);
  return {
    events: result.events,
    tourMatched: result.tourCount,
    tourAdded: result.cultureAdded,
    tourAvailable: result.tourPrimary,
    tourError: result.tourError,
  };
}
