"use client";

import { useCallback, useEffect, useState } from "react";
import type { Event } from "@/types/database";
import { LoadingSpinner } from "@/components/LoadingSpinner";
import EventSearchPanel from "@/components/EventSearchPanel";
import EventCard from "@/components/EventCard";
import { normalizeRegion } from "@/lib/searchEventsUtils";

const THRESHOLD_KEY = "search_volume_threshold";

export default function EventsPage() {
  const [events, setEvents] = useState<Event[]>([]);
  const [loading, setLoading] = useState(true);
  const [threshold, setThreshold] = useState(5000);
  const [collecting, setCollecting] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState({
    order_no: "",
    name: "",
    event_period: "",
    location: "",
    feature: "",
    search_volume: "",
    scheduled_date: "",
    official_url: "",
  });
  const [message, setMessage] = useState("");

  const fetchEvents = useCallback(async () => {
    try {
      const res = await fetch("/api/events");
      const data = await res.json();
      if (!res.ok || !Array.isArray(data)) {
        setEvents([]);
      } else {
        setEvents(data);
      }
    } catch {
      setEvents([]);
    }
    setLoading(false);
  }, []);

  const fetchThreshold = useCallback(async () => {
    try {
      const res = await fetch("/api/settings");
      const data = await res.json();
      if (data.threshold) setThreshold(data.threshold);
    } catch {
      const stored = localStorage.getItem(THRESHOLD_KEY);
      if (stored) setThreshold(parseInt(stored, 10));
    }
  }, []);

  useEffect(() => {
    fetchEvents();
    fetchThreshold();
  }, [fetchEvents, fetchThreshold]);

  async function saveThreshold() {
    localStorage.setItem(THRESHOLD_KEY, String(threshold));
    try {
      await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ threshold }),
      });
    } catch {
      // localStorage only
    }
    setMessage("검색량 임계값이 저장되었습니다.");
  }

  async function handleCollect() {
    setCollecting(true);
    setMessage("");
    try {
      const res = await fetch("/api/events/collect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ threshold }),
      });
      const data = await res.json();
      if (data.error) {
        setMessage(`오류: ${data.error}`);
      } else {
        setMessage(
          `수집 완료: 전체 ${data.total}건 중 ${data.filtered}건 필터, ${data.inserted}건 추가`
        );
        fetchEvents();
      }
    } catch {
      setMessage("수집 중 오류가 발생했습니다.");
    }
    setCollecting(false);
  }

  function resetForm() {
    setForm({
      order_no: "",
      name: "",
      event_period: "",
      location: "",
      feature: "",
      search_volume: "",
      scheduled_date: "",
      official_url: "",
    });
    setEditingId(null);
    setShowForm(false);
  }

  function startEdit(event: Event) {
    setForm({
      order_no: event.order_no?.toString() ?? "",
      name: event.name,
      event_period: event.event_period ?? "",
      location: event.location ?? "",
      feature: event.feature ?? "",
      search_volume: event.search_volume?.toString() ?? "",
      scheduled_date: event.scheduled_date ?? "",
      official_url: event.official_url ?? "",
    });
    setEditingId(event.id);
    setShowForm(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const payload = {
      order_no: form.order_no ? parseInt(form.order_no, 10) : null,
      name: form.name,
      event_period: form.event_period || null,
      location: form.location || null,
      feature: form.feature || null,
      search_volume: form.search_volume ? parseInt(form.search_volume, 10) : null,
      scheduled_date: form.scheduled_date || null,
      official_url: form.official_url || null,
    };

    if (editingId) {
      await fetch(`/api/events/${editingId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
    } else {
      await fetch("/api/events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
    }

    resetForm();
    fetchEvents();
  }

  async function handleDelete(id: string) {
    if (!confirm("이 행사를 삭제하시겠습니까?")) return;
    await fetch(`/api/events/${id}`, { method: "DELETE" });
    fetchEvents();
  }

  async function handleToggleUpload(id: string, current: boolean) {
    await fetch(`/api/events/${id}/toggle-upload`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_uploaded: !current }),
    });
    fetchEvents();
  }

  if (loading) return <LoadingSpinner />;

  return (
    <div className="pb-10">
      {message && (
        <div className="mb-6 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-800/50 dark:bg-amber-950/40 dark:text-amber-200">
          {message}
        </div>
      )}

      <EventSearchPanel onMessage={setMessage} />

      <section className="border-t border-stone-200 pt-10 dark:border-stone-800">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="mb-1 text-sm font-medium text-stone-500 dark:text-stone-400">
              내 일정
            </p>
            <h2 className="text-xl font-bold text-stone-900 dark:text-stone-100">
              저장된 행사
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-2 rounded-xl border border-stone-200 bg-white px-3 py-2 shadow-sm dark:border-stone-700 dark:bg-stone-900">
              <label className="text-xs text-stone-500 dark:text-stone-400">
                검색량 임계값
              </label>
              <input
                type="number"
                value={threshold}
                onChange={(e) => setThreshold(parseInt(e.target.value, 10) || 0)}
                className="w-16 border-0 bg-transparent text-sm font-medium text-stone-800 focus:outline-none focus:ring-0 dark:text-stone-200"
              />
              <button
                onClick={saveThreshold}
                className="btn-ghost text-xs font-medium text-stone-600 dark:text-stone-300"
              >
                저장
              </button>
            </div>
            <button
              onClick={handleCollect}
              disabled={collecting}
              className="btn-secondary"
            >
              {collecting ? "수집 중..." : "월간 수집"}
            </button>
            <button
              onClick={() => {
                resetForm();
                setShowForm(true);
              }}
              className="btn-primary"
            >
              + 행사 추가
            </button>
          </div>
        </div>

        {showForm && (
          <form
            onSubmit={handleSubmit}
            className="mb-6 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm transition-shadow duration-300 hover:shadow-md dark:border-stone-700 dark:bg-stone-900"
          >
            <h3 className="mb-4 font-semibold text-stone-900 dark:text-stone-100">
              {editingId ? "행사 수정" : "행사 추가"}
            </h3>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {[
                ["order_no", "작성순서", "number"],
                ["name", "축제명", "text"],
                ["event_period", "일정", "text"],
                ["location", "위치", "text"],
                ["feature", "특징", "text"],
                ["search_volume", "검색량", "number"],
                ["scheduled_date", "업로드일자", "date"],
                ["official_url", "공식 URL", "text"],
              ].map(([key, label, type]) => (
                <div key={key}>
                  <label className="mb-1 block text-xs font-medium text-stone-500 dark:text-stone-400">
                    {label}
                  </label>
                  <input
                    type={type}
                    required={key === "name"}
                    value={form[key as keyof typeof form]}
                    onChange={(e) =>
                      setForm({ ...form, [key]: e.target.value })
                    }
                    className="input-field !px-3 !py-2"
                  />
                </div>
              ))}
            </div>
            <div className="mt-4 flex gap-2">
              <button type="submit" className="btn-primary">
                저장
              </button>
              <button type="button" onClick={resetForm} className="btn-secondary">
                취소
              </button>
            </div>
          </form>
        )}

        {events.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-stone-300 bg-white/60 py-12 text-center text-stone-500 dark:border-stone-700 dark:bg-stone-900/40 dark:text-stone-400">
            저장된 행사가 없습니다. 위 목록에서 초안 작성을 눌러 추가하세요.
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {events.map((event) => (
              <div key={event.id} className="relative">
                <EventCard
                  name={event.name}
                  region={normalizeRegion("", event.location ?? "")}
                  eventPeriod={event.event_period ?? "-"}
                  location={event.location ?? "-"}
                  feature={event.feature}
                  scheduledDate={event.scheduled_date}
                  searchVolume={event.search_volume}
                  isUploaded={event.is_uploaded}
                  href={`/events/${event.id}`}
                />
                <div className="mt-2 flex justify-end gap-3 px-1 text-xs">
                  <button
                    onClick={() =>
                      handleToggleUpload(event.id, event.is_uploaded)
                    }
                    className="font-medium text-stone-500 transition-colors duration-200 hover:text-amber-700 dark:text-stone-400 dark:hover:text-amber-400"
                  >
                    {event.is_uploaded ? "업로드 취소" : "업로드 완료"}
                  </button>
                  <button
                    onClick={() => startEdit(event)}
                    className="font-medium text-stone-500 transition-colors duration-200 hover:text-stone-800 dark:text-stone-400 dark:hover:text-stone-200"
                  >
                    수정
                  </button>
                  <button
                    onClick={() => handleDelete(event.id)}
                    className="font-medium text-red-500 transition-colors duration-200 hover:text-red-700 dark:hover:text-red-400"
                  >
                    삭제
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
