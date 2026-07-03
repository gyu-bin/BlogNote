"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { SearchEvent } from "@/types/database";
import {
  filterSearchEvents,
  getMonthOptions,
  normalizeRegion,
  resolveEventRegion,
} from "@/lib/searchEventsUtils";
import { setPendingEvent } from "@/lib/localDrafts";
import EventCard from "@/components/EventCard";
import EventFilterBar from "@/components/EventFilterBar";

const CACHE_KEY = "festival_search_events_v6";

function normalizeEvent(event: SearchEvent): SearchEvent {
  const regionSource =
    event.regionSource?.trim() ||
    `${event.location ?? ""}`.trim();
  const region = normalizeRegion("", regionSource);
  return { ...event, regionSource, region };
}

type Props = {
  onMessage: (msg: string) => void;
};

export default function EventSearchPanel({ onMessage }: Props) {
  const router = useRouter();
  const [allEvents, setAllEvents] = useState<SearchEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [region, setRegion] = useState("전체");
  const [month, setMonth] = useState("전체");
  const [query, setQuery] = useState("");
  const [dataSource, setDataSource] = useState<"api" | "file">("api");
  const [tourPrimary, setTourPrimary] = useState(false);
  const [withImageCount, setWithImageCount] = useState(0);
  const [tourError, setTourError] = useState<string | null>(null);

  const monthOptions = useMemo(() => getMonthOptions(), []);

  const visibleEvents = useMemo(
    () => filterSearchEvents(allEvents, region, month, query),
    [allEvents, region, month, query]
  );

  const sourceLabel =
    dataSource === "file"
      ? "로컬 JSON"
      : tourPrimary
        ? "구석구석 + 공공데이터"
        : tourError
          ? "공공데이터 (구석구석 연동 대기)"
          : "공공데이터 API";

  const loadEvents = useCallback(async () => {
    setLoading(true);
    onMessage("");
    try {
      const res = await fetch("/api/events/search");
      const data = await res.json();
      if (data.error) {
        onMessage(`오류: ${data.error}`);
      } else {
        const events = (data.events as SearchEvent[]).map(normalizeEvent);
        setAllEvents(events);
        setDataSource(data.source === "file" ? "file" : "api");
        setTourPrimary(Boolean(data.tourPrimary ?? data.tourEnriched));
        setWithImageCount(data.withImage ?? 0);
        setTourError(data.tourError ?? null);
        localStorage.setItem(CACHE_KEY, JSON.stringify(events));
      }
    } catch {
      onMessage("행사 조회 중 오류가 발생했습니다.");
    }
    setLoading(false);
  }, [onMessage]);

  useEffect(() => {
    const cached = localStorage.getItem(CACHE_KEY);
    if (cached) {
      try {
        const parsed = JSON.parse(cached) as SearchEvent[];
        setAllEvents(parsed.map(normalizeEvent));
        setLoading(false);
        return;
      } catch {
        localStorage.removeItem(CACHE_KEY);
      }
    }
    loadEvents();
  }, [loadEvents]);

  function handleStartDraft(event: SearchEvent) {
    const eventRegion = resolveEventRegion(event);
    setPendingEvent({
      name: event.name,
      event_period: event.event_period,
      location: event.location,
      region: eventRegion,
      feature: event.feature,
      scheduled_date: event.scheduled_date,
      official_url: event.official_url,
      image_url: event.image_url,
      visitkorea_url: event.visitkorea_url,
      tel: event.tel,
      content_id: event.content_id,
    });
    router.push("/drafts/generate");
  }

  return (
    <section className="mb-10">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="mb-1 text-sm font-medium text-amber-700 dark:text-amber-400">
            전국 문화축제
          </p>
          <h2 className="text-2xl font-bold tracking-tight text-stone-900 dark:text-stone-100">
            행사 일정표
          </h2>
          <p className="mt-1 text-sm text-stone-500 dark:text-stone-400">
            {sourceLabel} · 오늘부터 연말까지
            {tourPrimary && withImageCount > 0 && (
              <span className="text-amber-700 dark:text-amber-400">
                {" "}
                · 이미지 {withImageCount}건
              </span>
            )}
          </p>
          {tourError && !loading && (
            <p className="mt-1 text-xs text-amber-700 dark:text-amber-400">
              구석구석(TourAPI) 연동 대기 중 —{" "}
              <a
                href="https://www.data.go.kr/data/15101578/openapi.do"
                target="_blank"
                rel="noopener noreferrer"
                className="underline hover:text-amber-900 dark:hover:text-amber-300"
              >
                관광정보 서비스 활용신청
              </a>
              승인 후 dev 서버 재시작하고 새로고침하세요.
            </p>
          )}
        </div>
        <button
          onClick={loadEvents}
          disabled={loading}
          className="btn-primary"
        >
          {loading ? "불러오는 중..." : "새로고침"}
        </button>
      </div>

      <EventFilterBar
        region={region}
        month={month}
        query={query}
        monthOptions={monthOptions}
        onRegionChange={setRegion}
        onMonthChange={setMonth}
        onQueryChange={setQuery}
        countLabel={
          loading
            ? "데이터 로딩 중..."
            : region !== "전체"
              ? `${region} ${visibleEvents.length}건 · 전체 ${allEvents.length}건`
              : `전체 ${visibleEvents.length}건`
        }
      />

      {loading ? (
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="h-52 animate-pulse rounded-2xl bg-stone-200/60 transition hover:bg-stone-200/80 dark:bg-stone-800/60 dark:hover:bg-stone-800/80"
            />
          ))}
        </div>
      ) : visibleEvents.length === 0 ? (
        <div className="mt-6 rounded-2xl border border-dashed border-stone-300 bg-white/60 py-16 text-center dark:border-stone-700 dark:bg-stone-900/40">
          <p className="text-stone-500 dark:text-stone-400">
            {allEvents.length === 0
              ? "행사 데이터를 불러오지 못했습니다."
              : region !== "전체"
                ? `${region} 지역 행사가 없습니다.`
                : "필터 조건에 맞는 행사가 없습니다."}
          </p>
        </div>
      ) : (
        <div
          key={`${region}-${month}-${query}`}
          className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
        >
          {visibleEvents.map((event) => {
            const displayRegion = resolveEventRegion(event);
            return (
              <EventCard
                key={`${displayRegion}-${event.name}-${event.scheduled_date}`}
                name={event.name}
                region={displayRegion}
                eventPeriod={event.event_period}
                location={event.location}
                feature={event.feature}
                scheduledDate={event.scheduled_date}
                imageUrl={event.image_url}
                detailHref={
                  event.content_id
                    ? `/events/festival/${event.content_id}`
                    : undefined
                }
                tel={event.tel}
                primaryLabel="초안 작성"
                onPrimary={() => handleStartDraft(event)}
              />
            );
          })}
        </div>
      )}
    </section>
  );
}
