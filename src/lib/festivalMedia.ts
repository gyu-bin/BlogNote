import { fetchFestivalDetail } from "./festivalDetail";
import {
  assignSectionImages,
  dedupeUrls,
  fetchOfficialPageImages,
  type SectionKey,
} from "./imageSources";
import { searchTourImagesByKeyword } from "./tourApiData";
import type { DraftEventInput } from "@/types/database";

export type DraftMedia = {
  hero?: string;
  parking?: string;
  program?: string;
  visit?: string;
  course?: string;
  stay1?: string;
  stay2?: string;
  mapAddress?: string;
  mapQuery?: string;
  mapx?: string;
  mapy?: string;
  naverMapUrl?: string;
};

/** 행사·지역 사진을 섹션별로 수집 — 구석구석 갤러리 → 공식페이지 → 지역 키워드 검색 순 */
export async function loadDraftMedia(
  event: DraftEventInput
): Promise<DraftMedia> {
  const media: DraftMedia = {
    mapAddress: event.location?.trim() || undefined,
    mapQuery: event.location?.trim() || event.name,
  };

  const pool: string[] = [];
  if (event.image_url?.trim()) pool.push(event.image_url.trim());

  let homepage = event.official_url?.trim() || "";

  if (event.content_id?.trim()) {
    try {
      const detail = await fetchFestivalDetail(event.content_id);
      if (detail) {
        pool.push(...detail.images);
        if (detail.address) media.mapAddress = detail.address;
        media.mapx = detail.mapx;
        media.mapy = detail.mapy;
        media.naverMapUrl = buildNaverMapUrl(
          detail.address || detail.eventPlace || event.location || event.name
        );
        if (!homepage && detail.homepage) homepage = detail.homepage;
      }
    } catch {
      // ignore
    }
  }

  // 지역 관광·숙소 사진 (여행코스·숙소 섹션용)
  const region = event.region?.trim() || "";
  const [officialImgs, tourImgs, stayImgs] = await Promise.all([
    homepage ? fetchOfficialPageImages(homepage, 8) : Promise.resolve([]),
    region
      ? searchTourImagesByKeyword(`${region} 관광`, "12", 6)
      : Promise.resolve([]),
    region
      ? searchTourImagesByKeyword(`${region} 숙박`, "32", 4)
      : Promise.resolve([]),
  ]);

  pool.push(...officialImgs, ...tourImgs, ...stayImgs);

  const assigned = assignSectionImages(dedupeUrls(pool));
  for (const key of Object.keys(assigned) as SectionKey[]) {
    if (assigned[key]) media[key] = assigned[key];
  }

  if (!media.naverMapUrl) {
    media.naverMapUrl = buildNaverMapUrl(media.mapQuery);
  }

  return media;
}

function buildNaverMapUrl(query?: string): string | undefined {
  if (!query?.trim()) return undefined;
  return `https://map.naver.com/p/search/${encodeURIComponent(query.trim())}`;
}

const IMAGE_KEYS: readonly (keyof DraftMedia)[] = [
  "hero",
  "parking",
  "program",
  "visit",
  "course",
  "stay1",
  "stay2",
];

/** [[IMAGE:key]] 마커 → 섹션 사진. 같은 사진 중복 방지 */
export function resolveImageMarker(
  key: string,
  media: DraftMedia,
  used?: Set<string>
): string | undefined {
  const k = key.toLowerCase() as keyof DraftMedia;
  if (!IMAGE_KEYS.includes(k)) return undefined;

  const direct = media[k] as string | undefined;
  if (direct && (!used || !used.has(direct))) {
    used?.add(direct);
    return direct;
  }

  // 해당 키 사진이 없으면 아직 안 쓴 다른 섹션 사진으로 대체
  for (const alt of IMAGE_KEYS) {
    const url = media[alt] as string | undefined;
    if (url && (!used || !used.has(url))) {
      used?.add(url);
      return url;
    }
  }
  return undefined;
}
