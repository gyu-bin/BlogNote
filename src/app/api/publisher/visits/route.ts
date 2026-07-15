import { NextResponse } from "next/server";
import { sanitizeVisitName } from "@/lib/publisher/paths";
import { createVisit, listVisits, visitExists, inputDir, readDraft } from "@/lib/publisher/visits";
import { runPrepare } from "@/lib/publisher/run";

export const runtime = "nodejs";

export async function GET() {
  try {
    return NextResponse.json(listVisits());
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const form = await request.formData();
    const rawName = String(form.get("name") ?? "");
    const topic = String(form.get("topic") ?? "food");
    const note = String(form.get("note") ?? "");
    const blogId = String(form.get("blog_id") ?? "");

    const name = sanitizeVisitName(rawName);
    if (!name) {
      return NextResponse.json(
        { error: "폴더 이름은 한글·영문·숫자·공백·-·_만 사용할 수 있어요." },
        { status: 400 }
      );
    }
    if (visitExists(name)) {
      return NextResponse.json({ error: "같은 이름의 글이 이미 있어요." }, { status: 409 });
    }
    if (!["food", "travel", "festival"].includes(topic)) {
      return NextResponse.json({ error: "주제가 올바르지 않아요." }, { status: 400 });
    }

    const photos: { filename: string; data: Buffer }[] = [];
    for (const value of form.getAll("photos")) {
      if (value instanceof File && value.size > 0) {
        photos.push({
          filename: value.name,
          data: Buffer.from(await value.arrayBuffer()),
        });
      }
    }
    if (photos.length === 0) {
      return NextResponse.json({ error: "사진을 1장 이상 올려주세요." }, { status: 400 });
    }

    await createVisit({ name, note, photos });

    const prepared = await runPrepare(inputDir(name), topic);
    if (!prepared.ok) {
      return NextResponse.json(
        { error: `초안 틀 생성 실패: ${prepared.stderr || prepared.stdout}` },
        { status: 500 }
      );
    }

    // blog_id 기본값 채우기
    const draft = readDraft(name);
    if (draft && blogId.trim() && /^[A-Za-z0-9_-]+$/.test(blogId.trim())) {
      draft.blog_id = blogId.trim();
      const { writeDraft } = await import("@/lib/publisher/visits");
      writeDraft(name, draft);
    }

    return NextResponse.json({ name });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}
