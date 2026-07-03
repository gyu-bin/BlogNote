import type { SearchEvent } from "@/types/database";

export const REGIONS = [
  "전체",
  "서울",
  "부산",
  "대구",
  "인천",
  "광주",
  "대전",
  "울산",
  "세종",
  "경기",
  "강원",
  "충북",
  "충남",
  "전북",
  "전남",
  "경북",
  "경남",
  "제주",
] as const;

const PROVINCE_MAP: Record<string, string> = {
  서울특별시: "서울",
  부산광역시: "부산",
  대구광역시: "대구",
  인천광역시: "인천",
  광주광역시: "광주",
  대전광역시: "대전",
  울산광역시: "울산",
  세종특별자치시: "세종",
  경기도: "경기",
  강원특별자치도: "강원",
  강원도: "강원",
  충청북도: "충북",
  충청남도: "충남",
  전북특별자치도: "전북",
  전라북도: "전북",
  전라남도: "전남",
  경상북도: "경북",
  경상남도: "경남",
  제주특별자치도: "제주",
  제주도: "제주",
};

const PROVINCE_PATTERN =
  /(서울특별시|부산광역시|대구광역시|인천광역시|광주광역시|대전광역시|울산광역시|세종특별자치시|경기도|강원특별자치도|강원도|충청북도|충청남도|전북특별자치도|전라북도|전라남도|경상북도|경상남도|제주특별자치도|제주도)/;

/** 주소·기관명에서만 지역 추출 (축제명·개최장소 제외) */
export function normalizeRegion(_region: string, regionSource: string): string {
  const text = regionSource.trim();
  if (!text) return "기타";

  const match = text.match(PROVINCE_PATTERN);
  if (match) {
    return PROVINCE_MAP[match[1]] ?? "기타";
  }

  return "기타";
}

export function resolveEventRegion(event: Pick<SearchEvent, "regionSource" | "region" | "location">): string {
  if (event.regionSource?.trim()) {
    return normalizeRegion("", event.regionSource);
  }
  return normalizeRegion(event.region ?? "", event.location ?? "");
}

export function getTodayString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function getYearEndString(): string {
  const year = new Date().getFullYear();
  return `${year}-12-31`;
}

export function getMonthOptions(): { value: string; label: string }[] {
  const now = new Date();
  const currentMonth = now.getMonth() + 1;
  const options = [{ value: "전체", label: "전체" }];
  for (let m = currentMonth; m <= 12; m++) {
    options.push({ value: String(m), label: `${m}월` });
  }
  return options;
}

export function getEventMonth(scheduledDate: string): number {
  const d = new Date(scheduledDate);
  return d.getMonth() + 1;
}

export function filterSearchEvents(
  events: SearchEvent[],
  region: string,
  month: string,
  query = ""
): SearchEvent[] {
  const today = getTodayString();
  const q = query.trim().toLowerCase();

  return events.filter((e) => {
    const end = e.event_end_date ?? e.scheduled_date;
    if (!end || end < today) return false;

    if (region !== "전체") {
      if (resolveEventRegion(e) !== region) return false;
    }

    if (month !== "전체" && getEventMonth(e.scheduled_date) !== parseInt(month, 10)) {
      return false;
    }
    if (q) {
      const haystack = `${e.name} ${e.location ?? ""} ${e.feature ?? ""}`.toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });
}
