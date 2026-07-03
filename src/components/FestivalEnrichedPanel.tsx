"use client";

import type { EnrichedResearch } from "@/lib/enrichEventInfo";
import {
  buildInsightSections,
  sourceBadge,
  type InsightSection,
} from "@/lib/festivalEnrichmentClient";

type Props = {
  enriched?: EnrichedResearch;
  loading?: boolean;
  error?: string;
  onRetry?: () => void;
};

function SourceTag({ source }: { source: InsightSection["source"] }) {
  const badge = sourceBadge(source);
  return (
    <span
      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${badge.className}`}
    >
      {badge.label}
    </span>
  );
}

function InsightCard({ section }: { section: InsightSection }) {
  return (
    <article className="rounded-2xl border border-stone-200/80 bg-white p-5 shadow-sm transition-shadow hover:shadow-md dark:border-stone-700 dark:bg-stone-900">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100">
          {section.icon} {section.title}
        </h3>
        <SourceTag source={section.source} />
      </div>
      <p className="whitespace-pre-line text-sm leading-relaxed text-stone-600 dark:text-stone-300">
        {section.body}
      </p>
    </article>
  );
}

function LoadingSkeleton() {
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3 rounded-2xl border border-violet-200/60 bg-violet-50/50 p-4 dark:border-violet-800/40 dark:bg-violet-950/20">
        <div className="h-5 w-5 animate-spin rounded-full border-2 border-violet-300 border-t-violet-600 dark:border-violet-700 dark:border-t-violet-400" />
        <div>
          <p className="text-sm font-medium text-violet-900 dark:text-violet-200">
            AI가 방문 정보를 모으는 중...
          </p>
          <p className="text-xs text-violet-700/80 dark:text-violet-300/80">
            구석구석 · 공식 홈페이지 · AI 보강을 종합합니다
          </p>
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="h-32 animate-pulse rounded-2xl bg-stone-100 dark:bg-stone-800"
          />
        ))}
      </div>
    </div>
  );
}

export default function FestivalEnrichedPanel({
  enriched,
  loading,
  error,
  onRetry,
}: Props) {
  if (loading || (!enriched && !error)) return <LoadingSkeleton />;

  if (error) {
    return (
      <section className="mb-10 rounded-3xl border border-red-200/80 bg-red-50/50 p-6 dark:border-red-900/40 dark:bg-red-950/20">
        <p className="mb-3 text-sm text-red-700 dark:text-red-300">{error}</p>
        {onRetry && (
          <button onClick={onRetry} className="btn-secondary !py-2 text-sm">
            다시 시도
          </button>
        )}
      </section>
    );
  }

  if (!enriched) return null;

  const sections = buildInsightSections(enriched);
  const highlights = sections.filter((s) =>
    ["tips", "crowd", "prep", "nearby"].includes(s.id)
  );
  const transport = sections.filter((s) =>
    ["shuttle", "parking", "transit", "transport"].includes(s.id)
  );
  const programFood = sections.filter((s) =>
    ["programs", "food", "ticket", "hours"].includes(s.id)
  );
  const access = sections.filter((s) => s.id === "access");

  const sources: string[] = [];
  if (enriched.tourResearchUsed) sources.push("구석구석");
  if (enriched.officialSiteUsed) sources.push("공식 홈페이지");
  sources.push("AI 보강");

  return (
    <section className="mb-10 space-y-8">
      <div className="rounded-3xl border border-violet-200/60 bg-gradient-to-br from-violet-50/80 via-white to-amber-50/50 p-6 dark:border-violet-800/30 dark:from-violet-950/30 dark:via-stone-900 dark:to-amber-950/20 sm:p-8">
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-violet-600 px-3 py-1 text-xs font-semibold text-white dark:bg-violet-500">
            ✨ 종합 가이드
          </span>
          {sources.map((s) => (
            <span
              key={s}
              className="rounded-full bg-white/80 px-2.5 py-0.5 text-xs font-medium text-stone-600 shadow-sm dark:bg-stone-800 dark:text-stone-300"
            >
              {s}
            </span>
          ))}
        </div>
        <h2 className="mb-2 text-xl font-bold text-stone-900 dark:text-stone-100">
          방문 전 알아두면 좋은 정보
        </h2>
        <p className="text-sm text-stone-600 dark:text-stone-400">
          구석구석 공식 데이터를 바탕으로, 공식 홈페이지와 AI가 실용 정보를
          보완했습니다. 불확실한 내용은 (추정)으로 표기될 수 있습니다.
        </p>
      </div>

      {highlights.length > 0 && (
        <div>
          <h3 className="mb-3 text-sm font-bold uppercase tracking-wide text-stone-500 dark:text-stone-400">
            방문 가이드
          </h3>
          <div className="grid gap-3 sm:grid-cols-2">
            {highlights.map((s) => (
              <InsightCard key={s.id} section={s} />
            ))}
          </div>
        </div>
      )}

      {transport.length > 0 && (
        <div>
          <h3 className="mb-3 text-sm font-bold uppercase tracking-wide text-stone-500 dark:text-stone-400">
            교통 · 주차 · 셔틀
          </h3>
          <div className="grid gap-3 sm:grid-cols-2">
            {transport.map((s) => (
              <InsightCard key={s.id} section={s} />
            ))}
          </div>
        </div>
      )}

      {programFood.length > 0 && (
        <div>
          <h3 className="mb-3 text-sm font-bold uppercase tracking-wide text-stone-500 dark:text-stone-400">
            프로그램 · 먹거리 · 티켓
          </h3>
          <div className="grid gap-3 sm:grid-cols-2">
            {programFood.map((s) => (
              <InsightCard key={s.id} section={s} />
            ))}
          </div>
        </div>
      )}

      {access.length > 0 && (
        <div>
          <h3 className="mb-3 text-sm font-bold uppercase tracking-wide text-stone-500 dark:text-stone-400">
            편의 · 접근성
          </h3>
          <div className="grid gap-3 sm:grid-cols-2">
            {access.map((s) => (
              <InsightCard key={s.id} section={s} />
            ))}
          </div>
        </div>
      )}

      {sections.length === 0 && (
        <p className="text-center text-sm text-stone-500">
          추가로 보강할 정보가 없습니다.
        </p>
      )}
    </section>
  );
}
