"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { PublisherTopic } from "@/lib/publisher/types";

const TOPICS: { id: PublisherTopic; emoji: string; label: string; desc: string }[] = [
  { id: "food", emoji: "🍜", label: "맛집", desc: "식당·카페 방문기" },
  { id: "travel", emoji: "🧳", label: "여행", desc: "일정·숙소·동선" },
  { id: "festival", emoji: "🎆", label: "축제", desc: "축제·행사·공연" },
];

export default function NewVisitPage() {
  const router = useRouter();
  const fileInput = useRef<HTMLInputElement>(null);
  const [topic, setTopic] = useState<PublisherTopic>("food");
  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const previews = useMemo(
    () => files.map((f) => ({ name: f.name, url: URL.createObjectURL(f) })),
    [files]
  );

  function addFiles(list: FileList | File[]) {
    const incoming = Array.from(list).filter((f) => f.type.startsWith("image/") || /\.(heic)$/i.test(f.name));
    setFiles((prev) => {
      const names = new Set(prev.map((f) => f.name));
      return [...prev, ...incoming.filter((f) => !names.has(f.name))];
    });
  }

  async function handleSubmit() {
    setError(null);
    if (!name.trim()) return setError("글 이름을 입력해주세요. 예) 2026-07-우장회관");
    if (files.length === 0) return setError("사진을 1장 이상 올려주세요.");

    setSubmitting(true);
    const form = new FormData();
    form.set("name", name.trim());
    form.set("topic", topic);
    form.set("note", note);
    form.set("blog_id", process.env.NEXT_PUBLIC_NAVER_BLOG_ID ?? "");
    for (const f of files) form.append("photos", f);

    try {
      const res = await fetch("/api/publisher/visits", { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "만들기에 실패했어요.");
      router.push(`/publisher/${encodeURIComponent(data.name)}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl">
      <Link href="/publisher" className="link-back mb-4">
        ← 발행 스튜디오
      </Link>
      <h1 className="mb-1 mt-2 text-2xl font-bold text-stone-900 dark:text-stone-100">
        새 글 만들기
      </h1>
      <p className="mb-8 text-sm text-stone-500 dark:text-stone-400">
        사진과 짧은 메모만 있으면 돼요. 글은 다음 단계에서 AI가 써줘요.
      </p>

      {/* 1. 주제 */}
      <section className="mb-8">
        <h2 className="mb-3 text-sm font-semibold text-stone-700 dark:text-stone-300">
          1. 어떤 글인가요?
        </h2>
        <div className="grid grid-cols-3 gap-3">
          {TOPICS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTopic(t.id)}
              className={`rounded-2xl border p-4 text-center transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md ${
                topic === t.id
                  ? "border-amber-400 bg-amber-50 ring-2 ring-amber-400/40 dark:border-amber-500 dark:bg-amber-950/30"
                  : "border-stone-200 bg-white hover:border-stone-300 dark:border-stone-700 dark:bg-stone-900"
              }`}
            >
              <div className="mb-1 text-3xl">{t.emoji}</div>
              <div className="font-bold text-stone-900 dark:text-stone-100">{t.label}</div>
              <div className="mt-0.5 text-xs text-stone-500 dark:text-stone-400">{t.desc}</div>
            </button>
          ))}
        </div>
      </section>

      {/* 2. 이름 */}
      <section className="mb-8">
        <h2 className="mb-3 text-sm font-semibold text-stone-700 dark:text-stone-300">
          2. 글 이름 (폴더명)
        </h2>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="예) 2026-07-우장회관 화곡점"
          className="input-field w-full"
        />
      </section>

      {/* 3. 사진 */}
      <section className="mb-8">
        <h2 className="mb-3 text-sm font-semibold text-stone-700 dark:text-stone-300">
          3. 사진 올리기
        </h2>
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            addFiles(e.dataTransfer.files);
          }}
          onClick={() => fileInput.current?.click()}
          className={`cursor-pointer rounded-2xl border-2 border-dashed p-8 text-center transition-colors ${
            dragOver
              ? "border-amber-400 bg-amber-50 dark:bg-amber-950/20"
              : "border-stone-300 hover:border-amber-300 hover:bg-stone-50 dark:border-stone-700 dark:hover:bg-stone-900"
          }`}
        >
          <div className="mb-2 text-3xl">📸</div>
          <p className="text-sm text-stone-600 dark:text-stone-300">
            여기로 사진을 끌어다 놓거나 <span className="font-semibold text-amber-700 dark:text-amber-400">클릭해서 선택</span>
          </p>
          <p className="mt-1 text-xs text-stone-400">jpg · png · webp · heic</p>
          <input
            ref={fileInput}
            type="file"
            accept="image/*,.heic"
            multiple
            hidden
            onChange={(e) => e.target.files && addFiles(e.target.files)}
          />
        </div>

        {previews.length > 0 && (
          <div className="mt-4 grid grid-cols-4 gap-2 sm:grid-cols-6">
            {previews.map((p, i) => (
              <div key={p.name} className="group relative aspect-square overflow-hidden rounded-xl bg-stone-100 dark:bg-stone-800">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.url} alt="" className="h-full w-full object-cover" />
                <button
                  type="button"
                  onClick={() => setFiles((prev) => prev.filter((_, idx) => idx !== i))}
                  className="absolute right-1 top-1 hidden h-6 w-6 items-center justify-center rounded-full bg-black/60 text-xs text-white group-hover:flex"
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 4. 메모 */}
      <section className="mb-8">
        <h2 className="mb-1 text-sm font-semibold text-stone-700 dark:text-stone-300">
          4. 경험 메모 <span className="font-normal text-stone-400">(선택이지만 글 품질이 크게 좋아져요)</span>
        </h2>
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          rows={5}
          placeholder={
            topic === "food"
              ? "예) 웨이팅 20분. 숙성삼겹 두툼하고 육즙 좋았음. 된장찌개는 평범. 주차 골목 안쪽 가능. 재방문 의사 있음."
              : topic === "travel"
                ? "예) 1박2일 강릉. 첫날 안목해변 카페거리→경포대, 둘째날 오죽헌. 숙소는 OO호텔 뷰 좋았음. 주차 편함."
                : "예) 토요일 오후 방문, 사람 많았지만 동선 넓어서 괜찮음. 불꽃쇼 8시. 주차장 만차라 근처 공영주차장 이용."
          }
          className="input-field w-full resize-y"
        />
      </section>

      {error && (
        <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
          {error}
        </div>
      )}

      <button
        type="button"
        onClick={handleSubmit}
        disabled={submitting}
        className="btn-primary w-full py-3 text-base"
      >
        {submitting ? "만드는 중..." : "다음 → 초안 만들기"}
      </button>
    </div>
  );
}
