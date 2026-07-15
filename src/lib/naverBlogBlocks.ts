import type { DraftMedia } from "./festivalMedia";
import { resolveImageMarker } from "./festivalMedia";
import { buildMapEmbedUrl } from "./festivalDetail";

export type NaverBlock =
  | { type: "text"; text: string }
  | { type: "divider" }
  | { type: "quote"; text: string }
  | { type: "image"; url: string; caption?: string }
  | {
      type: "map";
      address: string;
      query: string;
      naverMapUrl?: string;
      mapEmbedUrl?: string;
    }
  | { type: "table"; rows: string[][] };

function parseTableRows(lines: string[]): string[][] {
  return lines
    .filter((l) => l.includes("|"))
    .map((l) =>
      l
        .split("|")
        .map((c) => c.trim())
        .filter(Boolean)
    )
    .filter((r) => r.length > 0 && !r.every((c) => /^-+$/.test(c)));
}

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
      const url = media
        ? resolveImageMarker(imageMatch[1], media, usedImages)
        : undefined;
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
          mapEmbedUrl: buildMapEmbedUrl(
            media.mapAddress || media.mapQuery || "",
            media.mapx,
            media.mapy
          ),
        });
      }
      continue;
    }

    if (trimmed.startsWith("|") && trimmed.includes("|", 1)) {
      flushText();
      const tableLines: string[] = [trimmed];
      while (i + 1 < lines.length && lines[i + 1].trim().startsWith("|")) {
        i++;
        tableLines.push(lines[i].trim());
      }
      const rows = parseTableRows(tableLines);
      if (rows.length) blocks.push({ type: "table", rows });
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
      if (b.type === "table") {
        return b.rows.map((r) => `| ${r.join(" | ")} |`).join("\n");
      }
      return "";
    })
    .filter(Boolean)
    .join("\n\n");
}
