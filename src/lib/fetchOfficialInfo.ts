import { callLLM, parseJSONFromLLM } from "./llm";
import { coerceToString, normalizeOfficialInfo } from "./coerceText";
import type { OfficialInfo } from "@/types/database";

const INFO_KEYS: (keyof OfficialInfo)[] = [
  "period",
  "location",
  "admission",
  "lineup",
  "hours",
  "transport",
];

const KEY_LABELS: Record<keyof OfficialInfo, string> = {
  period: "기간",
  location: "장소",
  admission: "입장료",
  lineup: "라인업",
  hours: "운영시간",
  transport: "교통·주차",
};

export async function fetchPageText(url: string): Promise<string> {
  const response = await fetch(url, {
    headers: {
      "User-Agent":
        "Mozilla/5.0 (compatible; AutoBlogBot/1.0; +https://example.com/bot)",
    },
    signal: AbortSignal.timeout(15000),
  });

  if (!response.ok) {
    throw new Error(`페이지 fetch 실패: ${response.status}`);
  }

  const html = await response.text();
  return extractTextFromHtml(html);
}

function extractTextFromHtml(html: string): string {
  let text = html
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();

  if (text.length > 12000) {
    text = text.slice(0, 12000);
  }

  return text;
}

type ParsedOfficialInfo = OfficialInfo & { missing: string[] };

export async function parseOfficialInfo(pageText: string): Promise<ParsedOfficialInfo> {
  const systemPrompt =
    "당신은 웹페이지에서 행사 정보를 추출하는 전문가입니다. JSON만 반환하세요.";

  const userPrompt = `다음 텍스트에서 아래 항목들을 추출해주세요.
없는 항목은 "없음"이라고 명시적으로 답해주세요.

항목: 기간, 장소, 입장료, 라인업, 운영시간, 교통·주차

JSON 형식:
{
  "period": "...",
  "location": "...",
  "admission": "...",
  "lineup": "...",
  "hours": "...",
  "transport": "..."
}

텍스트:
${pageText}`;

  const raw = await callLLM(systemPrompt, userPrompt, { maxTokens: 1500 });
  const parsed = normalizeOfficialInfo(
    parseJSONFromLLM<Partial<Record<keyof OfficialInfo, unknown>>>(raw)
  );

  const missing: string[] = [];
  for (const key of INFO_KEYS) {
    const value = coerceToString(parsed[key]);
    if (!value || value === "없음" || value === "정보 없음") {
      missing.push(KEY_LABELS[key]);
    }
  }

  return { ...parsed, missing };
}

export async function fetchAndParseOfficialInfo(
  url: string
): Promise<ParsedOfficialInfo> {
  const pageText = await fetchPageText(url);
  if (!pageText) {
    throw new Error("페이지에서 텍스트를 추출할 수 없습니다.");
  }
  return parseOfficialInfo(pageText);
}

export { KEY_LABELS, INFO_KEYS };
