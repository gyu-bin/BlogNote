import type { OfficialInfo } from "@/types/database";

/** LLM/JSON 응답을 안전하게 문자열로 변환 */
export function coerceToString(value: unknown): string {
  if (value == null) return "";
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  if (Array.isArray(value)) {
    return value.map(coerceToString).filter(Boolean).join("\n");
  }
  if (typeof value === "object") {
    return Object.values(value as Record<string, unknown>)
      .map(coerceToString)
      .filter(Boolean)
      .join("\n");
  }
  return String(value);
}

export function normalizeOfficialInfo(
  raw: Partial<Record<keyof OfficialInfo, unknown>>
): OfficialInfo {
  return {
    period: coerceToString(raw.period),
    location: coerceToString(raw.location),
    admission: coerceToString(raw.admission),
    lineup: coerceToString(raw.lineup),
    hours: coerceToString(raw.hours),
    transport: coerceToString(raw.transport),
  };
}
