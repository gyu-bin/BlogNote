import type { DraftEventInput } from "@/types/database";

/** 행사 개최지와 무관하게 자주 오인·혼동되는 도시명 */
const CITY_NAMES = [
  "서울",
  "부산",
  "대구",
  "인천",
  "광주",
  "대전",
  "울산",
  "세종",
  "수원",
  "성남",
  "고양",
  "용인",
  "부천",
  "안산",
  "안양",
  "청주",
  "천안",
  "전주",
  "포항",
  "창원",
  "진주",
  "김해",
  "거제",
  "제주",
  "서귀포",
  "부여",
  "공주",
  "보령",
  "태안",
  "순천",
  "여수",
  "목포",
  "강릉",
  "춘천",
  "원주",
  "속초",
  "안동",
  "경주",
  "통영",
  "남양주",
  "화성",
  "평택",
  "의정부",
  "시흥",
  "파주",
  "김포",
  "광명",
  "군포",
  "이천",
  "양평",
  "가평",
  "담양",
  "나주",
  "익산",
  "군산",
  "제천",
  "충주",
] as const;

function extractAnchorCities(event: DraftEventInput): string[] {
  const scope = `${event.name} ${event.location ?? ""} ${event.region ?? ""}`;
  const anchors = new Set<string>();

  for (const city of CITY_NAMES) {
    if (scope.includes(city)) {
      anchors.add(city);
    }
  }

  const adminMatch = scope.matchAll(/([가-힣]{2,5})(?:시|군|구)/g);
  for (const m of adminMatch) {
    const token = m[1];
    if (token.length >= 2 && !["특별", "광역", "자치", "충청", "전라", "경상", "남도", "북도"].includes(token)) {
      anchors.add(token);
    }
  }

  return [...anchors];
}

export function buildLocationAnchor(event: DraftEventInput): string {
  const anchors = extractAnchorCities(event);
  const anchorText =
    anchors.length > 0 ? anchors.join(", ") : event.location ?? event.region ?? "미상";

  return `개최 지역 앵커: ${anchorText}
행사명: ${event.name}
장소/주소: ${event.location ?? "미정"}
광역 지역: ${event.region ?? "미정"}

[지역 고정 규칙]
- 교통·주차·셔틀·주변 관광·1박2일 코스·숙소는 위 앵커 지역(${anchorText}) 소재만 사용
- 다른 도시·타 지역 명소·역·터미널 절대 금지 (가이드 예시 문구 복사 금지)
- 이 행사에 실제 없는 프로그램(유등·불꽃놀이 등)은 억지로 넣지 말 것`;
}

export function findForeignPlaceMentions(
  content: string,
  event: DraftEventInput
): string[] {
  const anchors = extractAnchorCities(event);
  if (anchors.length === 0) return [];

  const foreign: string[] = [];
  for (const city of CITY_NAMES) {
    if (anchors.includes(city)) continue;
    if (content.includes(city)) {
      foreign.push(city);
    }
  }
  return [...new Set(foreign)];
}
