"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { Draft, Event, LocalDraft } from "@/types/database";
import {
  deleteLocalDraft,
  getLocalDraft,
  updateLocalDraft,
} from "@/lib/localDrafts";
import { LoadingSpinner } from "@/components/LoadingSpinner";

type DraftView = {
  id: string;
  title: string;
  content: string;
  missing_info: string[];
  status: "draft" | "reviewed" | "uploaded";
  eventName: string;
  isLocal: boolean;
};

export default function DraftDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [draft, setDraft] = useState<DraftView | null>(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState("");
  const [deleting, setDeleting] = useState(false);

  const fetchDraft = useCallback(async () => {
    const local = getLocalDraft(id);
    if (local) {
      setDraft({
        id: local.id,
        title: local.title,
        content: local.content,
        missing_info: local.missing_info,
        status: local.status,
        eventName: local.event_name,
        isLocal: true,
      });
      setLoading(false);
      return;
    }

    try {
      const res = await fetch(`/api/drafts/${id}`);
      const data = (await res.json()) as Draft & { events: Event | null };
      if (res.ok) {
        setDraft({
          id: data.id,
          title: data.title,
          content: data.content,
          missing_info: (data.missing_info as string[]) ?? [],
          status: data.status,
          eventName: data.events?.name ?? "-",
          isLocal: false,
        });
      }
    } catch {
      // ignore
    }
    setLoading(false);
  }, [id]);

  useEffect(() => {
    fetchDraft();
  }, [fetchDraft]);

  async function copyToClipboard(text: string, label: string) {
    await navigator.clipboard.writeText(text);
    setCopied(label);
    setTimeout(() => setCopied(""), 2000);
  }

  function downloadMarkdown() {
    if (!draft) return;
    const blob = new Blob([`# ${draft.title}\n\n${draft.content}`], {
      type: "text/markdown",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${draft.title.replace(/[^a-zA-Z0-9가-힣]/g, "_")}.md`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleStatusChange(status: string) {
    if (!draft) return;
    if (draft.isLocal) {
      const updated = updateLocalDraft(id, {
        status: status as LocalDraft["status"],
      });
      if (updated) {
        setDraft((d) => (d ? { ...d, status: updated.status } : d));
      }
      return;
    }
    await fetch(`/api/drafts/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    fetchDraft();
  }

  async function handleDelete() {
    if (!draft || !confirm("이 초안을 삭제할까요?")) return;
    setDeleting(true);

    deleteLocalDraft(id);
    try {
      await fetch(`/api/drafts/${id}`, { method: "DELETE" });
    } catch {
      // local only
    }

    router.push("/drafts");
  }

  if (loading) return <LoadingSpinner />;
  if (!draft) return <p>초안을 찾을 수 없습니다.</p>;

  return (
    <div>
      <div className="mb-4">
        <Link href="/drafts" className="link-back">
          ← 초안 목록
        </Link>
      </div>

      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-stone-900 dark:text-stone-100">
            {draft.title}
          </h1>
          <p className="mt-1 text-sm text-stone-500 dark:text-stone-400">
            행사: {draft.eventName}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={draft.status}
            onChange={(e) => handleStatusChange(e.target.value)}
            className="input-field !py-2"
          >
            <option value="draft">초안</option>
            <option value="reviewed">검토완료</option>
            <option value="uploaded">업로드됨</option>
          </select>
          <button
            onClick={() => copyToClipboard(draft.title, "title")}
            className="btn-secondary !py-2"
          >
            {copied === "title" ? "복사됨!" : "제목 복사"}
          </button>
          <button
            onClick={() => copyToClipboard(draft.content, "content")}
            className="btn-secondary !py-2"
          >
            {copied === "content" ? "복사됨!" : "본문 복사"}
          </button>
          <button onClick={downloadMarkdown} className="btn-primary !py-2">
            다운로드 (.md)
          </button>
          <button
            onClick={handleDelete}
            disabled={deleting}
            className="rounded-xl border border-red-200 px-3 py-2 text-sm text-red-600 transition-all duration-200 hover:-translate-y-0.5 hover:bg-red-50 hover:shadow-md active:scale-95 disabled:opacity-50 dark:border-red-900/50 dark:text-red-400 dark:hover:bg-red-950/30"
          >
            {deleting ? "삭제 중..." : "삭제"}
          </button>
        </div>
      </div>

      {draft.missing_info.length > 0 && (
        <div className="mb-4 rounded-xl border border-orange-200 bg-orange-50 px-4 py-3 text-sm text-orange-800 dark:border-orange-800/50 dark:bg-orange-950/30 dark:text-orange-300">
          정보 누락 항목: {draft.missing_info.join(", ")}
        </div>
      )}

      <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm transition-shadow duration-300 hover:shadow-md dark:border-stone-700 dark:bg-stone-900 dark:hover:shadow-black/20">
        <h2 className="mb-4 text-lg font-semibold text-stone-800 dark:text-stone-200">
          본문 미리보기
        </h2>
        <div className="prose-kyunalog max-w-none text-sm text-stone-800 dark:text-stone-200">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>
            {draft.content}
          </ReactMarkdown>
        </div>
      </div>
    </div>
  );
}
