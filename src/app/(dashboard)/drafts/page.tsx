"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import type { Draft, LocalDraft } from "@/types/database";
import { deleteLocalDraft, getLocalDrafts } from "@/lib/localDrafts";
import { LoadingSpinner } from "@/components/LoadingSpinner";

type DraftWithEvent = Draft & { events: { name: string } | null };

type ListItem = {
  id: string;
  title: string;
  eventName: string;
  status: string;
  created_at: string;
  isLocal: boolean;
  thumbnail?: string | null;
};

const STATUS_LABELS: Record<string, string> = {
  draft: "초안",
  reviewed: "검토완료",
  uploaded: "업로드됨",
};

function toListItem(d: LocalDraft): ListItem {
  return {
    id: d.id,
    title: d.title,
    eventName: d.event_name,
    status: d.status,
    created_at: d.created_at,
    isLocal: true,
    thumbnail: d.poster_image_url,
  };
}

function remoteToListItem(d: DraftWithEvent): ListItem {
  return {
    id: d.id,
    title: d.title,
    eventName: d.events?.name ?? "-",
    status: d.status,
    created_at: d.created_at,
    isLocal: false,
    thumbnail: d.poster_image_url,
  };
}

function mergeDrafts(local: ListItem[], remote: ListItem[]): ListItem[] {
  const byId = new Map<string, ListItem>();
  for (const d of remote) byId.set(d.id, d);
  for (const d of local) {
    byId.set(d.id, { ...d, isLocal: true });
  }
  return Array.from(byId.values()).sort(
    (a, b) =>
      new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );
}

export default function DraftsPage() {
  const [drafts, setDrafts] = useState<ListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [selectMode, setSelectMode] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkDeleting, setBulkDeleting] = useState(false);

  const fetchDrafts = useCallback(async () => {
    const local = getLocalDrafts().map(toListItem);
    let remote: ListItem[] = [];
    try {
      const res = await fetch("/api/drafts");
      const data = await res.json();
      if (Array.isArray(data)) {
        remote = data.map((d: DraftWithEvent) => remoteToListItem(d));
      }
    } catch {
      // ignore
    }
    setDrafts(mergeDrafts(local, remote));
    setLoading(false);
  }, []);

  useEffect(() => {
    fetchDrafts();
  }, [fetchDrafts]);

  async function handleDelete(draft: ListItem) {
    if (!confirm(`"${draft.title}" 초안을 삭제할까요?`)) return;
    setDeletingId(draft.id);
    deleteLocalDraft(draft.id);
    try {
      await fetch(`/api/drafts/${draft.id}`, { method: "DELETE" });
    } catch {
      // ignore
    }
    setDrafts((prev) => prev.filter((d) => d.id !== draft.id));
    setDeletingId(null);
  }

  function toggleSelectMode() {
    setSelectMode((on) => {
      if (on) setSelected(new Set());
      return !on;
    });
  }

  function toggleSelected(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function selectAllFiltered(items: ListItem[]) {
    setSelected((prev) => {
      const allSelected = items.every((d) => prev.has(d.id));
      if (allSelected) return new Set();
      return new Set(items.map((d) => d.id));
    });
  }

  async function handleBulkDelete() {
    if (selected.size === 0) return;
    if (!confirm(`선택한 초안 ${selected.size}개를 삭제할까요?`)) return;
    setBulkDeleting(true);

    const ids = Array.from(selected);
    for (const id of ids) {
      deleteLocalDraft(id);
    }
    await Promise.allSettled(
      ids.map((id) => fetch(`/api/drafts/${id}`, { method: "DELETE" }))
    );

    setDrafts((prev) => prev.filter((d) => !selected.has(d.id)));
    setSelected(new Set());
    setSelectMode(false);
    setBulkDeleting(false);
  }

  const filtered = drafts.filter((draft) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      draft.title.toLowerCase().includes(q) ||
      draft.eventName.toLowerCase().includes(q)
    );
  });

  if (loading) return <LoadingSpinner />;

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-stone-900 dark:text-stone-100">
          초안 목록
        </h1>
        {drafts.length > 0 && (
          <div className="flex items-center gap-2">
            {selectMode && (
              <>
                <button
                  type="button"
                  onClick={() => selectAllFiltered(filtered)}
                  className="rounded-lg border border-stone-300 px-3 py-1.5 text-sm text-stone-600 transition-colors hover:bg-stone-100 dark:border-stone-600 dark:text-stone-300 dark:hover:bg-stone-800"
                >
                  {filtered.length > 0 && filtered.every((d) => selected.has(d.id))
                    ? "전체 해제"
                    : "전체 선택"}
                </button>
                <button
                  type="button"
                  onClick={handleBulkDelete}
                  disabled={selected.size === 0 || bulkDeleting}
                  className="rounded-lg bg-red-600 px-3 py-1.5 text-sm font-medium text-white transition-colors hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {bulkDeleting ? "삭제 중..." : `${selected.size}개 삭제`}
                </button>
              </>
            )}
            <button
              type="button"
              onClick={toggleSelectMode}
              className={`rounded-lg px-3 py-1.5 text-sm transition-colors ${
                selectMode
                  ? "bg-stone-200 text-stone-700 hover:bg-stone-300 dark:bg-stone-700 dark:text-stone-200"
                  : "border border-stone-300 text-stone-600 hover:bg-stone-100 dark:border-stone-600 dark:text-stone-300 dark:hover:bg-stone-800"
              }`}
            >
              {selectMode ? "취소" : "선택"}
            </button>
          </div>
        )}
      </div>

      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="제목·행사명 검색"
        className="input-field mb-6 w-full max-w-md"
      />

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-stone-300 py-16 text-center text-stone-500 dark:border-stone-700 dark:text-stone-400">
          {drafts.length === 0
            ? "생성된 초안이 없습니다. 행사 일정표에서 초안 작성을 시작하세요."
            : "검색 결과가 없습니다."}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((draft) => (
            <article
              key={draft.id}
              className={`card-interactive group relative overflow-hidden rounded-2xl border bg-white shadow-sm dark:bg-stone-900 ${
                selectMode && selected.has(draft.id)
                  ? "border-red-400 ring-2 ring-red-300/60 dark:border-red-500 dark:ring-red-500/40"
                  : "border-stone-200 hover:border-amber-300/50 dark:border-stone-700 dark:hover:border-amber-600/40"
              }`}
            >
              <Link
                href={`/drafts/${draft.id}`}
                className="block"
                onClick={(e) => {
                  if (selectMode) {
                    e.preventDefault();
                    toggleSelected(draft.id);
                  }
                }}
              >
                {draft.thumbnail ? (
                  <div className="relative aspect-[4/3] w-full overflow-hidden bg-stone-100 dark:bg-stone-800">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={draft.thumbnail}
                      alt=""
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/40 to-transparent" />
                  </div>
                ) : (
                  <div className="flex aspect-[4/3] items-center justify-center bg-gradient-to-br from-amber-50 to-orange-100 dark:from-amber-950/30 dark:to-stone-900">
                    <span className="text-4xl">✈️</span>
                  </div>
                )}
                <div className="p-5">
                <span
                  className={`mb-2 inline-block rounded-full px-2.5 py-0.5 text-xs font-medium transition-transform duration-200 group-hover:scale-105 ${
                    draft.status === "uploaded"
                      ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300"
                      : draft.status === "reviewed"
                        ? "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300"
                        : "bg-stone-100 text-stone-600 dark:bg-stone-800 dark:text-stone-300"
                  }`}
                >
                  {STATUS_LABELS[draft.status] ?? draft.status}
                </span>
                <h2 className="mb-1 font-bold text-stone-900 transition-colors duration-200 group-hover:text-amber-800 dark:text-stone-100 dark:group-hover:text-amber-400">
                  {draft.title}
                </h2>
                <p className="text-sm text-stone-500 transition-colors group-hover:text-stone-600 dark:text-stone-400 dark:group-hover:text-stone-300">
                  {draft.eventName}
                </p>
                <p className="mt-3 flex items-center gap-1 text-xs text-stone-400 transition-all duration-200 group-hover:text-amber-600 dark:group-hover:text-amber-500">
                  <span className="opacity-0 transition-all duration-200 group-hover:opacity-100">→</span>
                  <span>{new Date(draft.created_at).toLocaleString("ko-KR")}</span>
                </p>
                </div>
              </Link>
              {selectMode ? (
                <button
                  type="button"
                  onClick={() => toggleSelected(draft.id)}
                  aria-label={selected.has(draft.id) ? "선택 해제" : "선택"}
                  className={`absolute left-3 top-3 flex h-6 w-6 items-center justify-center rounded-full border-2 text-xs font-bold transition-colors ${
                    selected.has(draft.id)
                      ? "border-red-500 bg-red-500 text-white"
                      : "border-white bg-black/30 text-transparent backdrop-blur-sm"
                  }`}
                >
                  ✓
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => handleDelete(draft)}
                  disabled={deletingId === draft.id}
                  className="absolute right-3 top-3 rounded-lg px-2 py-1 text-xs text-stone-400 opacity-0 transition-all duration-200 hover:bg-red-50 hover:text-red-600 group-hover:opacity-100 active:scale-95 disabled:opacity-50 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                >
                  {deletingId === draft.id ? "..." : "삭제"}
                </button>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
