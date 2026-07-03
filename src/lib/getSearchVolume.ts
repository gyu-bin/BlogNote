/**
 * 검색량 조회 API 연동 지점.
 * 현재는 LLM 기반 임시 추정값을 반환하며, 향후 네이버 검색광고 API로 교체 예정.
 */
export async function getSearchVolume(keyword: string): Promise<number> {
  const apiKey = process.env.NAVER_SEARCH_AD_API_KEY;

  if (apiKey && apiKey !== "your-naver-search-ad-api-key") {
    // TODO: 네이버 검색광고 API 연동
    // const response = await fetch(...)
    // return parsed volume
  }

  const { callLLM } = await import("./llm");
  const result = await callLLM(
    "당신은 한국어 검색 트렌드 분석가입니다. 숫자만 반환하세요.",
    `"${keyword}" 키워드의 월간 네이버 검색량을 추정해주세요. 0~50000 사이 정수 하나만 답하세요.`,
    { maxTokens: 50 }
  );

  const volume = parseInt(result.replace(/[^0-9]/g, ""), 10);
  return isNaN(volume) ? 3000 : volume;
}
