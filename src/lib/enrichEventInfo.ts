import { callLLM, parseJSONFromLLM } from "./llm";
import { coerceToString, normalizeOfficialInfo } from "./coerceText";
import {
  fetchTourEventResearch,
  tourResearchToOfficialInfo,
} from "./fetchTourEventResearch";
import { buildLocationAnchor } from "./locationContext";
import { INFO_KEYS, KEY_LABELS } from "./fetchOfficialInfo";
import type { DraftEventInput, OfficialInfo } from "@/types/database";

export type FestivalInsights = {
  shuttleBuses: string;
  parking: string;
  publicTransport: string;
  programsDetail: string;
  foodBooths: string;
  tips: string;
  preparation: string;
  nearbyAttractions: string;
  crowdInfo: string;
  accessibility: string;
  ticketDetail: string;
  hoursDetail: string;
};

export type EnrichedResearch = {
  info: OfficialInfo;
  researchNotes: string;
  tourNotes: string;
  aiNotes: string;
  insights: FestivalInsights;
  missing: string[];
  official_url: string | null;
  tourResearchUsed: boolean;
  officialSiteUsed: boolean;
};

type RawResearch = Record<string, unknown>;

function isEmpty(value: unknown): boolean {
  const v = coerceToString(value);
  return !v || v === "없음" || v === "정보 없음" || v === "미정";
}

function computeMissing(info: OfficialInfo): string[] {
  const missing: string[] = [];
  for (const key of INFO_KEYS) {
    if (isEmpty(info[key])) {
      missing.push(KEY_LABELS[key]);
    }
  }
  return missing;
}

function pickField(raw: RawResearch, key: string): string {
  return coerceToString(raw[key]);
}

function mergeSections(...parts: (string | undefined)[]): string {
  return parts.map((p) => p?.trim()).filter(Boolean).join("\n\n");
}

function mergeOfficialLayer(
  ...layers: (Partial<OfficialInfo> | null | undefined)[]
): OfficialInfo {
  const pick = (key: keyof OfficialInfo) => {
    for (const layer of layers) {
      const v = layer?.[key];
      if (!isEmpty(v)) return coerceToString(v);
    }
    return "";
  };
  return {
    period: pick("period"),
    location: pick("location"),
    admission: pick("admission"),
    lineup: pick("lineup"),
    hours: pick("hours"),
    transport: pick("transport"),
  };
}

function extractInsights(raw: RawResearch): FestivalInsights {
  return {
    shuttleBuses: pickField(raw, "shuttle_buses"),
    parking: pickField(raw, "parking"),
    publicTransport: pickField(raw, "public_transport"),
    programsDetail: pickField(raw, "programs_detail"),
    foodBooths: pickField(raw, "food_booths"),
    tips: pickField(raw, "tips"),
    preparation: pickField(raw, "preparation"),
    nearbyAttractions: pickField(raw, "nearby_attractions"),
    crowdInfo: pickField(raw, "crowd_info"),
    accessibility: pickField(raw, "accessibility"),
    ticketDetail: pickField(raw, "ticket_detail"),
    hoursDetail: pickField(raw, "hours_detail"),
  };
}

function buildResearchNotes(raw: RawResearch, info: OfficialInfo): string {
  const sections: [string, string][] = [
    ["📅 일정·운영", mergeSections(info.period, info.hours, pickField(raw, "hours_detail"))],
    ["📍 장소·입장", mergeSections(info.location, info.admission, pickField(raw, "ticket_detail"))],
    [
      "🎭 프로그램·볼거리",
      mergeSections(info.lineup, pickField(raw, "programs_detail"), pickField(raw, "food_booths")),
    ],
    [
      "🚌 셔틀버스",
      pickField(raw, "shuttle_buses") || "별도 셔틀 정보 없음 (교통·주차 항목 참고)",
    ],
    [
      "🚗 주차",
      mergeSections(pickField(raw, "parking"), info.transport.includes("주차") ? "" : ""),
    ],
    ["🚉 대중교통", pickField(raw, "public_transport")],
    ["🍴 먹거리·부스", pickField(raw, "food_booths")],
    ["💡 방문 팁·혼잡", mergeSections(pickField(raw, "tips"), pickField(raw, "crowd_info"))],
    ["🎒 준비물·복장", pickField(raw, "preparation")],
    ["🏛 주변 관광지·1박2일", pickField(raw, "nearby_attractions")],
    ["♿ 편의·접근성", pickField(raw, "accessibility")],
    ["📩 공식 홈페이지", pickField(raw, "official_url")],
  ];

  return sections
    .filter(([, body]) => body && !isEmpty(body))
    .map(([title, body]) => `### ${title}\n${body}`)
    .join("\n\n");
}

function buildOfficialInfo(
  base: OfficialInfo,
  raw: RawResearch,
  normalized: OfficialInfo
): OfficialInfo {
  const shuttle = pickField(raw, "shuttle_buses");
  const parking = pickField(raw, "parking");
  const publicTransport = pickField(raw, "public_transport");

  const transportMerged = mergeSections(
    isEmpty(base.transport) ? normalized.transport : base.transport,
    shuttle ? `[셔틀버스]\n${shuttle}` : "",
    parking ? `[주차]\n${parking}` : "",
    publicTransport ? `[대중교통]\n${publicTransport}` : ""
  );

  const lineupMerged = mergeSections(
    isEmpty(base.lineup) ? normalized.lineup : base.lineup,
    pickField(raw, "programs_detail"),
    pickField(raw, "food_booths") ? `[먹거리]\n${pickField(raw, "food_booths")}` : "",
    pickField(raw, "nearby_attractions")
      ? `[주변 관광]\n${pickField(raw, "nearby_attractions")}`
      : ""
  );

  return {
    period: isEmpty(base.period) ? normalized.period : base.period,
    location: isEmpty(base.location) ? normalized.location : base.location,
    admission: isEmpty(base.admission)
      ? mergeSections(normalized.admission, pickField(raw, "ticket_detail"))
      : base.admission,
    lineup: lineupMerged,
    hours: isEmpty(base.hours)
      ? mergeSections(normalized.hours, pickField(raw, "hours_detail"))
      : base.hours,
    transport: transportMerged || normalized.transport,
  };
}

export async function enrichEventInfo(
  event: DraftEventInput,
  officialInfo: OfficialInfo | null
): Promise<EnrichedResearch> {
  const tourResearch = await fetchTourEventResearch(event);
  const tourOfficial = tourResearch
    ? tourResearchToOfficialInfo(tourResearch, event)
    : null;

  const base = mergeOfficialLayer(
    tourOfficial,
    officialInfo,
    {
      period: coerceToString(event.event_period),
      location: coerceToString(event.location),
      admission: "",
      lineup: coerceToString(event.feature),
      hours: "",
      transport: "",
    }
  );

  const locationAnchor = buildLocationAnchor(event);
  const tourBlock = tourResearch?.notesBlock ?? "없음";

  const systemPrompt = `당신은 한국 축제·행사 전문 리서처입니다.
네이버 블로그 방문객이 실제로 필요로 하는 실용 정보를 최대한 구체적으로 조사합니다.
반드시 행사 개최 지역 내 정보만 작성하고, 다른 도시 명소·역·터미널은 절대 넣지 마세요.
**구석구석(한국관광공사) 공식 데이터가 제공되면 최우선으로 신뢰**하고, AI 조사는 빈 항목 보완·셔틀/주차 등 실용 정보 추가용입니다.
구석구석 데이터와 충돌 시 구석구석을 따르세요. 불확실한 내용은 (추정) 표기하세요.
모든 필드는 문자열(string)로 작성하세요. JSON만 반환하세요.`;

  const userPrompt = `「${event.name}」 행사를 블로그 방문객 관점에서 깊이 조사해주세요.

${locationAnchor}

## 구석구석 공식 데이터 (최우선 출처)
${tourBlock}

## 기본 데이터
- 일정: ${event.event_period ?? "미정"}
- 장소: ${event.location ?? "미정"}
- 지역: ${event.region ?? ""}
- 특징: ${event.feature ?? ""}
- 공식 URL: ${event.official_url ?? tourResearch?.homepage ?? "없음"}
- 구석구석: ${tourResearch?.visitkoreaUrl ?? event.visitkorea_url ?? "없음"}
- 문의: ${tourResearch?.tel ?? event.tel ?? "없음"}

## 이미 수집된 정보 (구석구석+공식페이지)
- 기간: ${base.period || "없음"}
- 장소: ${base.location || "없음"}
- 입장료: ${base.admission || "없음"}
- 프로그램: ${base.lineup || "없음"}
- 운영시간: ${base.hours || "없음"}
- 교통: ${base.transport || "없음"}

## 반드시 조사할 항목 (개최 지역 기준, 구석구석에 없는 항목 위주로 보완)
1. shuttle_buses: 해당 지역 임시·셔틀버스 노선, 승차장, 운행시간, 배차, 요금
2. parking: 주차장별 이름·위치·요금·수용·도보거리·혼잡 시간
3. public_transport: 가장 가까운 KTX/SRT역·시외버스터미널에서 축제장까지 이동법
4. programs_detail: 구석구석 프로그램 외 추가 볼거리 (없으면 비움)
5. food_booths: 먹거리 거리, 대표 메뉴, 부스 운영시간
6. tips: 방문 요일·시간, 피크 타임, 사진 스팟
7. preparation: 준비물, 복장, 우천 대비
8. nearby_attractions: 개최 지역 실존 관광지 + 1박2일 동선 (타 도시 명소 금지)
9. crowd_info: 방문객 수, 혼잡 구간
10. accessibility: 유모차·휠체어·화장실 등
11. ticket_detail: 무료/유료, 예매 방법
12. hours_detail: 구역별 운영시간
13. official_url: 공식 홈페이지 전체 URL (https:// 포함)

JSON (모든 값은 문자열):
{
  "period": "",
  "location": "",
  "admission": "",
  "lineup": "",
  "hours": "",
  "transport": "",
  "shuttle_buses": "",
  "parking": "",
  "public_transport": "",
  "programs_detail": "",
  "food_booths": "",
  "tips": "",
  "preparation": "",
  "nearby_attractions": "",
  "crowd_info": "",
  "accessibility": "",
  "ticket_detail": "",
  "hours_detail": "",
  "official_url": ""
}`;

  const raw = await callLLM(systemPrompt, userPrompt, { maxTokens: 4500 });
  const parsed = parseJSONFromLLM<RawResearch>(raw);
  const normalized = normalizeOfficialInfo(parsed);
  const info = buildOfficialInfo(base, parsed, normalized);

  const parsedUrl = pickField(parsed, "official_url");
  const official_url =
    event.official_url ??
    tourResearch?.homepage ??
    (!isEmpty(parsedUrl) ? parsedUrl : null);

  const aiNotes = buildResearchNotes(parsed, info);
  const tourNotes = tourResearch?.notesBlock ?? "";
  const researchNotes = [tourNotes, aiNotes].filter(Boolean).join("\n\n");

  return {
    info,
    researchNotes,
    tourNotes,
    aiNotes,
    insights: extractInsights(parsed),
    missing: computeMissing(info),
    official_url,
    tourResearchUsed: !!tourResearch,
    officialSiteUsed: !!officialInfo,
  };
}
