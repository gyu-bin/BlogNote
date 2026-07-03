/**
 * TourAPI 연결 테스트: node --env-file=.env.local scripts/test-tour-api.mjs
 */

const TOUR_API_BASE = "https://apis.data.go.kr/B551011/KorService2";

function formatServiceKeyForUrl(key) {
  const trimmed = key.trim();
  let raw = trimmed;
  if (/%[0-9A-Fa-f]{2}/.test(trimmed)) {
    try {
      raw = decodeURIComponent(trimmed);
    } catch {
      raw = trimmed;
    }
  }
  return encodeURIComponent(raw);
}

function getKey() {
  return (
    process.env.TOUR_API_SERVICE_KEY?.trim() ||
    process.env.DATA_GO_KR_SERVICE_KEY?.trim()
  );
}

function getMobileApp() {
  return process.env.TOUR_API_MOBILE_APP?.trim() || "AutoBlog";
}

function getMobileOs() {
  return process.env.TOUR_API_MOBILE_OS?.trim() || "WEB";
}

async function probeWithKey(serviceKeyInUrl, label) {
  const today = new Date();
  const eventStartDate = [
    today.getFullYear(),
    String(today.getMonth() + 1).padStart(2, "0"),
    String(today.getDate()).padStart(2, "0"),
  ].join("");
  const eventEndDate = `${today.getFullYear()}1231`;

  const params = new URLSearchParams({
    MobileOS: getMobileOs(),
    MobileApp: getMobileApp(),
    _type: "json",
    eventStartDate,
    eventEndDate,
    areaCode: "1",
    numOfRows: "1",
    pageNo: "1",
    arrange: "C",
  });

  const url = `${TOUR_API_BASE}/searchFestival2?serviceKey=${serviceKeyInUrl}&${params}`;
  const res = await fetch(url);
  const text = await res.text();
  const unauthorized =
    res.status === 401 ||
    text.startsWith("Unauthorized") ||
    text.startsWith("Forbidden");

  if (unauthorized) {
    return { label, ok: false, httpStatus: res.status, error: text.trim().slice(0, 40) };
  }

  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return { label, ok: false, error: "invalid json" };
  }

  return {
    label,
    ok: data?.response?.header?.resultCode === "0000",
    resultCode: data?.response?.header?.resultCode,
    resultMsg: data?.response?.header?.resultMsg,
  };
}

async function probe(areaCode) {
  const key = getKey();
  if (!key) {
    console.error("TOUR_API_SERVICE_KEY 없음");
    process.exit(1);
  }

  const encodingFromPortal = key.includes("%")
    ? key.trim()
    : encodeURIComponent(key.trim());

  const attempts = [
    await probeWithKey(formatServiceKeyForUrl(key), "decode+encode"),
    await probeWithKey(encodingFromPortal, "encoding-as-is"),
  ];

  const hit = attempts.find((a) => a.ok);
  if (hit) return { ...hit, areaCode, count: 1 };

  const best = attempts[0];
  return {
    ok: false,
    error: best.error || best.resultMsg || "Unauthorized",
    httpStatus: best.httpStatus,
    resultCode: best.resultCode,
    areaCode,
    attempts,
  };
}

const result = await probe(1);
console.log(
  JSON.stringify(
    {
      ...result,
      mobileApp: getMobileApp(),
      mobileOs: getMobileOs(),
      keySource: process.env.TOUR_API_SERVICE_KEY
        ? "TOUR_API_SERVICE_KEY"
        : "DATA_GO_KR_SERVICE_KEY",
    },
    null,
    2
  )
);
process.exit(result.ok ? 0 : 1);
