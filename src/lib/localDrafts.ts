import type { DraftEventInput, LocalDraft } from "@/types/database";

const STORAGE_KEY = "local_drafts";

export function getLocalDrafts(): LocalDraft[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function getLocalDraft(id: string): LocalDraft | null {
  return getLocalDrafts().find((d) => d.id === id) ?? null;
}

export function saveLocalDraft(draft: LocalDraft): void {
  const drafts = getLocalDrafts().filter((d) => d.id !== draft.id);
  drafts.unshift(draft);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(drafts));
}

export function deleteLocalDraft(id: string): void {
  const drafts = getLocalDrafts().filter((d) => d.id !== id);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(drafts));
}

export function updateLocalDraft(
  id: string,
  patch: Partial<LocalDraft>
): LocalDraft | null {
  const drafts = getLocalDrafts();
  const index = drafts.findIndex((d) => d.id === id);
  if (index === -1) return null;
  drafts[index] = { ...drafts[index], ...patch };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(drafts));
  return drafts[index];
}

export const PENDING_EVENT_KEY = "pending_draft_event";

export function setPendingEvent(event: DraftEventInput): void {
  sessionStorage.setItem(PENDING_EVENT_KEY, JSON.stringify(event));
}

export function consumePendingEvent(): DraftEventInput | null {
  const raw = sessionStorage.getItem(PENDING_EVENT_KEY);
  if (!raw) return null;
  sessionStorage.removeItem(PENDING_EVENT_KEY);
  try {
    return JSON.parse(raw) as DraftEventInput;
  } catch {
    return null;
  }
}

export function clearPendingEvent(): void {
  sessionStorage.removeItem(PENDING_EVENT_KEY);
}

export function peekPendingEvent(): DraftEventInput | null {
  const raw = sessionStorage.getItem(PENDING_EVENT_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as DraftEventInput;
  } catch {
    return null;
  }
}
