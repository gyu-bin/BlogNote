import fs from "fs";
import path from "path";
import Anthropic from "@anthropic-ai/sdk";
import OpenAI from "openai";
import { SKILL_ROOT } from "./paths";
import { readDraft, readNote, resolveDraftImage, writeDraft } from "./visits";
import type { PublisherBlock, PublisherDraft } from "./types";

const MAX_IMAGES = 8;
const MAX_IMAGE_BYTES = 4_500_000;
const VISION_TYPES: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
};

type VisionImage = { mediaType: string; base64: string; refPath: string };

function loadTopicGuide(topic: string): string {
  const file = path.join(SKILL_ROOT, "references", "topics", `${topic}.md`);
  return fs.existsSync(file) ? fs.readFileSync(file, "utf-8") : "";
}

function loadStyleGuide(): string {
  const file = path.join(SKILL_ROOT, "references", "writing-style.md");
  return fs.existsSync(file) ? fs.readFileSync(file, "utf-8") : "";
}

function collectImages(name: string, draft: PublisherDraft): VisionImage[] {
  const images: VisionImage[] = [];
  for (const block of draft.blocks) {
    if (block.type !== "image") continue;
    const ext = path.extname(block.path).toLowerCase();
    const mediaType = VISION_TYPES[ext];
    if (!mediaType) continue;
    const abs = resolveDraftImage(name, block.path);
    if (!abs) continue;
    const stat = fs.statSync(abs);
    if (stat.size > MAX_IMAGE_BYTES) continue;
    images.push({
      mediaType,
      base64: fs.readFileSync(abs).toString("base64"),
      refPath: block.path,
    });
    if (images.length >= MAX_IMAGES) break;
  }
  return images;
}

function buildSystemPrompt(topic: string): string {
  return `너는 네이버 블로그 글을 쓰는 어시스턴트다. 아래 규칙을 따른다.

${loadStyleGuide()}

## 주제 가이드
${loadTopicGuide(topic)}

## 출력 형식 (매우 중요)
JSON 하나만 출력한다. 마크다운 코드펜스 없이 순수 JSON.
{
  "title": "짧고 정확한 제목",
  "tags": ["실제 관련 태그"],
  "blocks": [ ... ],
  "missing_facts": ["사용자에게 물어봐야 할 사실"]
}

blocks 규칙:
- {"type":"text","text":"..."} : 소제목은 텍스트 첫 줄에. 문단은 \\n\\n 구분.
- {"type":"image","path":"<주어진 이미지 path 그대로>","caption":"짧은 캡션 또는 빈 문자열"} : 반드시 입력으로 준 path만 사용. 새 경로를 만들지 않는다.
- {"type":"map","query":"장소명","name":"장소명","address":"주소를 알 때만"} : 확실한 장소가 있을 때만 1개.
- 이미지 순서는 이야기 흐름에 맞게 재배치 가능. 모든 이미지를 쓸 필요 없다.
- 사진에 보이지 않고 메모에도 없는 맛·혼잡·서비스 평가는 절대 지어내지 않는다. 대신 missing_facts에 질문으로 넣는다.
- 확인 안 된 정보는 본문에 쓰지 않는다.`;
}

function buildUserText(draft: PublisherDraft, note: string, imagePaths: string[]): string {
  return `주제: ${draft.topic ?? "food"}
사용자 메모(note.txt):
${note.trim() || "(메모 없음)"}

사용 가능한 이미지 path 목록 (image 블록에는 이 값만 그대로 사용):
${imagePaths.map((p) => `- ${p}`).join("\n")}

첨부한 사진들을 보고 위 형식의 JSON 초안을 작성해줘. 메모에 있는 실제 경험을 우선으로 쓰고, 알 수 없는 것은 missing_facts로.`;
}

function parseResult(text: string): {
  title: string;
  tags: string[];
  blocks: PublisherBlock[];
  missing_facts: string[];
} {
  const match = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const jsonStr = (match ? match[1] : text).trim();
  return JSON.parse(jsonStr);
}

async function callAnthropicVision(
  system: string,
  userText: string,
  images: VisionImage[]
): Promise<string> {
  const key = process.env.ANTHROPIC_API_KEY?.trim();
  if (!key) throw new Error("ANTHROPIC_API_KEY가 설정되지 않았습니다.");
  const client = new Anthropic({ apiKey: key });
  const model = process.env.ANTHROPIC_MODEL?.trim() || "claude-sonnet-4-6";

  const content: Anthropic.ContentBlockParam[] = images.map((img) => ({
    type: "image",
    source: {
      type: "base64",
      media_type: img.mediaType as "image/jpeg" | "image/png" | "image/webp" | "image/gif",
      data: img.base64,
    },
  }));
  content.push({ type: "text", text: userText });

  const response = await client.messages.create({
    model,
    max_tokens: 4096,
    system,
    messages: [{ role: "user", content }],
  });
  const block = response.content[0];
  if (block.type !== "text") throw new Error("LLM 응답 형식 오류");
  return block.text;
}

async function callOpenAIVision(
  system: string,
  userText: string,
  images: VisionImage[]
): Promise<string> {
  const key = process.env.OPENAI_API_KEY?.trim();
  if (!key) throw new Error("OPENAI_API_KEY가 설정되지 않았습니다.");
  const client = new OpenAI({ apiKey: key });
  const model = process.env.OPENAI_MODEL?.trim() || "gpt-4o-mini";

  const content: OpenAI.Chat.ChatCompletionContentPart[] = images.map((img) => ({
    type: "image_url",
    image_url: { url: `data:${img.mediaType};base64,${img.base64}` },
  }));
  content.push({ type: "text", text: userText });

  const response = await client.chat.completions.create({
    model,
    max_tokens: 4096,
    messages: [
      { role: "system", content: system },
      { role: "user", content },
    ],
  });
  const text = response.choices[0]?.message?.content;
  if (!text) throw new Error("LLM 응답이 비어 있습니다.");
  return text;
}

/** 사진+메모로 draft.json의 title/tags/blocks를 채운다 */
export async function generateVisitDraft(name: string): Promise<PublisherDraft> {
  const draft = readDraft(name);
  if (!draft) throw new Error("draft.json이 없습니다. 먼저 초안 틀을 만드세요.");

  const note = readNote(name);
  const images = collectImages(name, draft);
  const imagePaths = draft.blocks
    .filter((b): b is Extract<PublisherBlock, { type: "image" }> => b.type === "image")
    .map((b) => b.path);

  const system = buildSystemPrompt(draft.topic ?? "food");
  const userText = buildUserText(draft, note, imagePaths);

  const provider =
    process.env.LLM_PROVIDER?.trim().toLowerCase() === "anthropic"
      ? "anthropic"
      : "openai";
  const raw =
    provider === "anthropic"
      ? await callAnthropicVision(system, userText, images)
      : await callOpenAIVision(system, userText, images);

  const parsed = parseResult(raw);
  const validPaths = new Set(imagePaths);
  const sensitiveFlags = new Map(
    draft.blocks
      .filter((b): b is Extract<PublisherBlock, { type: "image" }> => b.type === "image")
      .map((b) => [b.path, b.privacy_reviewed])
  );

  const blocks: PublisherBlock[] = [];
  for (const block of parsed.blocks ?? []) {
    if (block.type === "image") {
      if (!validPaths.has(block.path)) continue;
      const flag = sensitiveFlags.get(block.path);
      blocks.push(
        flag === undefined
          ? { type: "image", path: block.path, caption: block.caption ?? "" }
          : { type: "image", path: block.path, caption: block.caption ?? "", privacy_reviewed: flag }
      );
    } else if (block.type === "text" && block.text?.trim()) {
      blocks.push({ type: "text", text: block.text.trim() });
    } else if (block.type === "map" && block.query?.trim()) {
      blocks.push(block);
    }
  }
  if (blocks.length === 0) throw new Error("생성된 블록이 없습니다. 다시 시도해주세요.");

  const updated: PublisherDraft = {
    ...draft,
    title: parsed.title?.trim() || draft.title,
    tags: Array.isArray(parsed.tags) ? parsed.tags.slice(0, 10) : draft.tags,
    blocks,
    missing_facts: Array.isArray(parsed.missing_facts)
      ? parsed.missing_facts.slice(0, 10)
      : draft.missing_facts,
  };
  writeDraft(name, updated);
  return updated;
}
