"use client";

import { useState } from "react";
import Link from "next/link";
import { formatMonthDay, getRegionGradient } from "@/lib/eventCardUtils";

type EventCardProps = {
  name: string;
  region: string;
  eventPeriod: string;
  location: string;
  feature?: string | null;
  scheduledDate?: string | null;
  imageUrl?: string | null;
  detailHref?: string | null;
  tel?: string | null;
  searchVolume?: number | null;
  isUploaded?: boolean;
  href?: string;
  primaryLabel?: string;
  secondaryLabel?: string;
  onPrimary?: () => void;
  onSecondary?: () => void;
  loading?: boolean;
};

export default function EventCard({
  name,
  region,
  eventPeriod,
  location,
  feature,
  scheduledDate,
  imageUrl,
  detailHref,
  tel,
  searchVolume,
  isUploaded,
  href,
  primaryLabel = "초안 작성",
  secondaryLabel,
  onPrimary,
  onSecondary,
  loading,
}: EventCardProps) {
  const gradient = getRegionGradient(region);
  const [imgError, setImgError] = useState(false);
  const showImage = imageUrl && !imgError;

  const titleHref = href ?? detailHref ?? undefined;
  const titleNode = titleHref ? (
    <Link
      href={titleHref}
      className="mt-0.5 block text-lg font-bold leading-snug transition-colors duration-200 group-hover:text-amber-200 hover:underline"
    >
      {name}
    </Link>
  ) : (
    <h3 className="mt-0.5 text-lg font-bold leading-snug transition-colors duration-200 group-hover:text-amber-100">
      {name}
    </h3>
  );

  return (
    <article className="card-interactive group flex flex-col overflow-hidden rounded-2xl border border-stone-200/80 bg-white shadow-sm hover:border-amber-300/60 hover:ring-1 hover:ring-amber-500/10 dark:border-stone-700/80 dark:bg-stone-900 dark:hover:border-amber-600/40 dark:hover:ring-amber-500/10">
      {showImage ? (
        <div className="relative h-44 w-full overflow-hidden">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={imageUrl}
            alt=""
            className="h-full w-full object-cover transition duration-500 ease-out group-hover:scale-110 group-hover:brightness-105"
            loading="lazy"
            onError={() => setImgError(true)}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent transition duration-300 group-hover:from-black/80" />
          <div className="absolute inset-x-0 bottom-0 p-4 text-white">
            <div className="flex items-end justify-between gap-2">
              <div className="min-w-0 flex-1">
                {scheduledDate && (
                  <p className="text-xs font-medium text-white/80 transition group-hover:text-white">
                    {formatMonthDay(scheduledDate)}
                  </p>
                )}
                {titleNode}
              </div>
              <span className="shrink-0 rounded-full bg-white/20 px-2.5 py-0.5 text-xs font-semibold backdrop-blur-sm transition duration-200 group-hover:bg-white/35 group-hover:shadow-sm">
                {region}
              </span>
            </div>
          </div>
        </div>
      ) : (
        <div
          className={`bg-gradient-to-br ${gradient} px-4 py-4 text-white transition duration-300 group-hover:brightness-110`}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              {scheduledDate && (
                <p className="text-xs font-medium text-white/80 transition group-hover:text-white">
                  {formatMonthDay(scheduledDate)}
                </p>
              )}
              {titleNode}
            </div>
            <span className="shrink-0 rounded-full bg-white/20 px-2.5 py-0.5 text-xs font-semibold backdrop-blur-sm transition duration-200 group-hover:scale-105 group-hover:bg-white/35">
              {region}
            </span>
          </div>
        </div>
      )}

      <div className="flex flex-1 flex-col gap-3 p-4 transition-colors duration-200 group-hover:bg-stone-50/50 dark:group-hover:bg-stone-800/30">
        <div className="space-y-2 text-sm text-stone-600 dark:text-stone-300">
          <div className="flex items-start gap-2 transition-transform duration-200 group-hover:translate-x-0.5">
            <span className="mt-0.5 shrink-0 opacity-60">📅</span>
            <span>{eventPeriod}</span>
          </div>
          <div className="flex items-start gap-2 transition-transform duration-200 group-hover:translate-x-0.5">
            <span className="mt-0.5 shrink-0 opacity-60">📍</span>
            <span className="line-clamp-2">{location}</span>
          </div>
          {tel && (
            <div className="flex items-start gap-2 transition-transform duration-200 group-hover:translate-x-0.5">
              <span className="mt-0.5 shrink-0 opacity-60">📞</span>
              <span>{tel}</span>
            </div>
          )}
          {feature && (
            <div className="flex items-start gap-2 transition-transform duration-200 group-hover:translate-x-0.5">
              <span className="mt-0.5 shrink-0 opacity-60">✦</span>
              <span className="line-clamp-3 text-stone-500 dark:text-stone-400">
                {feature}
              </span>
            </div>
          )}
        </div>

        <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-stone-100 pt-3 dark:border-stone-800">
          {detailHref && (
            <Link
              href={detailHref}
              className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800 transition-all duration-200 hover:-translate-y-0.5 hover:bg-amber-100 hover:shadow-md active:scale-95 dark:bg-amber-900/30 dark:text-amber-300 dark:hover:bg-amber-900/50"
            >
              상세 보기 →
            </Link>
          )}
          {searchVolume != null && (
            <span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-xs text-stone-600 transition group-hover:bg-stone-200/80 dark:bg-stone-800 dark:text-stone-300">
              검색 {searchVolume.toLocaleString()}
            </span>
          )}
          {isUploaded !== undefined && (
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                isUploaded
                  ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300"
                  : "bg-stone-100 text-stone-500 dark:bg-stone-800 dark:text-stone-400"
              }`}
            >
              {isUploaded ? "업로드 완료" : "미업로드"}
            </span>
          )}
        </div>

        {(onPrimary || onSecondary) && (
          <div className="flex gap-2 pt-1">
            {onPrimary && (
              <button
                onClick={onPrimary}
                disabled={loading}
                className="btn-primary flex-1 !py-2"
              >
                {loading ? "처리 중..." : primaryLabel}
              </button>
            )}
            {onSecondary && (
              <button
                onClick={onSecondary}
                disabled={loading}
                className="btn-secondary !py-2"
              >
                {secondaryLabel}
              </button>
            )}
          </div>
        )}
      </div>
    </article>
  );
}
