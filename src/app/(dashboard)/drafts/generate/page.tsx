"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import type { DraftEventInput } from "@/types/database";
import DraftGeneratingLoader from "@/components/DraftGeneratingLoader";
import {
  clearPendingEvent,
  peekPendingEvent,
  saveLocalDraft,
} from "@/lib/localDrafts";

type Step = "prepare" | "tour" | "official" | "enrich" | "generate" | "done" | "error";

function hasTourSource(event: DraftEventInput | null): boolean {
  return Boolean(event?.content_id?.trim() || event?.visitkorea_url?.trim());
}

export default function DraftGeneratePage() {
  const router = useRouter();
  const startedRef = useRef(false);
  const [event, setEvent] = useState<DraftEventInput | null>(null);
  const [step, setStep] = useState<Step>("prepare");
  const [error, setError] = useState("");
  const [statusText, setStatusText] = useState("준비 중...");

  const loaderSteps = useMemo(
    () => [
      { id: "prepare" as const, label: "행사 정보 확인" },
      {
        id: "tour" as const,
        label: "구석구석 정보 수집",
        skip: !hasTourSource(event),
      },
      {
        id: "official" as const,
        label: "공식 홈페이지 수집",
        skip: !event?.official_url,
      },
      { id: "enrich" as const, label: "AI 상세 정보 보강" },
      { id: "generate" as const, label: "큐나로그 초안 작성" },
    ],
    [event]
  );

  const visibleSteps = loaderSteps.filter((s) => !s.skip);

  useEffect(() => {
    if (startedRef.current) return;

    const pending = peekPendingEvent();
    if (!pending) {
      router.replace("/events");
      return;
    }

    startedRef.current = true;
    setEvent(pending);
    runGeneration(pending);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function runGeneration(eventData: DraftEventInput) {
    try {
      setStep("prepare");
      setStatusText("행사 정보를 확인하고 있어요...");

      if (hasTourSource(eventData)) {
        setStep("tour");
        setStatusText("구석구석에서 공식 축제 정보를 가져오고 있어요...");
      }

      if (eventData.official_url) {
        setStep("official");
        setStatusText("공식 홈페이지에서 정보를 수집하고 있어요...");
      }

      setStep("enrich");
      setStatusText("구석구석 데이터와 AI로 셔틀·주차·프로그램을 보강하고 있어요...");

      const researchRes = await fetch("/api/drafts/research", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ event: eventData, fetchOfficial: true }),
      });
      const research = await researchRes.json();
      if (!researchRes.ok) {
        throw new Error(research.error ?? "정보 보강 실패");
      }

      setStep("generate");
      setStatusText("큐나로그 템플릿에 맞춰 초안을 작성하고 있어요...");

      const res = await fetch("/api/drafts/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          event: {
            ...eventData,
            official_url: research.official_url ?? eventData.official_url,
          },
          officialInfo: research.officialInfo,
          researchNotes: research.researchNotes,
          missing: research.missing,
          fetchOfficial: false,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error ?? "초안 생성 실패");
      }

      const id = data.id ?? crypto.randomUUID();
      saveLocalDraft({
        id,
        event_name: data.event_name,
        title: data.title,
        content: data.content,
        missing_info: data.missing_info ?? [],
        status: "draft",
        created_at: new Date().toISOString(),
        poster_image_url: data.media?.hero ?? null,
        section_images: data.media
          ? {
              ...(data.media.parking ? { parking: data.media.parking } : {}),
              ...(data.media.program ? { program: data.media.program } : {}),
              ...(data.media.visit ? { visit: data.media.visit } : {}),
              ...(data.media.course ? { course: data.media.course } : {}),
              ...(data.media.stay1 ? { stay1: data.media.stay1 } : {}),
              ...(data.media.stay2 ? { stay2: data.media.stay2 } : {}),
            }
          : null,
        map_address: data.media?.mapAddress ?? null,
        map_query: data.media?.mapQuery ?? null,
        naver_map_url: data.media?.naverMapUrl ?? null,
        event_content_id: eventData.content_id ?? null,
        event_official_url: research.official_url ?? eventData.official_url ?? null,
        event_location: eventData.location ?? null,
        event_region: eventData.region ?? null,
        event_image_url: eventData.image_url ?? null,
      });
      clearPendingEvent();

      setStep("done");
      setStatusText("초안이 완성됐어요!");
      router.replace(`/drafts/${id}`);
    } catch (err) {
      setStep("error");
      setError(err instanceof Error ? err.message : "초안 생성 중 오류가 발생했습니다.");
    }
  }

  if (!event) return null;

  return (
    <div className="mx-auto max-w-lg py-16">
      <Link
        href="/events"
        className="mb-8 inline-block text-sm text-stone-500 hover:text-stone-800 dark:text-stone-400 dark:hover:text-stone-200"
      >
        ← 행사 일정표
      </Link>

      {step === "error" ? (
        <div className="rounded-2xl border border-stone-200 bg-white p-8 shadow-sm dark:border-stone-700 dark:bg-stone-900">
          <p className="mb-1 text-sm font-medium text-amber-600 dark:text-amber-400">
            AI 초안 작성
          </p>
          <h1 className="mb-6 text-xl font-bold text-stone-900 dark:text-stone-100">
            {event.name}
          </h1>
          <p className="mb-4 text-sm text-red-600 dark:text-red-400">{error}</p>
          <button
            onClick={() => runGeneration(event)}
            className="rounded-xl bg-stone-900 px-4 py-2 text-sm text-white dark:bg-amber-500 dark:text-stone-950"
          >
            다시 시도
          </button>
        </div>
      ) : (
        <DraftGeneratingLoader
          eventName={event.name}
          statusText={statusText}
          steps={visibleSteps}
          currentStep={step}
        />
      )}
    </div>
  );
}
