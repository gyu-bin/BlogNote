import path from "path";
import fs from "fs";

/** AutoBlog 레포 루트 (next dev/start는 레포 루트에서 실행됨) */
export const REPO_ROOT = process.cwd();
export const VISITS_DIR = path.join(REPO_ROOT, "visits");
export const INPUT_DIR = path.join(VISITS_DIR, "input");
export const OUTPUT_DIR = path.join(VISITS_DIR, "output");
export const SKILL_ROOT = path.join(REPO_ROOT, "skills", "naver-blog-publisher");
export const VENV_PYTHON = path.join(SKILL_ROOT, ".venv", "bin", "python");
export const STORAGE_STATE = path.join(VISITS_DIR, ".naver-storage.json");

export const IMAGE_EXTENSIONS = new Set([
  ".jpg",
  ".jpeg",
  ".png",
  ".webp",
  ".gif",
  ".heic",
]);

/** 폴더명: 한글·영문·숫자·공백·-·_ 만 허용 */
export function sanitizeVisitName(name: string): string | null {
  const trimmed = name.trim().replace(/\s+/g, " ");
  if (!trimmed || trimmed.length > 80) return null;
  if (!/^[가-힣a-zA-Z0-9 _\-.]+$/.test(trimmed)) return null;
  if (trimmed.includes("..") || trimmed.startsWith(".")) return null;
  return trimmed;
}

/** base 디렉터리 밖으로 나가는 경로 차단 */
export function resolveInside(base: string, relative: string): string | null {
  const resolved = path.resolve(base, relative);
  if (resolved !== base && !resolved.startsWith(base + path.sep)) return null;
  return resolved;
}

export function ensureDirs() {
  fs.mkdirSync(INPUT_DIR, { recursive: true });
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
}

export function venvReady(): boolean {
  return fs.existsSync(VENV_PYTHON);
}
