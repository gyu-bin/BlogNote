import { callLLM, parseJSONFromLLM } from "./llm";
import type { SearchEvent } from "@/types/database";
import {
  getTodayString,
  getYearEndString,
  normalizeRegion,
} from "./searchEventsUtils";

type LLMSearchEvent = {
  name: string;
  event_period: string;
  location: string;
  region: string;
  feature: string;
  scheduled_date: string;
  official_url: string | null;
};

export async function fetchYearlyEventsFromAI(): Promise<SearchEvent[]> {
  const today = getTodayString();
  const yearEnd = getYearEndString();
  const year = new Date().getFullYear();

  const systemPrompt = `당신은 한국 전국 축제·행사·공연·마라톤 정보 전문가입니다.
반드시 유효한 JSON 배열만 반환하세요. 마크다운이나 설명 없이 JSON만 출력하세요.`;

  const userPrompt = `오늘(${today})부터 ${year}년 말(${yearEnd})까지 한국에서 열리는 실제 행사·축제·공연·마라톤을 40개 이상 알려주세요.

조건:
- scheduled_date는 오늘 이후 날짜만 (YYYY-MM-DD)
- region은 시·도 단위 (서울, 부산, 경기, 제주 등)
- 실제로 존재하는 행사 위주
- 다양한 지역·월에 골고루 분포

JSON 형식:
[
  {
    "name": "행사명",
    "event_period": "2026.10.15 ~ 10.17",
    "location": "대전광역시 유성구",
    "region": "대전",
    "feature": "한 줄 특징",
    "scheduled_date": "2026-10-15",
    "official_url": "https://..." 또는 null
  }
]`;

  const raw = await callLLM(systemPrompt, userPrompt, { maxTokens: 8000 });
  const parsed = parseJSONFromLLM<LLMSearchEvent[]>(raw);

  return parsed
    .map((e) => ({
      ...e,
      region: normalizeRegion(e.region, e.location),
      regionSource: e.location,
    }))
    .filter((e) => e.scheduled_date >= today && e.scheduled_date <= yearEnd)
    .sort((a, b) => a.scheduled_date.localeCompare(b.scheduled_date));
}
