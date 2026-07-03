import type { EnrichedResearch, FestivalInsights } from "@/lib/enrichEventInfo";

const CACHE_PREFIX = "festival_enrich_";
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;

type CachedEnrichment = {
  savedAt: number;
  data: EnrichedResearch;
};

export function readEnrichmentCache(contentId: string): EnrichedResearch | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(`${CACHE_PREFIX}${contentId}`);
    if (!raw) return null;
    const cached = JSON.parse(raw) as CachedEnrichment;
    if (Date.now() - cached.savedAt > CACHE_TTL_MS) {
      sessionStorage.removeItem(`${CACHE_PREFIX}${contentId}`);
      return null;
    }
    return cached.data;
  } catch {
    return null;
  }
}

export function writeEnrichmentCache(contentId: string, data: EnrichedResearch): void {
  if (typeof window === "undefined") return;
  try {
    const payload: CachedEnrichment = { savedAt: Date.now(), data };
    sessionStorage.setItem(`${CACHE_PREFIX}${contentId}`, JSON.stringify(payload));
  } catch {
    // storage full 등은 무시
  }
}

export async function fetchFestivalEnrichment(
  contentId: string
): Promise<EnrichedResearch> {
  const cached = readEnrichmentCache(contentId);
  if (cached) return cached;

  const res = await fetch(`/api/festivals/${contentId}/enrich`, { method: "POST" });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || "추가 정보를 불러오지 못했습니다.");
  }

  const data = (await res.json()) as EnrichedResearch;
  writeEnrichmentCache(contentId, data);
  return data;
}

export type InsightSection = {
  id: string;
  icon: string;
  title: string;
  body: string;
  source: "tour" | "official" | "ai";
};

function pushSection(
  list: InsightSection[],
  id: string,
  icon: string,
  title: string,
  body: string | undefined,
  source: InsightSection["source"]
) {
  const text = body?.trim();
  if (!text || text === "없음" || text === "정보 없음") return;
  list.push({ id, icon, title, body: text, source });
}

export function buildInsightSections(
  enriched: EnrichedResearch
): InsightSection[] {
  const { insights, info } = enriched;
  const sections: InsightSection[] = [];

  pushSection(sections, "tips", "💡", "방문 팁", insights.tips, "ai");
  pushSection(sections, "crowd", "👥", "혼잡·피크 시간", insights.crowdInfo, "ai");
  pushSection(sections, "prep", "🎒", "준비물·복장", insights.preparation, "ai");
  pushSection(
    sections,
    "shuttle",
    "🚌",
    "셔틀버스",
    insights.shuttleBuses,
    "ai"
  );
  pushSection(sections, "parking", "🅿️", "주차 안내", insights.parking, "ai");
  pushSection(
    sections,
    "transit",
    "🚉",
    "대중교통",
    insights.publicTransport,
    "ai"
  );
  pushSection(
    sections,
    "transport",
    "🚗",
    "교통·이동 (종합)",
    info.transport,
    enriched.officialSiteUsed ? "official" : "ai"
  );
  pushSection(
    sections,
    "ticket",
    "🎫",
    "입장·티켓 상세",
    insights.ticketDetail || info.admission,
    insights.ticketDetail ? "ai" : "official"
  );
  pushSection(
    sections,
    "hours",
    "🕐",
    "운영 시간 상세",
    insights.hoursDetail || info.hours,
    insights.hoursDetail ? "ai" : "official"
  );
  pushSection(
    sections,
    "programs",
    "🎭",
    "추가 프로그램",
    insights.programsDetail || info.lineup,
    insights.programsDetail ? "ai" : "official"
  );
  pushSection(sections, "food", "🍴", "먹거리·부스", insights.foodBooths, "ai");
  pushSection(
    sections,
    "nearby",
    "🏛",
    "주변 관광·1박2일",
    insights.nearbyAttractions,
    "ai"
  );
  pushSection(
    sections,
    "access",
    "♿",
    "편의·접근성",
    insights.accessibility,
    "ai"
  );

  return sections;
}

export function sourceBadge(source: InsightSection["source"]): {
  label: string;
  className: string;
} {
  switch (source) {
    case "tour":
      return {
        label: "구석구석",
        className:
          "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300",
      };
    case "official":
      return {
        label: "공식 홈페이지",
        className:
          "bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300",
      };
    default:
      return {
        label: "AI 보강",
        className:
          "bg-violet-100 text-violet-800 dark:bg-violet-900/40 dark:text-violet-300",
      };
  }
}

export type { FestivalInsights };
