import type { SearchEvent } from "@/types/database";
import {
  getTodayString,
  getYearEndString,
  normalizeRegion,
} from "./searchEventsUtils";
import { mergeFestivalsTourPrimary } from "./festivalEnrichment";

const API_BASE =
  "https://api.data.go.kr/openapi/tn_pubr_public_cltur_fstvl_api";

export type FestivalRecord = {
  축제명: string;
  개최장소: string;
  축제시작일자: string;
  축제종료일자: string;
  축제내용: string;
  주관기관명: string;
  홈페이지주소: string;
  소재지지번주소: string;
  소재지도로명주소: string;
};

export type ApiFestivalItem = {
  fstvlNm: string;
  opar: string;
  fstvlStartDate: string;
  fstvlEndDate: string;
  fstvlCo: string;
  mnnstNm: string;
  insttNm?: string;
  homepageUrl: string;
  rdnmadr: string;
  lnmadr: string;
};

function buildRegionSource(item: ApiFestivalItem): string {
  const parts: string[] = [];
  if (item.rdnmadr?.trim()) parts.push(item.rdnmadr.trim());
  if (item.lnmadr?.trim()) parts.push(item.lnmadr.trim());

  const instt = item.insttNm?.trim() ?? "";
  // 한국관광공사 등 중앙기관명은 지역 판별에 사용하지 않음
  if (instt && PROVINCE_PATTERN.test(instt)) {
    parts.push(instt);
  }

  return parts.join(" ").trim();
}

const PROVINCE_PATTERN =
  /(서울특별시|부산광역시|대구광역시|인천광역시|광주광역시|대전광역시|울산광역시|세종특별자치시|경기도|강원특별자치도|강원도|충청북도|충청남도|전북특별자치도|전라북도|전라남도|경상북도|경상남도|제주특별자치도|제주도)/;

type FestivalDataFile = {
  records: FestivalRecord[];
};

type ApiResponse = {
  response: {
    header: { resultCode: string; resultMsg: string };
    body: {
      items: ApiFestivalItem[] | ApiFestivalItem | null;
      totalCount: string;
      numOfRows: string;
      pageNo: string;
    };
  };
};

let apiCache: { events: SearchEvent[]; fetchedAt: number } | null = null;
const CACHE_TTL_MS = 60 * 60 * 1000; // 1시간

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

function mapToSearchEvent(input: {
  name: string;
  start: string;
  end: string;
  location: string;
  regionSource: string;
  feature: string;
  homepage: string;
}): SearchEvent {
  const region = normalizeRegion("", input.regionSource);
  return {
    name: input.name,
    event_period: formatPeriod(input.start, input.end),
    location: input.location,
    region,
    regionSource: input.regionSource,
    feature: input.feature?.slice(0, 120) || "",
    scheduled_date: input.start,
    event_end_date: input.end,
    official_url: input.homepage || null,
  };
}

export function mapFestivalRecord(record: FestivalRecord): SearchEvent {
  const location =
    record.개최장소 ||
    record.소재지도로명주소 ||
    record.소재지지번주소 ||
    record.주관기관명;

  const parts: string[] = [];
  if (record.소재지도로명주소?.trim()) parts.push(record.소재지도로명주소.trim());
  if (record.소재지지번주소?.trim()) parts.push(record.소재지지번주소.trim());
  const org = record.주관기관명?.trim() ?? "";
  if (org && PROVINCE_PATTERN.test(org)) parts.push(org);

  return mapToSearchEvent({
    name: record.축제명,
    start: record.축제시작일자,
    end: record.축제종료일자,
    location,
    regionSource: parts.join(" ").trim(),
    feature: record.축제내용,
    homepage: record.홈페이지주소,
  });
}

export function mapApiFestivalItem(item: ApiFestivalItem): SearchEvent {
  const location = item.opar || item.rdnmadr || item.lnmadr || item.mnnstNm;
  const regionSource = buildRegionSource(item);

  return mapToSearchEvent({
    name: item.fstvlNm,
    start: item.fstvlStartDate,
    end: item.fstvlEndDate,
    location,
    regionSource,
    feature: item.fstvlCo,
    homepage: item.homepageUrl,
  });
}

export function filterUpcomingFestivals(events: SearchEvent[]): SearchEvent[] {
  const today = getTodayString();
  const yearEnd = getYearEndString();

  return events
    .filter((e) => e.scheduled_date >= today && e.scheduled_date <= yearEnd)
    .sort((a, b) => a.scheduled_date.localeCompare(b.scheduled_date));
}

function getServiceKey(): string {
  const key = process.env.DATA_GO_KR_SERVICE_KEY?.trim();
  if (!key || key === "your-data-go-kr-service-key") {
    throw new Error("DATA_GO_KR_SERVICE_KEY가 설정되지 않았습니다.");
  }
  return key;
}

async function fetchApiPage(
  pageNo: number,
  numOfRows: number
): Promise<ApiFestivalItem[]> {
  const serviceKey = encodeURIComponent(getServiceKey());
  const url = `${API_BASE}?serviceKey=${serviceKey}&pageNo=${pageNo}&numOfRows=${numOfRows}&type=json`;

  const res = await fetch(url, { next: { revalidate: 3600 } });
  if (!res.ok) {
    throw new Error(`공공데이터 API 오류: HTTP ${res.status}`);
  }

  const data = (await res.json()) as ApiResponse;
  const header = data.response?.header;
  if (header?.resultCode !== "00") {
    throw new Error(`공공데이터 API 오류: ${header?.resultMsg ?? "알 수 없음"}`);
  }

  const items = data.response.body.items;
  if (!items) return [];
  return Array.isArray(items) ? items : [items];
}

export async function fetchFestivalsFromApi(): Promise<SearchEvent[]> {
  if (apiCache && Date.now() - apiCache.fetchedAt < CACHE_TTL_MS) {
    return apiCache.events;
  }

  const pageSize = 500;
  const firstPage = await fetchApiPage(1, pageSize);
  const allItems: ApiFestivalItem[] = [...firstPage];

  // 추가 페이지 (최대 1300건)
  let pageNo = 2;
  while (allItems.length > 0 && allItems.length % pageSize === 0 && pageNo <= 5) {
    const page = await fetchApiPage(pageNo, pageSize);
    if (page.length === 0) break;
    allItems.push(...page);
    if (page.length < pageSize) break;
    pageNo++;
  }

  const events = filterUpcomingFestivals(allItems.map(mapApiFestivalItem));
  apiCache = { events, fetchedAt: Date.now() };
  return events;
}

export async function loadFestivalsFromFile(): Promise<SearchEvent[]> {
  const { readFile } = await import("fs/promises");
  const { join } = await import("path");

  const filePath = join(process.cwd(), "data", "festivals.json");
  const raw = await readFile(filePath, "utf8");
  const data = JSON.parse(raw) as FestivalDataFile;
  const records = data.records ?? [];

  return filterUpcomingFestivals(records.map(mapFestivalRecord));
}

/** 구석구석(TourAPI) 우선 + 공공데이터 보완, 실패 시 로컬 JSON 폴백 */
export async function loadFestivals(): Promise<{
  events: SearchEvent[];
  source: "api" | "file";
  tourPrimary?: boolean;
  tourCount?: number;
  cultureAdded?: number;
  withImage?: number;
  tourError?: string;
  /** @deprecated */ tourEnriched?: boolean;
  /** @deprecated */ tourMatched?: number;
  /** @deprecated */ tourAdded?: number;
}> {
  try {
    const culture = await fetchFestivalsFromApi();
    const merged = await mergeFestivalsTourPrimary(culture);
    return {
      events: merged.events,
      source: "api",
      tourPrimary: merged.tourPrimary,
      tourCount: merged.tourCount,
      cultureAdded: merged.cultureAdded,
      withImage: merged.withImage,
      tourError: merged.tourError,
      tourEnriched: merged.tourPrimary,
      tourMatched: merged.tourCount,
      tourAdded: merged.cultureAdded,
    };
  } catch (apiError) {
    console.warn("공공데이터 API 실패, 로컬 파일 사용:", apiError);
    const events = await loadFestivalsFromFile();
    return { events, source: "file" };
  }
}
