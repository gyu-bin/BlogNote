"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { FestivalDetail } from "@/lib/festivalDetail";
import { buildMapEmbedUrl } from "@/lib/festivalDetail";
import type { EnrichedResearch } from "@/lib/enrichEventInfo";
import { fetchFestivalEnrichment } from "@/lib/festivalEnrichmentClient";
import { getRegionGradient } from "@/lib/eventCardUtils";
import { setPendingEvent } from "@/lib/localDrafts";
import { tourDateToIso } from "@/lib/tourApiData";
import FestivalEnrichedPanel from "@/components/FestivalEnrichedPanel";

type Props = {
  detail: FestivalDetail;
};

function InfoCard({
  icon,
  label,
  value,
  href,
  source,
}: {
  icon: string;
  label: string;
  value?: string;
  href?: string;
  source?: "tour" | "official" | "ai";
}) {
  if (!value?.trim()) return null;
  const inner = (
    <div className="rounded-2xl border border-stone-200/80 bg-white p-4 shadow-sm transition-shadow hover:shadow-md dark:border-stone-700 dark:bg-stone-900">
      <div className="mb-1 flex items-center justify-between gap-2">
        <p className="text-xs font-medium text-amber-700 dark:text-amber-400">
          {icon} {label}
        </p>
        {source === "tour" && (
          <span className="rounded-full bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300">
            구석구석
          </span>
        )}
      </div>
      <p className="text-sm font-medium leading-relaxed text-stone-800 dark:text-stone-100">
        {value}
      </p>
    </div>
  );
  if (href) {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" className="block">
        {inner}
      </a>
    );
  }
  return inner;
}

function pickFirst(...values: (string | undefined)[]): string {
  for (const v of values) {
    const t = v?.trim();
    if (t && t !== "없음" && t !== "정보 없음") return t;
  }
  return "";
}

export default function FestivalDetailView({ detail }: Props) {
  const router = useRouter();
  const [heroError, setHeroError] = useState(false);
  const [enriched, setEnriched] = useState<EnrichedResearch | null>(null);
  const [enrichLoading, setEnrichLoading] = useState(true);
  const [enrichError, setEnrichError] = useState("");

  const gradient = getRegionGradient(detail.region);
  const heroImage = detail.images[0];
  const mapUrl = buildMapEmbedUrl(detail.address, detail.mapx, detail.mapy);
  const scheduledDate = detail.intro?.eventstartdate
    ? tourDateToIso(detail.intro.eventstartdate)
    : undefined;

  const loadEnrichment = useCallback(async () => {
    setEnrichLoading(true);
    setEnrichError("");
    try {
      const data = await fetchFestivalEnrichment(detail.contentId);
      setEnriched(data);
    } catch (err) {
      setEnrichError(
        err instanceof Error ? err.message : "추가 정보를 불러오지 못했습니다."
      );
    } finally {
      setEnrichLoading(false);
    }
  }, [detail.contentId]);

  useEffect(() => {
    loadEnrichment();
  }, [loadEnrichment]);

  const merged = enriched?.info;
  const period = pickFirst(detail.period, merged?.period);
  const location = pickFirst(detail.eventPlace, detail.address, merged?.location);
  const fee = pickFirst(detail.fee, merged?.admission, enriched?.insights.ticketDetail);
  const useTime = pickFirst(detail.useTime, merged?.hours, enriched?.insights.hoursDetail);
  const program = pickFirst(detail.program, merged?.lineup, enriched?.insights.programsDetail);

  function handleDraft() {
    setPendingEvent({
      name: detail.title,
      event_period: period || detail.period,
      location,
      region: detail.region,
      feature: detail.overview.slice(0, 200) || program.slice(0, 200),
      scheduled_date: scheduledDate,
      official_url: enriched?.official_url || detail.homepage || null,
      image_url: heroImage ?? null,
      visitkorea_url: null,
      tel: detail.tel || null,
      content_id: detail.contentId,
    });
    router.push("/drafts/generate");
  }

  return (
    <div className="pb-16">
      <Link href="/events" className="link-back mb-6 inline-flex">
        ← 행사 일정표
      </Link>

      {/* Hero */}
      <section className="relative mb-8 overflow-hidden rounded-3xl">
        {heroImage && !heroError ? (
          <div className="relative h-64 sm:h-80">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={heroImage}
              alt=""
              className="h-full w-full object-cover"
              onError={() => setHeroError(true)}
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />
            <div className="absolute inset-x-0 bottom-0 p-6 sm:p-8">
              <div className="mb-2 flex flex-wrap gap-2">
                <span className="inline-block rounded-full bg-white/20 px-3 py-1 text-xs font-semibold text-white backdrop-blur-sm">
                  {detail.region}
                </span>
                <span className="inline-block rounded-full bg-emerald-500/80 px-3 py-1 text-xs font-semibold text-white backdrop-blur-sm">
                  구석구석
                </span>
              </div>
              <h1 className="text-2xl font-bold text-white sm:text-3xl">
                {detail.title}
              </h1>
              {period && (
                <p className="mt-2 text-sm text-white/85">📅 {period}</p>
              )}
            </div>
          </div>
        ) : (
          <div className={`bg-gradient-to-br ${gradient} p-8 sm:p-10`}>
            <div className="mb-2 flex flex-wrap gap-2">
              <span className="inline-block rounded-full bg-white/20 px-3 py-1 text-xs font-semibold text-white">
                {detail.region}
              </span>
              <span className="inline-block rounded-full bg-emerald-500/80 px-3 py-1 text-xs font-semibold text-white">
                구석구석
              </span>
            </div>
            <h1 className="text-2xl font-bold text-white sm:text-3xl">
              {detail.title}
            </h1>
            {period && (
              <p className="mt-2 text-sm text-white/85">📅 {period}</p>
            )}
          </div>
        )}
      </section>

      {/* Quick actions */}
      <div className="mb-8 flex flex-wrap gap-3">
        <button onClick={handleDraft} className="btn-primary">
          ✨ 초안 작성
        </button>
        {(enriched?.official_url || detail.homepage) && (
          <a
            href={enriched?.official_url || detail.homepage}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-secondary"
          >
            공식 홈페이지
          </a>
        )}
        {detail.tel && (
          <a
            href={`tel:${detail.tel.replace(/[^0-9+]/g, "")}`}
            className="btn-secondary"
          >
            📞 {detail.tel}
          </a>
        )}
      </div>

      {/* AI + official enrichment */}
      <FestivalEnrichedPanel
        enriched={enriched ?? undefined}
        loading={enrichLoading}
        error={enrichError}
        onRetry={loadEnrichment}
      />

      {/* 구석구석 기본 정보 */}
      <section className="mb-6">
        <h2 className="mb-3 flex items-center gap-2 text-lg font-bold text-stone-900 dark:text-stone-100">
          🏛 구석구석 공식 정보
          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300">
            TourAPI
          </span>
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <InfoCard icon="📅" label="행사 기간" value={period} source="tour" />
          <InfoCard icon="📍" label="행사 장소" value={location} source="tour" />
          <InfoCard icon="💰" label="이용 요금" value={fee} source="tour" />
          <InfoCard icon="🕐" label="행사 시간" value={useTime} source="tour" />
          <InfoCard icon="🎭" label="공연 시간" value={detail.playTime} source="tour" />
          <InfoCard icon="⏱" label="관람 소요" value={detail.spendTime} source="tour" />
          <InfoCard icon="🎫" label="예매처" value={detail.bookingPlace} source="tour" />
          <InfoCard icon="🔞" label="관람 등급" value={detail.ageLimit} source="tour" />
          <InfoCard icon="⭐" label="축제 등급" value={detail.festivalGrade} source="tour" />
          <InfoCard
            icon="🌐"
            label="홈페이지"
            value={detail.homepage ? "바로가기" : undefined}
            href={detail.homepage}
            source="tour"
          />
        </div>
      </section>

      {/* Overview */}
      {detail.overview && (
        <section className="mb-10 rounded-3xl border border-emerald-200/50 bg-emerald-50/30 p-6 dark:border-emerald-800/30 dark:bg-emerald-950/15 sm:p-8">
          <div className="mb-4 flex items-center justify-between gap-2">
            <h2 className="text-lg font-bold text-stone-900 dark:text-stone-100">
              행사 소개
            </h2>
            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300">
              구석구석
            </span>
          </div>
          <div className="prose prose-stone max-w-none text-sm leading-relaxed text-stone-600 dark:prose-invert dark:text-stone-300">
            {detail.overview.split("\n").map((para, i) =>
              para.trim() ? (
                <p key={i} className="mb-3">
                  {para}
                </p>
              ) : null
            )}
          </div>
        </section>
      )}

      {/* Program */}
      {program && (
        <section className="mb-10 rounded-3xl border border-amber-200/60 bg-amber-50/50 p-6 dark:border-amber-800/40 dark:bg-amber-950/20 sm:p-8">
          <div className="mb-4 flex items-center justify-between gap-2">
            <h2 className="text-lg font-bold text-stone-900 dark:text-stone-100">
              🎭 행사 프로그램
            </h2>
            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300">
              구석구석
            </span>
          </div>
          <p className="whitespace-pre-line text-sm leading-relaxed text-stone-700 dark:text-stone-300">
            {program}
          </p>
        </section>
      )}

      {/* Place info */}
      {detail.placeInfo && (
        <section className="mb-10 rounded-3xl border border-stone-200/80 bg-stone-50/80 p-6 dark:border-stone-700 dark:bg-stone-800/40 sm:p-8">
          <div className="mb-4 flex items-center justify-between gap-2">
            <h2 className="text-lg font-bold text-stone-900 dark:text-stone-100">
              🚗 오시는 길 · 장소 안내
            </h2>
            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300">
              구석구석
            </span>
          </div>
          <p className="whitespace-pre-line text-sm leading-relaxed text-stone-700 dark:text-stone-300">
            {detail.placeInfo}
          </p>
        </section>
      )}

      {/* Gallery */}
      {detail.images.length > 1 && (
        <section className="mb-10">
          <h2 className="mb-4 text-lg font-bold text-stone-900 dark:text-stone-100">
            📷 갤러리
          </h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {detail.images.slice(1, 10).map((src, i) => (
              <div
                key={src}
                className="group overflow-hidden rounded-2xl border border-stone-200/80 shadow-sm dark:border-stone-700"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={src}
                  alt={`${detail.title} ${i + 2}`}
                  className="h-48 w-full object-cover transition duration-300 group-hover:scale-105"
                  loading="lazy"
                />
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Map */}
      {mapUrl && (
        <section className="mb-10">
          <h2 className="mb-4 text-lg font-bold text-stone-900 dark:text-stone-100">
            🗺 위치
          </h2>
          {detail.address && (
            <p className="mb-3 text-sm text-stone-600 dark:text-stone-400">
              📍 {detail.address}
            </p>
          )}
          <div className="overflow-hidden rounded-3xl border border-stone-200/80 shadow-sm dark:border-stone-700">
            <iframe
              title="행사 위치 지도"
              src={mapUrl}
              className="h-72 w-full border-0 sm:h-96"
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
            />
          </div>
          {detail.address && (
            <a
              href={`https://map.kakao.com/?q=${encodeURIComponent(detail.address)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 inline-block text-sm text-amber-700 hover:underline dark:text-amber-400"
            >
              카카오맵에서 크게 보기 →
            </a>
          )}
        </section>
      )}

      <p className="text-center text-xs text-stone-400">
        데이터 출처: 한국관광공사 TourAPI (구석구석)
        {enriched?.officialSiteUsed && " · 공식 홈페이지"}
        {enriched && " · AI 보강"}
      </p>
    </div>
  );
}
