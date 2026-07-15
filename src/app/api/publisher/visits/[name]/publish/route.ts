import { NextResponse } from "next/server";
import { sanitizeVisitName } from "@/lib/publisher/paths";
import { draftPath } from "@/lib/publisher/visits";
import { runLint, runPublish, chromeStatus } from "@/lib/publisher/run";

export const runtime = "nodejs";
export const maxDuration = 600;

export async function POST(_request: Request, { params }: { params: { name: string } }) {
  const name = sanitizeVisitName(decodeURIComponent(params.name));
  if (!name) return NextResponse.json({ error: "잘못된 이름" }, { status: 400 });

  const status = await chromeStatus();
  if (!status.running) {
    return NextResponse.json(
      { error: "발행용 Chrome이 열려 있지 않아요. 먼저 「Chrome 열기」로 로그인해주세요." },
      { status: 409 }
    );
  }

  const file = draftPath(name);
  const lint = await runLint(file);
  if (!lint.ok) {
    const blockers = lint.stdout
      .split("\n")
      .filter((l) => l.startsWith("BLOCK:"))
      .map((l) => l.slice(6).trim());
    return NextResponse.json(
      { error: "검사를 통과하지 못했어요.", blockers },
      { status: 422 }
    );
  }

  const result = await runPublish(file);
  if (!result.ok) {
    return NextResponse.json(
      { error: result.stderr || result.stdout || "발행에 실패했어요." },
      { status: 500 }
    );
  }
  const urlLine = result.stdout
    .split("\n")
    .find((l) => l.includes("비공개 발행 완료"));
  const postUrl = urlLine?.match(/https?:\/\/\S+/)?.[0] ?? null;
  return NextResponse.json({ ok: true, postUrl, log: result.stdout });
}
