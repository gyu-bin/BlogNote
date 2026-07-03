import { fetchFestivalDetail } from "./festivalDetail";
import { fetchOfficialPageImages } from "./imageSources";
import type { DraftEventInput } from "@/types/database";

export type DraftMedia = {
  hero?: string;
  mapAddress?: string;
  mapQuery?: string;
  mapx?: string;
  mapy?: string;
  naverMapUrl?: string;
};

/** 행사 대표 사진 1장만 — 구석구석·행사 썸네일·공식 og:image 우선 */
export async function loadDraftMedia(
  event: DraftEventInput
): Promise<DraftMedia> {
  const media: DraftMedia = {
    mapAddress: event.location?.trim() || undefined,
    mapQuery: event.location?.trim() || event.name,
  };

  let hero: string | undefined = event.image_url?.trim() || undefined;

  if (event.content_id?.trim()) {
    try {
      const detail = await fetchFestivalDetail(event.content_id);
      if (detail) {
        if (detail.images[0]) hero = detail.images[0];
        if (detail.address) media.mapAddress = detail.address;
        media.mapx = detail.mapx;
        media.mapy = detail.mapy;
        media.naverMapUrl = buildNaverMapUrl(
          detail.address || detail.eventPlace || event.location || event.name
        );
        if (!hero && detail.homepage) {
          const og = await fetchOfficialPageImages(detail.homepage, 1);
          if (og[0]) hero = og[0];
        }
      }
    } catch {
      // ignore
    }
  }

  if (!hero && event.official_url) {
    const og = await fetchOfficialPageImages(event.official_url, 1);
    if (og[0]) hero = og[0];
  }

  if (hero) media.hero = hero;

  if (!media.naverMapUrl) {
    media.naverMapUrl = buildNaverMapUrl(media.mapQuery);
  }

  return media;
}

function buildNaverMapUrl(query?: string): string | undefined {
  if (!query?.trim()) return undefined;
  return `https://map.naver.com/p/search/${encodeURIComponent(query.trim())}`;
}

/** 타이틀(hero) 사진만 사용 — 나머지 [[IMAGE:...]] 마커는 무시 */
export function resolveImageMarker(
  key: string,
  media: DraftMedia,
  _used?: Set<string>
): string | undefined {
  if (key.toLowerCase() !== "hero") return undefined;
  return media.hero;
}
