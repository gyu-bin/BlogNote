"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import type { Event, OfficialInfo } from "@/types/database";
import { LoadingSpinner } from "@/components/LoadingSpinner";

const EMPTY_INFO: OfficialInfo = {
  period: "",
  location: "",
  admission: "",
  lineup: "",
  hours: "",
  transport: "",
};

export default function EventDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [event, setEvent] = useState<Event | null>(null);
  const [loading, setLoading] = useState(true);
  const [officialUrl, setOfficialUrl] = useState("");
  const [officialInfo, setOfficialInfo] = useState<OfficialInfo | null>(null);
  const [missing, setMissing] = useState<string[]>([]);
  const [fetching, setFetching] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [message, setMessage] = useState("");

  const fetchEvent = useCallback(async () => {
    const res = await fetch(`/api/events/${id}`);
    const data = await res.json();
    setEvent(data);
    setOfficialUrl(data.official_url ?? "");
    setLoading(false);
  }, [id]);

  useEffect(() => {
    fetchEvent();
  }, [fetchEvent]);

  async function handleFetchOfficial() {
    setFetching(true);
    setMessage("");
    try {
      const res = await fetch(`/api/events/${id}/fetch-official`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: officialUrl }),
      });
      const data = await res.json();
      if (data.error) {
        setMessage(`오류: ${data.error}`);
      } else {
        setOfficialInfo(data.officialInfo);
        setMissing(data.missing);
        setMessage("공식정보 수집이 완료되었습니다.");
      }
    } catch {
      setMessage("공식정보 수집 중 오류가 발생했습니다.");
    }
    setFetching(false);
  }

  async function handleGenerateDraft() {
    setGenerating(true);
    setMessage("");
    try {
      const res = await fetch(`/api/events/${id}/generate-draft`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          officialInfo: officialInfo ?? EMPTY_INFO,
          missing,
        }),
      });
      const data = await res.json();
      if (data.error) {
        setMessage(`오류: ${data.error}`);
      } else {
        setMessage("초안이 생성되었습니다.");
        router.push(`/drafts/${data.id}`);
      }
    } catch {
      setMessage("초안 생성 중 오류가 발생했습니다.");
    }
    setGenerating(false);
  }

  async function handleSaveUrl() {
    await fetch(`/api/events/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ official_url: officialUrl }),
    });
    setMessage("공식 URL이 저장되었습니다.");
  }

  if (loading) return <LoadingSpinner />;
  if (!event) return <p>이벤트를 찾을 수 없습니다.</p>;

  const infoLabels: Record<keyof OfficialInfo, string> = {
    period: "기간",
    location: "장소",
    admission: "입장료",
    lineup: "라인업",
    hours: "운영시간",
    transport: "교통·주차",
  };

  return (
    <div>
      <div className="mb-4">
        <Link href="/events" className="link-back">
          ← 행사 일정표
        </Link>
      </div>

      <h1 className="mb-6 text-2xl font-bold text-gray-900">{event.name}</h1>

      {message && (
        <div className="mb-4 rounded-md bg-blue-50 px-4 py-3 text-sm text-blue-800">
          {message}
        </div>
      )}

      <div className="mb-6 grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="rounded-lg border border-gray-200 bg-white p-4 shadow-sm transition-shadow duration-300 hover:shadow-md dark:border-stone-700 dark:bg-stone-900">
          <h2 className="mb-3 font-semibold text-gray-800">기본 정보</h2>
          <dl className="space-y-2 text-sm">
            <div className="flex">
              <dt className="w-24 text-gray-500">일정</dt>
              <dd>{event.event_period ?? "-"}</dd>
            </div>
            <div className="flex">
              <dt className="w-24 text-gray-500">위치</dt>
              <dd>{event.location ?? "-"}</dd>
            </div>
            <div className="flex">
              <dt className="w-24 text-gray-500">특징</dt>
              <dd>{event.feature ?? "-"}</dd>
            </div>
            <div className="flex">
              <dt className="w-24 text-gray-500">검색량</dt>
              <dd>{event.search_volume?.toLocaleString() ?? "-"}</dd>
            </div>
          </dl>
        </div>

        <div className="rounded-lg border border-gray-200 bg-white p-4 shadow-sm transition-shadow duration-300 hover:shadow-md dark:border-stone-700 dark:bg-stone-900">
          <h2 className="mb-3 font-semibold text-gray-800">공식정보 수집</h2>
          <div className="mb-3">
            <label className="mb-1 block text-sm text-gray-600">
              공식 홈페이지 URL
            </label>
            <div className="flex gap-2">
              <input
                type="url"
                value={officialUrl}
                onChange={(e) => setOfficialUrl(e.target.value)}
                placeholder="https://..."
                className="input-field flex-1 !py-2"
              />
              <button onClick={handleSaveUrl} className="btn-secondary !py-2">
                저장
              </button>
            </div>
          </div>
          <button
            onClick={handleFetchOfficial}
            disabled={fetching || !officialUrl}
            className="btn-primary !bg-emerald-600 hover:!bg-emerald-700 dark:!bg-emerald-600 dark:hover:!bg-emerald-500"
          >
            {fetching ? "수집 중..." : "공식정보 수집"}
          </button>
        </div>
      </div>

      {officialInfo && (
        <div className="mb-6 rounded-lg border border-gray-200 bg-white p-4 shadow-sm transition-shadow duration-300 hover:shadow-md dark:border-stone-700 dark:bg-stone-900">
          <h2 className="mb-3 font-semibold text-gray-800">수집된 공식정보</h2>
          <dl className="space-y-2 text-sm">
            {(Object.keys(infoLabels) as (keyof OfficialInfo)[]).map((key) => (
              <div key={key} className="flex">
                <dt className="w-28 text-gray-500">{infoLabels[key]}</dt>
                <dd
                  className={
                    missing.includes(infoLabels[key])
                      ? "text-orange-600"
                      : ""
                  }
                >
                  {officialInfo[key] || "없음"}
                  {missing.includes(infoLabels[key]) && " (정보 없음)"}
                </dd>
              </div>
            ))}
          </dl>
          {missing.length > 0 && (
            <p className="mt-3 text-sm text-orange-600">
              누락 항목: {missing.join(", ")}
            </p>
          )}
        </div>
      )}

      <button
        onClick={handleGenerateDraft}
        disabled={generating}
        className="btn-primary"
      >
        {generating ? "초안 생성 중..." : "초안 생성"}
      </button>
    </div>
  );
}
