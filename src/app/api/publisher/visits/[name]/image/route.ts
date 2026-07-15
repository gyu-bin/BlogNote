import fs from "fs";
import path from "path";
import { sanitizeVisitName, resolveInside } from "@/lib/publisher/paths";
import { inputDir } from "@/lib/publisher/visits";

export const runtime = "nodejs";

const CONTENT_TYPES: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".heic": "image/heic",
};

export async function GET(request: Request, { params }: { params: { name: string } }) {
  const name = sanitizeVisitName(decodeURIComponent(params.name));
  if (!name) return new Response("bad name", { status: 400 });

  const url = new URL(request.url);
  const file = url.searchParams.get("file") ?? "";
  const resolved = resolveInside(inputDir(name), file);
  if (!resolved || !fs.existsSync(resolved)) {
    return new Response("not found", { status: 404 });
  }

  const type = CONTENT_TYPES[path.extname(resolved).toLowerCase()];
  if (!type) return new Response("unsupported", { status: 415 });

  return new Response(new Uint8Array(fs.readFileSync(resolved)), {
    headers: { "Content-Type": type, "Cache-Control": "private, max-age=3600" },
  });
}
