import { callLLM, parseJSONFromLLM } from "./llm";
import {
  buildLocationAnchor,
  findForeignPlaceMentions,
} from "./locationContext";
import { KYUNALOG_GUIDE } from "./prompts/kyunalog-guide";
import type { DraftEventInput, OfficialInfo } from "@/types/database";

type DraftResult = {
  title: string;
  content: string;
  missing_info: string[];
};

function buildUserPrompt(
  event: DraftEventInput,
  infoBlock: string,
  researchBlock: string,
  missingInfo: string[],
  fixNote?: string
): string {
  const locationAnchor = buildLocationAnchor(event);

  return `다음 행사 정보를 바탕으로 네이버 블로그 초안을 작성해주세요.

${locationAnchor}

## 행사 기본 정보
- 행사명: ${event.name}
- 일정: ${event.event_period ?? "미정"}
- 위치: ${event.location ?? "미정"}
- 지역: ${event.region ?? ""}
- 특징: ${event.feature ?? ""}
- 공식 URL: ${event.official_url ?? "없음"}
- 구석구석: ${event.visitkorea_url ?? "없음"}
- 문의: ${event.tel ?? "없음"}

## 수집·보강된 상세 정보
${infoBlock}
${researchBlock}

## 아직 불확실한 항목
${missingInfo.length > 0 ? missingInfo.join(", ") : "없음"}
${fixNote ? `\n## 수정 요청\n${fixNote}\n` : ""}

## 작성 규칙
- 큐나로그 가이드의 AEO 원칙, 제목 공식, 인트로 3요소, 소제목 질문형, 핵심정보 표, Q&A 6개, 1박2일 코스, 숙소 추천, 추천총평, 해시태그 15개, 출처표기 모두 반영
- **지역 정확성 최우선**: 1박2일 코스·주변 관광·숙소·역/터미널은 개최 지역 내 실존 장소만. 가이드 예시 문구 복사 금지
- 문체: ~해요/했어요체, 문장 하나당 한 줄
- 핵심정보 표: 일정·운영시간·장소·입장료·주차·공식 홈페이지(URL 링크) 구체적으로
- Q2: 이 축제 **실제 프로그램**만 (없는 유등·불꽃놀이·드론쇼 억지 삽입 금지)
- Q3: 입장료·유료 프로그램·예매
- Q4: 교통·주차·셔틀 — **개최 지역** 기준 역/터미널만
- Q5: 방문 팁·준비물·주변 관광 (개최 지역만)
- Q6: 1박2일 코스 + 숙소 2곳 (개최 지역 소재, 실존 명소·숙소명)
- 인용 블록(> 🚗 주차 / > 🚌 셔틀 / > 💡 TIP) 활용
- 구체 수치 8개 이상, 본문 3,000자 이상
- 구석구석 URL이 있으면 출처표기에 포함
- 구석구석·조사 노트의 프로그램·일정·요금을 우선 반영

JSON 형식으로 반환:
{
  "title": "블로그 제목",
  "content": "본문 전체 (마크다운)"
}`;
}

export async function generateDraft(
  event: DraftEventInput,
  officialInfo: OfficialInfo | null,
  missingInfo: string[],
  researchNotes?: string
): Promise<DraftResult> {
  const infoBlock = officialInfo
    ? `
기간: ${officialInfo.period}
장소: ${officialInfo.location}
입장료: ${officialInfo.admission}
라인업·프로그램: ${officialInfo.lineup}
운영시간: ${officialInfo.hours}
교통·주차·셔틀: ${officialInfo.transport}
`
    : "공식정보 수집 전";

  const researchBlock = researchNotes
    ? `\n## AI 심층 조사 노트 (반드시 본문에 반영, 타 지역 정보는 제외)\n${researchNotes}\n`
    : "";

  let userPrompt = buildUserPrompt(event, infoBlock, researchBlock, missingInfo);
  let raw = await callLLM(KYUNALOG_GUIDE, userPrompt, { maxTokens: 8000 });
  let result = parseJSONFromLLM<{ title: string; content: string }>(raw);

  const foreignPlaces = findForeignPlaceMentions(result.content, event);
  if (foreignPlaces.length > 0) {
    const fixNote = `이전 초안에 개최지와 무관한 지명이 포함됐습니다: ${foreignPlaces.join(", ")}.
해당 지명과 관련 관광지·역·숙소를 모두 삭제하고, ${event.location ?? event.name} 개최 지역의 실존 명소·교통·숙소로만 다시 작성하세요.`;

    userPrompt = buildUserPrompt(
      event,
      infoBlock,
      researchBlock,
      missingInfo,
      fixNote
    );
    raw = await callLLM(KYUNALOG_GUIDE, userPrompt, { maxTokens: 8000 });
    result = parseJSONFromLLM<{ title: string; content: string }>(raw);
  }

  return {
    title: result.title,
    content: result.content,
    missing_info: missingInfo,
  };
}
