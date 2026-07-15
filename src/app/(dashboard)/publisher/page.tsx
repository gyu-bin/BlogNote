"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { LoadingSpinner } from "@/components/LoadingSpinner";
import type { VisitSummary, PublisherTopic } from "@/lib/publisher/types";
import { TOPIC_LABELS } from "@/lib/publisher/types";

const TOPIC_EMOJI: Record<PublisherTopic, string> = {
  food: "🍜",
  travel: "🧳",
  festival: "🎆",
};

export default function PublisherPage() {
  const [visits, setVisits] = useState<VisitSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState<string | null>(null);

  const fetchVisits = useCallback(async () => {
    try {
      const res = await fetch("/api/publisher/visits");
      const data = await res.json();
      if (Array.isArray(data)) setVisits(data);
    } catch {
      // ignore
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    fetchVisits();
  }, [fetchVisits]);

  async function handleDelete(visit: VisitSummary) {
    if (!confirm(`"${visit.name}" 글과 사진을 모두 삭제할까요?`)) return;
    setDeleting(visit.name);
    await fetch(`/api/publisher/visits/${encodeURIComponent(visit.name)}`, {
      method: "DELETE",
    });
    setVisits((prev) => prev.filter((v) => v.name !== visit.name));
    setDeleting(null);
  }

  if (loading) return <LoadingSpinner />;

  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-stone-900 dark:text-stone-100">
          네이버 발행 스튜디오
        </h1>
        <Link href="/publisher/new" className="btn-primary">
          + 새 글 만들기
        </Link>
      </div>
      <p className="mb-6 text-sm text-stone-500 dark:text-stone-400">
        사진을 올리면 AI가 맛집·여행·축제 글을 쓰고, 네이버 블로그에 <b>비공개</b>로 올려줘요.
      </p>

      {visits.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-stone-300 py-20 text-center dark:border-stone-700">
          <div className="mb-3 text-5xl">📸</div>
          <p className="mb-4 text-stone-500 dark:text-stone-400">
            아직 만든 글이 없어요. 사진부터 올려볼까요?
          </p>
          <Link href="/publisher/new" className="btn-primary inline-block">
            첫 글 만들기
          </Link>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {visits.map((visit) => (
            <article
              key={visit.name}
              className="card-interactive group relative overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm hover:border-amber-300/50 dark:border-stone-700 dark:bg-stone-900 dark:hover:border-amber-600/40"
            >
              <Link href={`/publisher/${encodeURIComponent(visit.name)}`} className="block">
                {visit.thumbnail ? (
                  <div className="relative aspect-[4/3] w-full overflow-hidden bg-stone-100 dark:bg-stone-800">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={visit.thumbnail}
                      alt=""
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/40 to-transparent" />
                    <span className="absolute bottom-2 right-3 rounded-full bg-black/50 px-2 py-0.5 text-xs text-white backdrop-blur-sm">
                      사진 {visit.photoCount}장
                    </span>
                  </div>
                ) : (
                  <div className="flex aspect-[4/3] items-center justify-center bg-gradient-to-br from-amber-50 to-orange-100 dark:from-amber-950/30 dark:to-stone-900">
                    <span className="text-4xl">
                      {visit.topic ? TOPIC_EMOJI[visit.topic] : "📝"}
                    </span>
                  </div>
                )}
                <div className="p-5">
                  <div className="mb-2 flex items-center gap-2">
                    {visit.topic && (
                      <span className="inline-block rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-700 dark:bg-amber-900/40 dark:text-amber-300">
                        {TOPIC_EMOJI[visit.topic]} {TOPIC_LABELS[visit.topic]}
                      </span>
                    )}
                    <span
                      className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        visit.textBlocks > 0
                          ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300"
                          : "bg-stone-100 text-stone-600 dark:bg-stone-800 dark:text-stone-300"
                      }`}
                    >
                      {visit.textBlocks > 0 ? "초안 작성됨" : "초안 없음"}
                    </span>
                  </div>
                  <h2 className="mb-1 font-bold text-stone-900 transition-colors group-hover:text-amber-800 dark:text-stone-100 dark:group-hover:text-amber-400">
                    {visit.title || visit.name}
                  </h2>
                  {visit.updatedAt && (
                    <p className="mt-2 text-xs text-stone-400">
                      {new Date(visit.updatedAt).toLocaleString("ko-KR")}
                    </p>
                  )}
                </div>
              </Link>
              <button
                type="button"
                onClick={() => handleDelete(visit)}
                disabled={deleting === visit.name}
                className="absolute right-3 top-3 rounded-lg bg-black/30 px-2 py-1 text-xs text-white opacity-0 backdrop-blur-sm transition-all hover:bg-red-600 group-hover:opacity-100 disabled:opacity-50"
              >
                {deleting === visit.name ? "..." : "삭제"}
              </button>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
