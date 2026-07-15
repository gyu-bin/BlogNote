/**
 * 한국관광공사 TourAPI (구석구석 데이터 계열)
 * https://www.data.go.kr/data/15101578/openapi.do
 */

const TOUR_API_BASE = "https://apis.data.go.kr/B551011/KorService2";

export const TOUR_AREA_CODES: { code: number; region: string }[] = [
  { code: 1, region: "서울" },
  { code: 2, region: "인천" },
  { code: 3, region: "대구" },
  { code: 4, region: "부산" },
  { code: 5, region: "광주" },
  { code: 6, region: "대전" },
  { code: 7, region: "울산" },
  { code: 8, region: "세종" },
  { code: 31, region: "경기" },
  { code: 32, region: "강원" },
  { code: 33, region: "충북" },
  { code: 34, region: "충남" },
  { code: 35, region: "경북" },
  { code: 36, region: "경남" },
  { code: 37, region: "전북" },
  { code: 38, region: "전남" },
  { code: 39, region: "제주" },
];

export type TourFestivalItem = {
  contentid: string;
  contenttypeid: string;
  title: string;
  addr1: string;
  addr2?: string;
  tel?: string;
  firstimage?: string;
  firstimage2?: string;
  mapx?: string;
  mapy?: string;
  eventstartdate: string;
  eventenddate: string;
  areacode?: string;
  overview?: string;
  homepage?: string;
};

type TourListResponse = {
  response: {
    header: { resultCode: string; resultMsg: string };
    body: {
      items: { item: TourFestivalItem | TourFestivalItem[] } | "" | null;
      totalCount: number;
      numOfRows: number;
      pageNo: number;
    };
  };
};

type TourDetailResponse = {
  response: {
    header: { resultCode: string; resultMsg: string };
    body: {
      items: { item: Record<string, string> | Record<string, string>[] } | "" | null;
    };
  };
};

let tourCache: { items: TourFestivalItem[]; fetchedAt: number } | null = null;
const TOUR_CACHE_TTL_MS = 60 * 60 * 1000;

export function clearTourCache(): void {
  tourCache = null;
}

function getTourServiceKey(): string {
  const key =
    process.env.TOUR_API_SERVICE_KEY?.trim() ||
    process.env.DATA_GO_KR_SERVICE_KEY?.trim();
  if (!key || key === "your-data-go-kr-service-key") {
    throw new Error("TourAPI 인증키가 설정되지 않았습니다.");
  }
  return key;
}

/** 디코딩 키 → encode 1회 (매뉴얼 v4.4). 인코딩 키도 decode 후 재인코딩 */
function formatServiceKeyForUrl(key: string): string {
  const trimmed = key.trim();
  let raw = trimmed;
  if (/%[0-9A-Fa-f]{2}/.test(trimmed)) {
    try {
      raw = decodeURIComponent(trimmed);
    } catch {
      raw = trimmed;
    }
  }
  return encodeURIComponent(raw);
}

function getTourMobileApp(): string {
  return process.env.TOUR_API_MOBILE_APP?.trim() || "AutoBlog";
}

/** 활용목적 '웹 사이트 개발' → WEB (매뉴얼: IOS/AND/WEB/ETC) */
function getTourMobileOs(): string {
  return process.env.TOUR_API_MOBILE_OS?.trim() || "WEB";
}

function buildTourUrl(path: string, params: Record<string, string>): string {
  const serviceKey = formatServiceKeyForUrl(getTourServiceKey());
  const search = new URLSearchParams({
    MobileOS: getTourMobileOs(),
    MobileApp: getTourMobileApp(),
    _type: "json",
    ...params,
  });
  return `${TOUR_API_BASE}/${path}?serviceKey=${serviceKey}&${search.toString()}`;
}

function unwrapItems<T>(items: { item: T | T[] } | "" | null | undefined): T[] {
  if (!items || typeof items === "string") return [];
  const item = items.item;
  if (!item) return [];
  return Array.isArray(item) ? item : [item];
}

export function tourDateToIso(yyyymmdd: string): string {
  if (!yyyymmdd || yyyymmdd.length < 8) return "";
  return `${yyyymmdd.slice(0, 4)}-${yyyymmdd.slice(4, 6)}-${yyyymmdd.slice(6, 8)}`;
}

export function pickTourImage(item: Pick<TourFestivalItem, "firstimage" | "firstimage2">): string | null {
  const img = item.firstimage?.trim() || item.firstimage2?.trim();
  return img || null;
}

export function buildVisitKoreaUrl(contentId: string): string {
  return `https://korean.visitkorea.or.kr/detail/kfes_detail.do?contentId=${contentId}`;
}

export function areaCodeToRegion(areaCode?: string): string | null {
  if (!areaCode) return null;
  const found = TOUR_AREA_CODES.find((a) => String(a.code) === areaCode);
  return found?.region ?? null;
}

async function fetchTourListPage(
  eventStartDate: string,
  eventEndDate: string,
  pageNo: number,
  numOfRows: number,
  areaCode?: number
): Promise<TourFestivalItem[]> {
  const params: Record<string, string> = {
    eventStartDate,
    eventEndDate,
    pageNo: String(pageNo),
    numOfRows: String(numOfRows),
    arrange: "C",
  };
  if (areaCode != null) {
    params.areaCode = String(areaCode);
  }

  const url = buildTourUrl("searchFestival2", params);

  const res = await fetch(url, { next: { revalidate: 3600 } });
  if (!res.ok) {
    throw new Error(`TourAPI HTTP ${res.status}`);
  }

  const text = await res.text();
  if (text.startsWith("Unauthorized") || text.startsWith("Forbidden")) {
    throw new Error(
      "TourAPI 인증 실패 — 공공데이터포털에서 '한국관광공사_국문 관광정보 서비스' 활용신청 후 TOUR_API_SERVICE_KEY를 설정하세요."
    );
  }

  const data = JSON.parse(text) as TourListResponse;
  const code = data.response?.header?.resultCode;
  if (code !== "0000") {
    throw new Error(`TourAPI 오류: ${data.response?.header?.resultMsg ?? code}`);
  }

  return unwrapItems(data.response?.body?.items);
}

async function fetchPagedFestivals(
  eventStartDate: string,
  eventEndDate: string,
  areaCode?: number,
  maxPages = 15
): Promise<TourFestivalItem[]> {
  const pageSize = 100;
  const all: TourFestivalItem[] = [];

  for (let page = 1; page <= maxPages; page++) {
    const pageItems = await fetchTourListPage(
      eventStartDate,
      eventEndDate,
      page,
      pageSize,
      areaCode
    );
    if (pageItems.length === 0) break;
    all.push(...pageItems);
    if (pageItems.length < pageSize) break;
  }

  return all;
}

async function fetchAreaFestivals(
  areaCode: number,
  eventStartDate: string,
  eventEndDate: string
): Promise<TourFestivalItem[]> {
  return fetchPagedFestivals(eventStartDate, eventEndDate, areaCode, 8);
}

export async function fetchTourFestivals(): Promise<TourFestivalItem[]> {
  if (tourCache && Date.now() - tourCache.fetchedAt < TOUR_CACHE_TTL_MS) {
    return tourCache.items;
  }

  const now = new Date();
  const year = now.getFullYear();
  // 매뉴얼 예시: eventStartDate~eventEndDate 연간 조회 후 클라이언트에서 오늘 이후만 필터
  const eventStartDate = `${year}0101`;
  const eventEndDate = `${year}1231`;

  let firstError: Error | null = null;

  // 1) 전국 일괄 조회 (areaCode 없음)
  let merged: TourFestivalItem[] = [];
  try {
    merged = await fetchPagedFestivals(eventStartDate, eventEndDate, undefined, 20);
  } catch (err) {
    firstError = err instanceof Error ? err : new Error("TourAPI 전국 조회 실패");
  }

  // 2) 전국 결과가 적으면 지역별 보완
  if (merged.length < 50) {
    const batches = await Promise.all(
      TOUR_AREA_CODES.map(async ({ code }) => {
        try {
          return await fetchAreaFestivals(code, eventStartDate, eventEndDate);
        } catch (err) {
          if (!firstError) {
            firstError =
              err instanceof Error ? err : new Error("TourAPI 지역 조회 실패");
          }
          return [] as TourFestivalItem[];
        }
      })
    );
    merged = [...merged, ...batches.flat()];
  }

  if (merged.length === 0) {
    throw (
      firstError ??
      new Error("TourAPI에서 축제 데이터를 가져오지 못했습니다.")
    );
  }

  const byId = new Map<string, TourFestivalItem>();
  for (const item of merged) {
    if (item.contentid) byId.set(item.contentid, item);
  }

  const items = [...byId.values()];
  tourCache = { items, fetchedAt: Date.now() };
  return items;
}

export async function fetchTourDetail(contentId: string): Promise<{
  title: string;
  overview: string;
  homepage: string;
  tel: string;
  address: string;
  image: string | null;
  image2: string | null;
  mapx: string;
  mapy: string;
}> {
  const url = buildTourUrl("detailCommon2", {
    contentId,
    defaultYN: "Y",
    overviewYN: "Y",
    addrinfoYN: "Y",
    mapinfoYN: "Y",
    firstImageYN: "Y",
  });

  const res = await fetch(url, { next: { revalidate: 86400 } });
  if (!res.ok) {
    return {
      title: "",
      overview: "",
      homepage: "",
      tel: "",
      address: "",
      image: null,
      image2: null,
      mapx: "",
      mapy: "",
    };
  }

  const data = (await res.json()) as TourDetailResponse;
  const items = unwrapItems(data.response?.body?.items);
  const item = items[0] ?? {};

  return {
    title: item.title?.trim() ?? "",
    overview: item.overview?.trim() ?? "",
    homepage: item.homepage?.trim() ?? "",
    tel: item.tel?.trim() ?? "",
    address: [item.addr1, item.addr2].filter(Boolean).join(" ").trim(),
    image: item.firstimage?.trim() || null,
    image2: item.firstimage2?.trim() || null,
    mapx: item.mapx?.trim() ?? "",
    mapy: item.mapy?.trim() ?? "",
  };
}

export async function fetchTourDetailImages(contentId: string): Promise<string[]> {
  const url = buildTourUrl("detailImage2", {
    contentId,
    imageYN: "Y",
    subImageYN: "Y",
  });

  const res = await fetch(url, { next: { revalidate: 86400 } });
  if (!res.ok) return [];

  const text = await res.text();
  if (text.startsWith("Unauthorized")) return [];

  const data = JSON.parse(text) as TourDetailResponse;
  if (data.response?.header?.resultCode !== "0000") return [];

  const items = unwrapItems(data.response?.body?.items);
  const urls = items
    .map((item) => item.originimgurl?.trim() || item.smallimageurl?.trim())
    .filter((u): u is string => Boolean(u));

  return [...new Set(urls)];
}

/** 키워드로 주변 관광·숙소 등 이미지 검색 (contentTypeId: 12=관광, 32=숙박, 15=축제) */
export async function searchTourImagesByKeyword(
  keyword: string,
  contentTypeId: string,
  limit = 6
): Promise<string[]> {
  const q = keyword.trim();
  if (!q) return [];

  const url = buildTourUrl("searchKeyword2", {
    keyword: q,
    contentTypeId,
    numOfRows: String(Math.min(limit, 20)),
    pageNo: "1",
    arrange: "C",
  });

  try {
    const res = await fetch(url, { next: { revalidate: 86400 } });
    if (!res.ok) return [];

    const text = await res.text();
    if (text.startsWith("Unauthorized")) return [];

    const data = JSON.parse(text) as TourListResponse;
    if (data.response?.header?.resultCode !== "0000") return [];

    const items = unwrapItems(data.response?.body?.items);
    const imgs: string[] = [];
    for (const item of items) {
      const a = item.firstimage?.trim();
      const b = item.firstimage2?.trim();
      if (a) imgs.push(a);
      if (b) imgs.push(b);
    }
    return [...new Set(imgs)];
  } catch {
    return [];
  }
}

export type TourFestivalIntro = {
  eventstartdate: string;
  eventenddate: string;
  eventplace: string;
  eventhomepage: string;
  usetimefestival: string;
  playtime: string;
  program: string;
  spendtimefestival: string;
  discountinfofestival: string;
  agelimit: string;
  bookingplace: string;
  placeinfo: string;
  festivalgrade: string;
};

export async function fetchTourFestivalIntro(
  contentId: string
): Promise<TourFestivalIntro | null> {
  const url = buildTourUrl("detailIntro2", {
    contentId,
    contentTypeId: "15",
  });

  const res = await fetch(url, { next: { revalidate: 86400 } });
  if (!res.ok) return null;

  const text = await res.text();
  if (text.startsWith("Unauthorized") || text.startsWith("Forbidden")) return null;

  const data = JSON.parse(text) as TourDetailResponse;
  if (data.response?.header?.resultCode !== "0000") return null;

  const items = unwrapItems(data.response?.body?.items);
  const item = items[0] ?? {};
  return item as unknown as TourFestivalIntro;
}

/** 상세 조회를 소량 배치로 실행 (API 호출 제한 고려) */
export async function fetchTourDetailsBatch(
  contentIds: string[],
  concurrency = 5
): Promise<Map<string, Awaited<ReturnType<typeof fetchTourDetail>>>> {
  const result = new Map<string, Awaited<ReturnType<typeof fetchTourDetail>>>();
  const queue = [...contentIds];

  async function worker() {
    while (queue.length > 0) {
      const id = queue.shift();
      if (!id) break;
      result.set(id, await fetchTourDetail(id));
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(concurrency, contentIds.length) }, () => worker())
  );
  return result;
}
