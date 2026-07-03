import { normalizeRegion } from "./searchEventsUtils";
import { callLLM, parseJSONFromLLM } from "./llm";
import { getSearchVolume } from "./getSearchVolume";
import type { EventCandidate } from "@/types/database";

function getMonthRange(): { start: string; end: string; label: string }[] {
  const now = new Date();
  const ranges: { start: string; end: string; label: string }[] = [];

  for (let i = 0; i < 3; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() + i, 1);
    const year = d.getFullYear();
    const month = d.getMonth() + 1;
    const lastDay = new Date(year, month, 0).getDate();
    ranges.push({
      start: `${year}-${String(month).padStart(2, "0")}-01`,
      end: `${year}-${String(month).padStart(2, "0")}-${lastDay}`,
      label: `${year}년 ${month}월`,
    });
  }

  return ranges;
}

type LLMEventCandidate = {
  name: string;
  event_period: string;
  location: string;
  region: string;
  feature: string;
  scheduled_date: string | null;
  official_url: string | null;
};

export async function collectMonthlyEventCandidates(): Promise<EventCandidate[]> {
  const ranges = getMonthRange();
  const rangeText = ranges.map((r) => r.label).join(", ");

  const systemPrompt =
    "당신은 한국 국내 행사·축제·공연·마라톤 정보 전문가입니다. JSON 배열만 반환하세요.";

  const userPrompt = `현재 시기(${rangeText})에 화제성 있는 국내 행사 후보 10~15개를 알려주세요.
각 항목은 다음 JSON 형식의 배열로 반환하세요:
[
  {
    "name": "행사명",
    "event_period": "2026.10.15 ~ 10.17",
    "location": "대전광역시",
    "region": "대전",
    "feature": "한 줄 특징",
    "scheduled_date": "2026-10-15",
    "official_url": "https://..."
  }
]
scheduled_date는 행사 시작일(YYYY-MM-DD)이고, official_url은 알면 넣고 모르면 null입니다.`;

  const raw = await callLLM(systemPrompt, userPrompt, { maxTokens: 3000 });
  const candidates = parseJSONFromLLM<LLMEventCandidate[]>(raw);

  const withVolume: EventCandidate[] = await Promise.all(
    candidates.map(async (c) => ({
      ...c,
      region: normalizeRegion(c.region ?? "", c.location),
      search_volume: await getSearchVolume(c.name),
    }))
  );

  return withVolume;
}

export function filterByThreshold(
  candidates: EventCandidate[],
  threshold: number
): EventCandidate[] {
  return candidates.filter((c) => c.search_volume >= threshold);
}
