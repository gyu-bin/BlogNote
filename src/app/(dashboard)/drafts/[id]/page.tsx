"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import type { Draft, Event, LocalDraft } from "@/types/database";
import {
  deleteLocalDraft,
  getLocalDraft,
  updateLocalDraft,
} from "@/lib/localDrafts";
import { LoadingSpinner } from "@/components/LoadingSpinner";
import KyunalogDraftPreview from "@/components/KyunalogDraftPreview";
import {
  getNaverWriteUrl,
  pingNaverExtension,
  saveDraftToNaver,
  type NaverBlock,
} from "@/lib/naverPublish";
import { parseContentToBlocks } from "@/lib/naverBlogBlocks";
import type { DraftMedia } from "@/lib/festivalMedia";

type DraftView = {
  id: string;
  title: string;
  content: string;
  missing_info: string[];
  status: "draft" | "reviewed" | "uploaded";
  eventName: string;
  isLocal: boolean;
  media?: DraftMedia;
};

export default function DraftDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [draft, setDraft] = useState<DraftView | null>(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [extensionReady, setExtensionReady] = useState<boolean | null>(null);
  const [naverSaving, setNaverSaving] = useState(false);
  const [naverMessage, setNaverMessage] = useState("");
  const [mediaRefreshing, setMediaRefreshing] = useState(false);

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
        media: {
          hero: local.poster_image_url ?? undefined,
          ...(local.section_images ?? {}),
          mapAddress: local.map_address ?? undefined,
          mapQuery: local.map_query ?? undefined,
          naverMapUrl: local.naver_map_url ?? undefined,
        },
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
          media: {
            hero: data.poster_image_url ?? undefined,
            ...(data.section_images ?? {}),
          },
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

  useEffect(() => {
    pingNaverExtension().then(setExtensionReady);
  }, []);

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

  async function handleRefreshMedia() {
    if (!draft) return;
    const local = getLocalDraft(id);
    setMediaRefreshing(true);

    try {
      const res = await fetch("/api/drafts/refresh-media", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          event: {
            name: draft.eventName,
            event_period: "",
            location: local?.event_location ?? "",
            region: local?.event_region ?? "",
            feature: "",
            official_url: local?.event_official_url ?? null,
            image_url: local?.event_image_url ?? draft.media?.hero ?? null,
            content_id: local?.event_content_id ?? null,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "사진 수집 실패");

      const m = data.media as DraftMedia;
      const sectionImages = {
        ...(m.parking ? { parking: m.parking } : {}),
        ...(m.program ? { program: m.program } : {}),
        ...(m.visit ? { visit: m.visit } : {}),
        ...(m.course ? { course: m.course } : {}),
        ...(m.stay1 ? { stay1: m.stay1 } : {}),
        ...(m.stay2 ? { stay2: m.stay2 } : {}),
      };
      const patch = {
        poster_image_url: m.hero ?? null,
        section_images: sectionImages,
        map_address: m.mapAddress ?? null,
        map_query: m.mapQuery ?? null,
        naver_map_url: m.naverMapUrl ?? null,
      };

      if (draft.isLocal) updateLocalDraft(id, patch);

      setDraft((d) =>
        d
          ? {
              ...d,
              media: {
                hero: m.hero,
                ...sectionImages,
                mapAddress: m.mapAddress,
                mapQuery: m.mapQuery,
                naverMapUrl: m.naverMapUrl,
              },
            }
          : d
      );
      const imgCount = (m.hero ? 1 : 0) + Object.keys(sectionImages).length;
      setNaverMessage(
        imgCount > 0 ? `사진 ${imgCount}장을 다시 불러왔어요.` : "연관 사진을 찾지 못했어요."
      );
    } catch (err) {
      setNaverMessage(err instanceof Error ? err.message : "사진 수집 실패");
    } finally {
      setMediaRefreshing(false);
    }
  }

  async function handleNaverSave() {
    if (!draft) return;
    setNaverSaving(true);
    setNaverMessage("Chrome 확장 연결 확인 중...");

    const ready = await pingNaverExtension();
    setExtensionReady(ready);
    if (!ready) {
      setNaverMessage(
        "Chrome 확장이 연결되지 않았습니다. chrome://extensions 에서 확장 ↻ (1.9.8) 후 이 페이지 F5 하세요."
      );
      setNaverSaving(false);
      return;
    }

    setNaverMessage("네이버 글쓰기 탭 여는 중...");

    const blocks: NaverBlock[] = parseContentToBlocks(
      draft.content,
      draft.media
    );

    const result = await saveDraftToNaver({
      title: draft.title,
      content: draft.content,
      blocks,
      media: draft.media,
    });

    if (result.ok) {
      setNaverMessage(
        result.saved
          ? "네이버에 제목·본문을 넣고 저장을 시도했습니다. 상단 「저장」 숫자를 확인하세요."
          : "완료"
      );
      if (draft.status === "draft") {
        await handleStatusChange("reviewed");
      }
    } else {
      setNaverMessage(result.error || "임시저장에 실패했습니다.");
    }

    setNaverSaving(false);
  }

  const naverWriteUrl = getNaverWriteUrl();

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
          <button
            onClick={handleRefreshMedia}
            disabled={mediaRefreshing}
            className="btn-secondary !py-2"
          >
            {mediaRefreshing ? "대표 사진 수집 중..." : "대표 사진 다시 수집"}
          </button>
          <button
            onClick={handleNaverSave}
            disabled={naverSaving || extensionReady === false}
            className="btn-primary !py-2"
            title={
              extensionReady === false
                ? "Chrome 확장을 설치하세요 (extension/README.md)"
                : undefined
            }
          >
            {naverSaving ? "임시저장 중..." : "네이버 임시저장"}
          </button>
          {naverWriteUrl && (
            <a
              href={naverWriteUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-secondary !py-2"
            >
              글쓰기 열기
            </a>
          )}
          <button onClick={downloadMarkdown} className="btn-secondary !py-2">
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

      {extensionReady === false && (
        <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-800/50 dark:bg-amber-950/30 dark:text-amber-200">
          <strong>Chrome 확장</strong> 연결이 안 됩니다.
          <ol className="mt-2 list-decimal space-y-1 pl-5">
            <li>
              <code className="rounded bg-white/60 px-1 dark:bg-black/20">
                chrome://extensions
              </code>{" "}
              → AutoBlog 확장 <strong>↻ 1.9.8</strong>
            </li>
            <li>반드시 <strong>Google Chrome</strong>에서 <strong>http://localhost:3000</strong> 열기 (Cursor 내장 브라우저 X)</li>
            <li>확장 ↻ 후 이 페이지 <strong>F5 새로고침</strong></li>
          </ol>
        </div>
      )}

      {naverMessage && (
        <div
          className={`mb-4 rounded-xl border px-4 py-3 text-sm ${
            naverMessage.includes("실패") || naverMessage.includes("없습니다")
              ? "border-red-200 bg-red-50 text-red-800 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300"
              : "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300"
          }`}
        >
          {naverMessage}
        </div>
      )}

      {draft.missing_info.length > 0 && (
        <div className="mb-4 rounded-xl border border-orange-200 bg-orange-50 px-4 py-3 text-sm text-orange-800 dark:border-orange-800/50 dark:bg-orange-950/30 dark:text-orange-300">
          정보 누락 항목: {draft.missing_info.join(", ")}
        </div>
      )}

      <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm dark:border-stone-700 dark:bg-stone-900">
        <div className="border-b border-stone-100 bg-gradient-to-r from-amber-50 to-orange-50 px-6 py-4 dark:border-stone-800 dark:from-amber-950/30 dark:to-stone-900">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-lg shadow-sm dark:bg-stone-800">
              ✈️
            </div>
            <div>
              <p className="text-xs font-medium text-amber-800 dark:text-amber-300">
                공간여행자 큐나 · 큐나로그 미리보기
              </p>
              <p className="text-sm text-stone-600 dark:text-stone-400">
                네이버 블로그 발행 형태와 동일하게 표시됩니다
              </p>
            </div>
          </div>
        </div>
        <div className="p-4 sm:p-6">
          <KyunalogDraftPreview content={draft.content} media={draft.media} />
        </div>
      </div>
    </div>
  );
}
