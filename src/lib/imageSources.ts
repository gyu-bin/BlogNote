/**
 * 행사·지역·공식 사이트·주변 관광지에서 섹션별로 다른 사진을 수집
 */

const SKIP_IMG = /icon|logo|favicon|sprite|button|banner-ad|1x1|pixel|emoji|avatar/i;

function isValidImageUrl(url: string): boolean {
  if (!url || !/^https?:\/\//i.test(url)) return false;
  if (SKIP_IMG.test(url)) return false;
  if (/\.(jpe?g|png|webp|gif)(\?|$)/i.test(url)) return true;
  return /visitkorea|gphoto|tong\.visitkorea|data\.go\.kr|\/img\//i.test(url);
}

function resolveUrl(src: string, base: string): string {
  try {
    return new URL(src, base).href;
  } catch {
    return src;
  }
}

/** 공식 홈페이지 HTML에서 이미지 URL 추출 */
export async function fetchOfficialPageImages(
  pageUrl: string,
  limit = 8
): Promise<string[]> {
  try {
    const res = await fetch(pageUrl, {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; AutoBlogBot/1.0)" },
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) return [];

    const html = await res.text();
    const found: string[] = [];

    const og = html.match(/property=["']og:image["']\s+content=["']([^"']+)["']/i);
    if (og?.[1]) found.push(resolveUrl(og[1], pageUrl));

    const patterns = [
      /<img[^>]+src=["']([^"']+)["']/gi,
      /<img[^>]+data-src=["']([^"']+)["']/gi,
      /background-image:\s*url\(["']?([^"')]+)["']?\)/gi,
    ];

    for (const re of patterns) {
      let m: RegExpExecArray | null;
      while ((m = re.exec(html)) !== null && found.length < limit * 2) {
        found.push(resolveUrl(m[1], pageUrl));
      }
    }

    return [...new Set(found.filter(isValidImageUrl))].slice(0, limit);
  } catch {
    return [];
  }
}

export function dedupeUrls(urls: (string | null | undefined)[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const u of urls) {
    const url = u?.trim();
    if (!url || !isValidImageUrl(url) || seen.has(url)) continue;
    seen.add(url);
    out.push(url);
  }
  return out;
}

const SECTION_KEYS = [
  "hero",
  "parking",
  "program",
  "visit",
  "course",
  "stay1",
  "stay2",
] as const;

export type SectionKey = (typeof SECTION_KEYS)[number];

/** URL 풀에서 섹션별로 겹치지 않게 배정 */
export function assignSectionImages(urls: string[]): Record<SectionKey, string | undefined> {
  const pool = dedupeUrls(urls);
  const used = new Set<string>();
  const result: Record<string, string | undefined> = {};

  for (const key of SECTION_KEYS) {
    const next = pool.find((u) => !used.has(u));
    if (next) {
      used.add(next);
      result[key] = next;
    }
  }

  return result as Record<SectionKey, string | undefined>;
}

/** 이미 쓴 URL이면 undefined — 같은 사진 반복 방지 */
export function pickUniqueImage(
  url: string | undefined,
  used: Set<string>
): string | undefined {
  if (!url || used.has(url)) return undefined;
  used.add(url);
  return url;
}
