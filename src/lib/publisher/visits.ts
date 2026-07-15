import fs from "fs";
import path from "path";
import {
  INPUT_DIR,
  OUTPUT_DIR,
  IMAGE_EXTENSIONS,
  ensureDirs,
  resolveInside,
} from "./paths";
import type { PublisherDraft, VisitSummary, PublisherTopic } from "./types";

function listImages(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const results: string[] = [];
  const walk = (current: string) => {
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (IMAGE_EXTENSIONS.has(path.extname(entry.name).toLowerCase())) {
        results.push(full);
      }
    }
  };
  walk(dir);
  return results.sort();
}

export function draftPath(name: string): string {
  return path.join(OUTPUT_DIR, name, "draft.json");
}

export function inputDir(name: string): string {
  return path.join(INPUT_DIR, name);
}

export function readDraft(name: string): PublisherDraft | null {
  const file = draftPath(name);
  if (!fs.existsSync(file)) return null;
  return JSON.parse(fs.readFileSync(file, "utf-8")) as PublisherDraft;
}

export function writeDraft(name: string, draft: PublisherDraft): void {
  const file = draftPath(name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(draft, null, 2) + "\n", "utf-8");
}

export function visitExists(name: string): boolean {
  return fs.existsSync(inputDir(name));
}

export function visitImages(name: string): string[] {
  return listImages(inputDir(name));
}

/** draft.json의 image path(초안 폴더 기준 상대경로)를 실제 절대경로로 변환 */
export function resolveDraftImage(name: string, value: string): string | null {
  const base = path.dirname(draftPath(name));
  const resolved = path.resolve(base, value);
  // input 또는 output 하위만 허용
  if (
    resolveInside(INPUT_DIR, path.relative(INPUT_DIR, resolved)) ||
    resolveInside(OUTPUT_DIR, path.relative(OUTPUT_DIR, resolved))
  ) {
    return fs.existsSync(resolved) ? resolved : null;
  }
  return null;
}

export function listVisits(): VisitSummary[] {
  ensureDirs();
  const names = new Set<string>();
  for (const dir of [INPUT_DIR, OUTPUT_DIR]) {
    if (!fs.existsSync(dir)) continue;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory() && !entry.name.startsWith(".")) names.add(entry.name);
    }
  }

  const visits: VisitSummary[] = [];
  for (const name of Array.from(names)) {
    const images = visitImages(name);
    const draft = readDraft(name);
    const notePath = path.join(inputDir(name), "note.txt");
    const draftFile = draftPath(name);
    let updatedAt: string | null = null;
    if (fs.existsSync(draftFile)) {
      updatedAt = fs.statSync(draftFile).mtime.toISOString();
    } else if (fs.existsSync(inputDir(name))) {
      updatedAt = fs.statSync(inputDir(name)).mtime.toISOString();
    }
    const firstImage = images[0];
    visits.push({
      name,
      topic: (draft?.topic as PublisherTopic | undefined) ?? null,
      title: draft?.title?.trim() || "",
      photoCount: images.length,
      hasDraft: draft !== null,
      hasNote: fs.existsSync(notePath),
      textBlocks: draft
        ? draft.blocks.filter((b) => b.type === "text" && b.text.trim()).length
        : 0,
      updatedAt,
      thumbnail: firstImage
        ? `/api/publisher/visits/${encodeURIComponent(name)}/image?file=${encodeURIComponent(path.relative(inputDir(name), firstImage))}`
        : null,
    });
  }
  return visits.sort((a, b) => (b.updatedAt ?? "").localeCompare(a.updatedAt ?? ""));
}

export async function createVisit(params: {
  name: string;
  note: string;
  photos: { filename: string; data: Buffer }[];
}): Promise<void> {
  ensureDirs();
  const photosDir = path.join(inputDir(params.name), "photos");
  fs.mkdirSync(photosDir, { recursive: true });

  for (const photo of params.photos) {
    const safe = photo.filename.replace(/[/\\]/g, "_");
    if (!IMAGE_EXTENSIONS.has(path.extname(safe).toLowerCase())) continue;
    fs.writeFileSync(path.join(photosDir, safe), photo.data);
  }
  if (params.note.trim()) {
    fs.writeFileSync(path.join(inputDir(params.name), "note.txt"), params.note.trim() + "\n", "utf-8");
  }
}

export function deleteVisit(name: string): void {
  for (const dir of [inputDir(name), path.join(OUTPUT_DIR, name)]) {
    if (fs.existsSync(dir)) fs.rmSync(dir, { recursive: true, force: true });
  }
}

export function readNote(name: string): string {
  const notePath = path.join(inputDir(name), "note.txt");
  return fs.existsSync(notePath) ? fs.readFileSync(notePath, "utf-8") : "";
}
