import type { DraftMedia } from "./festivalMedia";
import { resolveImageMarker } from "./festivalMedia";

export type NaverBlock =
  | { type: "text"; text: string }
  | { type: "divider" }
  | { type: "quote"; text: string }
  | { type: "image"; url: string; caption?: string }
  | { type: "map"; address: string; query: string; naverMapUrl?: string };

export function parseContentToBlocks(
  content: string,
  media?: DraftMedia
): NaverBlock[] {
  const lines = content.replace(/\r\n/g, "\n").split("\n");
  const blocks: NaverBlock[] = [];
  let textBuf: string[] = [];
  const usedImages = new Set<string>();

  function flushText() {
    const joined = textBuf.join("\n").trim();
    if (joined) blocks.push({ type: "text", text: joined });
    textBuf = [];
  }

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    if (trimmed === "---") {
      flushText();
      blocks.push({ type: "divider" });
      continue;
    }

    const imageMatch = trimmed.match(/^\[\[IMAGE:([a-z0-9_]+)\]\]$/i);
    if (imageMatch) {
      flushText();
      if (imageMatch[1].toLowerCase() !== "hero") continue;
      const url = media ? resolveImageMarker("hero", media, usedImages) : undefined;
      if (url) blocks.push({ type: "image", url });
      continue;
    }

    if (trimmed === "[[MAP]]") {
      flushText();
      if (media?.mapAddress || media?.mapQuery) {
        blocks.push({
          type: "map",
          address: media.mapAddress || media.mapQuery || "",
          query: media.mapQuery || media.mapAddress || "",
          naverMapUrl: media.naverMapUrl,
        });
      }
      continue;
    }

    if (trimmed.startsWith(">")) {
      flushText();
      const quoteLines: string[] = [trimmed.replace(/^>\s?/, "")];
      while (i + 1 < lines.length && lines[i + 1].trim().startsWith(">")) {
        i++;
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ""));
      }
      blocks.push({ type: "quote", text: quoteLines.join("\n") });
      continue;
    }

    const mdImage = trimmed.match(/^!\[([^\]]*)\]\(([^)]+)\)$/);
    if (mdImage) {
      flushText();
      blocks.push({ type: "image", url: mdImage[2], caption: mdImage[1] || undefined });
      continue;
    }

    textBuf.push(line);
  }

  flushText();
  return blocks;
}

export function blocksToPlainText(blocks: NaverBlock[]): string {
  return blocks
    .map((b) => {
      if (b.type === "text") return b.text;
      if (b.type === "quote") return `> ${b.text.replace(/\n/g, "\n> ")}`;
      if (b.type === "divider") return "---";
      if (b.type === "image") return b.caption ? `[${b.caption}]` : "";
      if (b.type === "map") return `📍 ${b.address}`;
      return "";
    })
    .filter(Boolean)
    .join("\n\n");
}
