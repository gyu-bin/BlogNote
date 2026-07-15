import { callLLM, parseJSONFromLLM } from "./llm";
import {
  buildLocationAnchor,
  findForeignPlaceMentions,
} from "./locationContext";
import { KYUNALOG_GUIDE } from "./prompts/kyunalog-guide";
import { QQAD_FESTIVAL_TEMPLATE } from "./prompts/qqad-template";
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
- **qq_ad 레퍼런스 템플릿 그대로** (섹션·이모지·[[MAP]]·[[IMAGE:...]] 마커 포함)
- 행사 유형 판단: 방문형(축제·전시)이면 A 섹션(주차·셔틀·프로그램·먹거리), 참가형(마라톤·접수 대회)이면 B 섹션(코스·참가비·기념품·신청 방법·취소표) 중심으로 Q. 4~6개 구성
- 이미지 마커 6개 모두 지정 위치에: [[IMAGE:hero]] [[IMAGE:visit]] [[IMAGE:program]] [[IMAGE:course]] [[IMAGE:stay1]] [[IMAGE:stay2]]
- 마크다운 표 **4개 이상 필수**: 기본정보 + 유형별 표(주차장/코스·참가비/프로그램/먹거리/취소표) + DAY 코스
- Q. 주차·위치 섹션에 [[MAP]]
- ©Qunalog {연도} 포함
- 큐나로그 AEO·지역 정확성·~해요체·문장 한 줄씩
- 레퍼런스 말투: "~인데요," "~겠죠?" 구어체 연결 + 감정 표현("..!", "ㅠㅠ") 2~3회 + 개인 어필("저희가 알아본") 1~2회
- 구체 수치(가격·거리·시간·기간·인원·횟수) **12개 이상**, 본문 **4,000자 이상**
- 라인업·프로그램·주차는 뭉뚱그리지 말고 날짜·시간대·요금·장소명까지 구체적으로
- 숙소는 실존 숙소 2곳 + "1박 N만원대" 가격 수치 + ♡{숙소명} 최저가 예약하기♡
- 해시태그 15개, 출처표기 (정보와 사진 출처)

${QQAD_FESTIVAL_TEMPLATE}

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
