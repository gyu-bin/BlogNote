"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { LoadingSpinner } from "@/components/LoadingSpinner";
import type { PublisherBlock, PublisherDraft } from "@/lib/publisher/types";
import { TOPIC_LABELS } from "@/lib/publisher/types";

type LintResult = { ok: boolean; blockers: string[]; warnings: string[] };
type ChromeState = { running: boolean; loggedIn: boolean };

function imageSrc(visitName: string, blockPath: string): string {
  // draft 기준 상대경로 "../../input/<name>/..." → input 폴더 기준 상대경로
  const marker = `input/${visitName}/`;
  const idx = blockPath.indexOf(marker);
  const file = idx >= 0 ? blockPath.slice(idx + marker.length) : blockPath;
  return `/api/publisher/visits/${encodeURIComponent(visitName)}/image?file=${encodeURIComponent(file)}`;
}

export default function VisitEditorPage() {
  const params = useParams<{ name: string }>();
  const visitName = decodeURIComponent(params.name);

  const [draft, setDraft] = useState<PublisherDraft | null>(null);
  const [note, setNote] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const [generating, setGenerating] = useState(false);
  const [lint, setLint] = useState<LintResult | null>(null);
  const [linting, setLinting] = useState(false);
  const [chrome, setChrome] = useState<ChromeState>({ running: false, loggedIn: false });
  const [openingChrome, setOpeningChrome] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [publishResult, setPublishResult] = useState<{ ok: boolean; message: string; url?: string } | null>(null);
  const [preview, setPreview] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/publisher/visits/${encodeURIComponent(visitName)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "불러오기 실패");
      setDraft(data.draft);
      setNote(data.note ?? "");
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : String(err));
    }
    setLoading(false);
  }, [visitName]);

  useEffect(() => {
    load();
  }, [load]);

  const refreshChrome = useCallback(async () => {
    try {
      const res = await fetch("/api/publisher/chrome");
      setChrome(await res.json());
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    refreshChrome();
    const t = setInterval(refreshChrome, 5000);
    return () => clearInterval(t);
  }, [refreshChrome]);

  function update(partial: Partial<PublisherDraft>) {
    setDraft((prev) => (prev ? { ...prev, ...partial } : prev));
  }

  function updateBlock(index: number, block: PublisherBlock) {
    setDraft((prev) => {
      if (!prev) return prev;
      const blocks = [...prev.blocks];
      blocks[index] = block;
      return { ...prev, blocks };
    });
  }

  function moveBlock(index: number, dir: -1 | 1) {
    setDraft((prev) => {
      if (!prev) return prev;
      const target = index + dir;
      if (target < 0 || target >= prev.blocks.length) return prev;
      const blocks = [...prev.blocks];
      [blocks[index], blocks[target]] = [blocks[target], blocks[index]];
      return { ...prev, blocks };
    });
  }

  function removeBlock(index: number) {
    setDraft((prev) => {
      if (!prev) return prev;
      return { ...prev, blocks: prev.blocks.filter((_, i) => i !== index) };
    });
  }

  function addBlock(block: PublisherBlock) {
    setDraft((prev) => (prev ? { ...prev, blocks: [...prev.blocks, block] } : prev));
  }

  async function save(silent = false): Promise<boolean> {
    if (!draft) return false;
    if (!silent) setSaving(true);
    try {
      const res = await fetch(`/api/publisher/visits/${encodeURIComponent(visitName)}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(draft),
      });
      if (res.ok) setSavedAt(new Date());
      return res.ok;
    } finally {
      if (!silent) setSaving(false);
    }
  }

  async function handleGenerate() {
    setGenerating(true);
    setPublishResult(null);
    try {
      await save(true);
      const res = await fetch(
        `/api/publisher/visits/${encodeURIComponent(visitName)}/generate`,
        { method: "POST" }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "AI 생성 실패");
      setDraft(data.draft);
      setLint(null);
    } catch (err) {
      alert(err instanceof Error ? err.message : String(err));
    }
    setGenerating(false);
  }

  async function handleLint() {
    setLinting(true);
    await save(true);
    try {
      const res = await fetch(
        `/api/publisher/visits/${encodeURIComponent(visitName)}/lint`,
        { method: "POST" }
      );
      setLint(await res.json());
    } catch {
      // ignore
    }
    setLinting(false);
  }

  async function handleOpenChrome() {
    setOpeningChrome(true);
    await fetch("/api/publisher/chrome", { method: "POST" });
    setTimeout(refreshChrome, 3000);
    setTimeout(() => setOpeningChrome(false), 3000);
  }

  async function handlePublish() {
    if (!confirm("네이버 블로그에 비공개로 발행할까요?\n(발행 중 Chrome 창을 조작하지 마세요)")) return;
    setPublishing(true);
    setPublishResult(null);
    await save(true);
    try {
      const res = await fetch(
        `/api/publisher/visits/${encodeURIComponent(visitName)}/publish`,
        { method: "POST" }
      );
      const data = await res.json();
      if (!res.ok) {
        const detail = data.blockers?.length ? `\n- ${data.blockers.join("\n- ")}` : "";
        setPublishResult({ ok: false, message: (data.error ?? "발행 실패") + detail });
      } else {
        setPublishResult({ ok: true, message: "비공개 발행 완료!", url: data.postUrl ?? undefined });
      }
    } catch (err) {
      setPublishResult({ ok: false, message: String(err) });
    }
    setPublishing(false);
  }

  if (loading) return <LoadingSpinner />;
  if (loadError || !draft) {
    return (
      <div className="mx-auto max-w-2xl py-16 text-center">
        <p className="mb-4 text-stone-500">{loadError ?? "초안을 찾을 수 없어요."}</p>
        <Link href="/publisher" className="btn-secondary inline-block">← 발행 스튜디오</Link>
      </div>
    );
  }

  const hasText = draft.blocks.some((b) => b.type === "text" && b.text.trim());

  return (
    <div className="mx-auto max-w-3xl pb-32">
      <div className="mb-4 flex items-center justify-between">
        <Link href="/publisher" className="link-back">← 발행 스튜디오</Link>
        <div className="flex items-center gap-2">
          {draft.topic && (
            <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-700 dark:bg-amber-900/40 dark:text-amber-300">
              {TOPIC_LABELS[draft.topic]}
            </span>
          )}
          <button
            type="button"
            onClick={() => setPreview((p) => !p)}
            className="btn-secondary px-3 py-1.5 text-xs"
          >
            {preview ? "✏️ 편집" : "👁 미리보기"}
          </button>
        </div>
      </div>

      {/* AI 생성 안내 (초안 없을 때) */}
      {!hasText && (
        <div className="mb-6 rounded-2xl border border-amber-200 bg-amber-50 p-5 dark:border-amber-900/50 dark:bg-amber-950/20">
          <p className="mb-3 text-sm text-amber-900 dark:text-amber-200">
            ✨ 아직 본문이 없어요. 사진과 메모를 보고 AI가 초안을 써드릴게요.
          </p>
          <button type="button" onClick={handleGenerate} disabled={generating} className="btn-primary">
            {generating ? "사진 보고 글 쓰는 중... (30초 정도)" : "AI로 초안 쓰기"}
          </button>
        </div>
      )}

      {preview ? (
        /* ───── 미리보기 ───── */
        <div className="rounded-2xl bg-white px-6 py-8 shadow-sm dark:bg-stone-900">
          <h1 className="mb-6 text-center text-2xl font-bold leading-snug text-stone-900 dark:text-stone-50">
            {draft.title || "(제목 없음)"}
          </h1>
          {draft.blocks.map((block, i) => {
            if (block.type === "text") {
              return (
                <div key={i} className="my-5 whitespace-pre-wrap text-center text-[15px] leading-[1.9] text-stone-700 dark:text-stone-300">
                  {block.text}
                </div>
              );
            }
            if (block.type === "image") {
              return (
                <figure key={i} className="my-6 overflow-hidden rounded-xl">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={imageSrc(visitName, block.path)} alt="" className="w-full" />
                  {block.caption && (
                    <figcaption className="bg-stone-100 px-3 py-2 text-center text-xs text-stone-500 dark:bg-stone-800 dark:text-stone-400">
                      {block.caption}
                    </figcaption>
                  )}
                </figure>
              );
            }
            return (
              <div key={i} className="my-5 rounded-xl border border-stone-200 p-4 text-center dark:border-stone-700">
                <div className="font-medium text-stone-800 dark:text-stone-200">📍 {block.name || block.query}</div>
                {block.address && <div className="mt-1 text-sm text-stone-500">{block.address}</div>}
              </div>
            );
          })}
          {draft.tags.length > 0 && (
            <p className="mt-8 text-sm text-emerald-700 dark:text-emerald-400">
              {draft.tags.map((t) => `#${t}`).join(" ")}
            </p>
          )}
        </div>
      ) : (
        /* ───── 편집 ───── */
        <>
          <input
            value={draft.title}
            onChange={(e) => update({ title: e.target.value })}
            placeholder="제목을 입력하세요"
            className="mb-4 w-full border-0 bg-transparent text-2xl font-bold text-stone-900 placeholder:text-stone-300 focus:outline-none dark:text-stone-100 dark:placeholder:text-stone-600"
          />

          <div className="mb-6 grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-stone-500">블로그 ID</span>
              <input
                value={draft.blog_id}
                onChange={(e) => update({ blog_id: e.target.value })}
                placeholder="blog.naver.com/여기"
                className="input-field w-full"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-stone-500">태그 (쉼표 구분)</span>
              <input
                value={draft.tags.join(", ")}
                onChange={(e) =>
                  update({ tags: e.target.value.split(",").map((t) => t.trim()).filter(Boolean) })
                }
                placeholder="맛집, 내돈내산"
                className="input-field w-full"
              />
            </label>
          </div>

          {note && (
            <details className="mb-6 rounded-xl border border-stone-200 bg-stone-50 px-4 py-3 text-sm dark:border-stone-700 dark:bg-stone-900">
              <summary className="cursor-pointer font-medium text-stone-600 dark:text-stone-300">
                📝 내가 남긴 메모 보기
              </summary>
              <p className="mt-2 whitespace-pre-wrap text-stone-600 dark:text-stone-400">{note}</p>
            </details>
          )}

          {/* 블록 목록 */}
          <div className="space-y-3">
            {draft.blocks.map((block, i) => (
              <div
                key={i}
                className="group rounded-2xl border border-stone-200 bg-white p-4 shadow-sm dark:border-stone-700 dark:bg-stone-900"
              >
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-semibold text-stone-400">
                    {block.type === "text" ? "✏️ 텍스트" : block.type === "image" ? "🖼 사진" : "📍 지도"}
                  </span>
                  <div className="flex gap-1 opacity-0 transition-opacity group-hover:opacity-100">
                    <button type="button" onClick={() => moveBlock(i, -1)} className="btn-ghost text-xs">↑</button>
                    <button type="button" onClick={() => moveBlock(i, 1)} className="btn-ghost text-xs">↓</button>
                    <button
                      type="button"
                      onClick={() => removeBlock(i)}
                      className="btn-ghost text-xs text-red-500"
                    >
                      삭제
                    </button>
                  </div>
                </div>

                {block.type === "text" && (
                  <textarea
                    value={block.text}
                    onChange={(e) => updateBlock(i, { ...block, text: e.target.value })}
                    rows={Math.min(10, Math.max(3, block.text.split("\n").length + 1))}
                    className="w-full resize-y rounded-lg border-0 bg-stone-50 p-3 text-sm leading-relaxed focus:outline-none focus:ring-2 focus:ring-amber-400/40 dark:bg-stone-800 dark:text-stone-200"
                  />
                )}

                {block.type === "image" && (
                  <div className="flex gap-4">
                    <div className="h-28 w-28 shrink-0 overflow-hidden rounded-xl bg-stone-100 dark:bg-stone-800">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={imageSrc(visitName, block.path)}
                        alt=""
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <div className="flex-1">
                      <input
                        value={block.caption ?? ""}
                        onChange={(e) => updateBlock(i, { ...block, caption: e.target.value })}
                        placeholder="캡션 (선택)"
                        className="input-field mb-2 w-full"
                      />
                      {block.privacy_reviewed !== undefined && (
                        <label className="flex items-center gap-2 text-xs text-stone-600 dark:text-stone-400">
                          <input
                            type="checkbox"
                            checked={block.privacy_reviewed === true}
                            onChange={(e) =>
                              updateBlock(i, { ...block, privacy_reviewed: e.target.checked })
                            }
                            className="h-4 w-4 accent-amber-500"
                          />
                          ⚠️ 영수증·티켓 추정 사진 — 개인정보 없음을 확인했어요
                        </label>
                      )}
                    </div>
                  </div>
                )}

                {block.type === "map" && (
                  <div className="grid gap-2 sm:grid-cols-3">
                    <input
                      value={block.query}
                      onChange={(e) => updateBlock(i, { ...block, query: e.target.value, name: e.target.value })}
                      placeholder="장소명 (검색어)"
                      className="input-field"
                    />
                    <input
                      value={block.address ?? ""}
                      onChange={(e) => updateBlock(i, { ...block, address: e.target.value })}
                      placeholder="주소 (검증용, 선택)"
                      className="input-field sm:col-span-2"
                    />
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className="mt-4 flex gap-2">
            <button
              type="button"
              onClick={() => addBlock({ type: "text", text: "" })}
              className="btn-secondary text-xs"
            >
              + 텍스트
            </button>
            <button
              type="button"
              onClick={() => addBlock({ type: "map", query: "", name: "", address: "" })}
              className="btn-secondary text-xs"
            >
              + 지도
            </button>
            {hasText && (
              <button type="button" onClick={handleGenerate} disabled={generating} className="btn-secondary text-xs">
                {generating ? "다시 쓰는 중..." : "🔄 AI로 다시 쓰기"}
              </button>
            )}
          </div>

          {/* 확인 필요한 사실 */}
          {draft.missing_facts.length > 0 && (
            <div className="mt-6 rounded-2xl border border-orange-200 bg-orange-50 p-4 dark:border-orange-900/50 dark:bg-orange-950/20">
              <p className="mb-2 text-sm font-semibold text-orange-800 dark:text-orange-300">
                ⚠️ 확인이 필요한 내용 — 본문에 반영하거나, 필요 없으면 지워주세요 (남아 있으면 발행 불가)
              </p>
              <ul className="space-y-1">
                {draft.missing_facts.map((fact, i) => (
                  <li key={i} className="flex items-center justify-between gap-2 text-sm text-orange-700 dark:text-orange-300">
                    <span>• {fact}</span>
                    <button
                      type="button"
                      onClick={() =>
                        update({ missing_facts: draft.missing_facts.filter((_, idx) => idx !== i) })
                      }
                      className="shrink-0 rounded px-2 py-0.5 text-xs hover:bg-orange-100 dark:hover:bg-orange-900/40"
                    >
                      해결됨
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}

      {/* 검사 결과 */}
      {lint && (
        <div
          className={`mt-6 rounded-2xl border p-4 text-sm ${
            lint.blockers.length > 0
              ? "border-red-200 bg-red-50 dark:border-red-900/50 dark:bg-red-950/20"
              : "border-emerald-200 bg-emerald-50 dark:border-emerald-900/50 dark:bg-emerald-950/20"
          }`}
        >
          {lint.blockers.length === 0 ? (
            <p className="font-semibold text-emerald-700 dark:text-emerald-300">✅ 발행 가능해요!</p>
          ) : (
            <>
              <p className="mb-1 font-semibold text-red-700 dark:text-red-300">🚫 발행 전에 고쳐야 해요</p>
              <ul className="list-inside list-disc text-red-600 dark:text-red-300">
                {lint.blockers.map((b, i) => <li key={i}>{b}</li>)}
              </ul>
            </>
          )}
          {lint.warnings.length > 0 && (
            <ul className="mt-2 list-inside list-disc text-amber-700 dark:text-amber-400">
              {lint.warnings.map((w, i) => <li key={i}>참고: {w}</li>)}
            </ul>
          )}
        </div>
      )}

      {/* 발행 결과 */}
      {publishResult && (
        <div
          className={`mt-4 whitespace-pre-wrap rounded-2xl border p-4 text-sm ${
            publishResult.ok
              ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/20 dark:text-emerald-300"
              : "border-red-200 bg-red-50 text-red-700 dark:border-red-900/50 dark:bg-red-950/20 dark:text-red-300"
          }`}
        >
          {publishResult.ok ? "🎉 " : "❌ "}
          {publishResult.message}
          {publishResult.url && (
            <a href={publishResult.url} target="_blank" rel="noreferrer" className="ml-2 font-semibold underline">
              글 보러가기 →
            </a>
          )}
        </div>
      )}

      {/* 하단 고정 액션바 */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-stone-200 bg-white/95 backdrop-blur-md dark:border-stone-800 dark:bg-stone-950/95">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-2 text-xs text-stone-500">
            <span
              className={`inline-block h-2 w-2 rounded-full ${
                chrome.running ? "bg-emerald-500" : "bg-stone-300 dark:bg-stone-600"
              }`}
            />
            {chrome.running
              ? chrome.loggedIn
                ? "Chrome 준비됨 (로그인 확인)"
                : "Chrome 열림 — 네이버 로그인 대기 중"
              : "발행용 Chrome 꺼짐"}
            {savedAt && (
              <span className="ml-2 hidden sm:inline">
                저장됨 {savedAt.toLocaleTimeString("ko-KR")}
              </span>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => save()} disabled={saving} className="btn-secondary text-sm">
              {saving ? "저장 중..." : "저장"}
            </button>
            <button type="button" onClick={handleLint} disabled={linting} className="btn-secondary text-sm">
              {linting ? "검사 중..." : "검사"}
            </button>
            {!chrome.running ? (
              <button
                type="button"
                onClick={handleOpenChrome}
                disabled={openingChrome}
                className="btn-secondary text-sm"
              >
                {openingChrome ? "여는 중..." : "🌐 Chrome 열기"}
              </button>
            ) : (
              <button
                type="button"
                onClick={handlePublish}
                disabled={publishing}
                className="btn-primary text-sm"
              >
                {publishing ? "발행 중... (1~3분)" : "🔒 비공개 발행"}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
