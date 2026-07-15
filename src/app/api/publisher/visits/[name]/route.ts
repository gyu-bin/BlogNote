import { NextResponse } from "next/server";
import path from "path";
import { sanitizeVisitName } from "@/lib/publisher/paths";
import {
  deleteVisit,
  readDraft,
  readNote,
  visitImages,
  inputDir,
  writeDraft,
} from "@/lib/publisher/visits";
import type { PublisherDraft } from "@/lib/publisher/types";

export const runtime = "nodejs";

function getName(params: { name: string }): string | null {
  return sanitizeVisitName(decodeURIComponent(params.name));
}

export async function GET(_request: Request, { params }: { params: { name: string } }) {
  const name = getName(params);
  if (!name) return NextResponse.json({ error: "잘못된 이름" }, { status: 400 });

  const draft = readDraft(name);
  if (!draft) return NextResponse.json({ error: "초안이 없습니다." }, { status: 404 });

  const photos = visitImages(name).map((abs) => ({
    file: path.relative(inputDir(name), abs),
  }));
  return NextResponse.json({ name, draft, note: readNote(name), photos });
}

export async function PUT(request: Request, { params }: { params: { name: string } }) {
  const name = getName(params);
  if (!name) return NextResponse.json({ error: "잘못된 이름" }, { status: 400 });

  const existing = readDraft(name);
  if (!existing) return NextResponse.json({ error: "초안이 없습니다." }, { status: 404 });

  const body = (await request.json()) as Partial<PublisherDraft>;
  const updated: PublisherDraft = {
    ...existing,
    title: typeof body.title === "string" ? body.title : existing.title,
    blog_id: typeof body.blog_id === "string" ? body.blog_id : existing.blog_id,
    tags: Array.isArray(body.tags) ? body.tags : existing.tags,
    blocks: Array.isArray(body.blocks) ? body.blocks : existing.blocks,
    missing_facts: Array.isArray(body.missing_facts)
      ? body.missing_facts
      : existing.missing_facts,
    visibility: "private",
  };
  writeDraft(name, updated);
  return NextResponse.json({ ok: true });
}

export async function DELETE(_request: Request, { params }: { params: { name: string } }) {
  const name = getName(params);
  if (!name) return NextResponse.json({ error: "잘못된 이름" }, { status: 400 });
  deleteVisit(name);
  return NextResponse.json({ ok: true });
}
