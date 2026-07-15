"use client";

import Image from "next/image";
import { parseContentToBlocks, type NaverBlock } from "@/lib/naverBlogBlocks";
import type { DraftMedia } from "@/lib/festivalMedia";

type Props = {
  content: string;
  title?: string;
  media?: DraftMedia;
};

const INFO_ICONS = ["📅", "⏰", "📍", "💳", "🚗", "📞", "🌐", "🎟", "📩"];

function isInfoLine(line: string): boolean {
  return INFO_ICONS.some((icon) => line.trim().startsWith(icon));
}

function TextBlock({ text }: { text: string }) {
  const lines = text.split("\n");
  const elements: React.ReactNode[] = [];
  let i = 0;
  let tableBuf: string[] = [];

  function flushTable() {
    if (tableBuf.length < 2) {
      tableBuf.forEach((l) => elements.push(<Paragraph key={elements.length} line={l} />));
      tableBuf = [];
      return;
    }
    const rows = tableBuf
      .filter((l) => l.includes("|"))
      .map((l) =>
        l
          .split("|")
          .map((c) => c.trim())
          .filter(Boolean)
      )
      .filter((r) => r.length > 0 && !r.every((c) => /^-+$/.test(c)));

    if (rows.length > 0) {
      elements.push(
        <div key={elements.length} className="kyu-table-wrap">
          <table className="kyu-table">
            <thead>
              <tr>
                {rows[0].map((cell, ci) => (
                  <th key={ci}>{cell}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.slice(1).map((row, ri) => (
                <tr key={ri}>
                  {row.map((cell, ci) => (
                    <td key={ci}>{cell}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }
    tableBuf = [];
  }

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (trimmed.includes("|") && trimmed.startsWith("|")) {
      tableBuf.push(trimmed);
      i++;
      continue;
    }
    if (tableBuf.length) flushTable();

    if (!trimmed) {
      i++;
      continue;
    }

    if (trimmed.startsWith("Q.")) {
      elements.push(
        <h3 key={elements.length} className="kyu-q-heading">
          {trimmed}
        </h3>
      );
      i++;
      continue;
    }

    if (trimmed.startsWith("✦")) {
      elements.push(
        <div key={elements.length} className="kyu-summary-badge">
          {trimmed}
        </div>
      );
      i++;
      continue;
    }

    if (trimmed === "추천 총평" || trimmed.startsWith("추천 총평")) {
      elements.push(
        <h3 key={elements.length} className="kyu-section-title">
          추천 총평
        </h3>
      );
      i++;
      continue;
    }

    if (trimmed.startsWith("©Qunalog")) {
      elements.push(
        <p key={elements.length} className="kyu-watermark">
          {trimmed}
        </p>
      );
      i++;
      continue;
    }

    if (trimmed.startsWith("※")) {
      elements.push(
        <div key={elements.length} className="kyu-source">
          {lines.slice(i).join("\n")}
        </div>
      );
      break;
    }

    if (trimmed.startsWith("#")) {
      const tags = trimmed.split(/\s+/).filter((t) => t.startsWith("#"));
      elements.push(
        <div key={elements.length} className="kyu-tags">
          {tags.map((tag) => (
            <span key={tag} className="kyu-tag">
              {tag}
            </span>
          ))}
        </div>
      );
      i++;
      continue;
    }

    if (trimmed === "이런 분께 추천해요") {
      elements.push(
        <p key={elements.length} className="kyu-recommend-label">
          이런 분께 추천해요
        </p>
      );
      i++;
      continue;
    }

    if (/^[🌻🚗👨‍👩‍👧📸🎫🏃🍞🎵💦🏕⛺🎡🎪🌊🍜🧺🚴🥐🎖🎀🧸🦊🎗🏊🎨]/u.test(trimmed)) {
      elements.push(
        <div key={elements.length} className="kyu-recommend-item">
          {trimmed}
        </div>
      );
      i++;
      continue;
    }

    // 🎁 기념품 구성 / 📝 참가 방법 / 🚌 셔틀버스 — 헤더 + 이어지는 줄을 카드로
    const featureHeader = trimmed.match(/^(🎁|📝|🚌|🎬)\s*(.+)$/u);
    if (featureHeader) {
      const bodyLines: string[] = [];
      i++;
      while (i < lines.length) {
        const next = lines[i].trim();
        if (!next || next.startsWith("Q.") || /^(🎁|📝|🚌|🎬|>)/u.test(next)) break;
        bodyLines.push(next);
        i++;
      }
      elements.push(
        <div key={elements.length} className="kyu-feature-card">
          <div className="kyu-feature-title">
            {featureHeader[1]} {featureHeader[2]}
          </div>
          {bodyLines.map((l, li) => (
            <p key={li}>{l}</p>
          ))}
        </div>
      );
      continue;
    }

    if (/^♡.*♡$/.test(trimmed)) {
      elements.push(
        <div key={elements.length} className="kyu-booking-btn">
          {trimmed}
        </div>
      );
      i++;
      continue;
    }

    if (/^0[12]\.\s/.test(trimmed)) {
      elements.push(
        <h4 key={elements.length} className="kyu-stay-title">
          {trimmed}
        </h4>
      );
      i++;
      continue;
    }

    if (/^\d+\.\s/.test(trimmed) && trimmed.includes("👉") === false) {
      elements.push(
        <h4 key={elements.length} className="kyu-number-heading">
          {trimmed}
        </h4>
      );
      i++;
      continue;
    }

    if (trimmed.startsWith("👉")) {
      elements.push(
        <p key={elements.length} className="kyu-point-arrow">
          {trimmed}
        </p>
      );
      i++;
      continue;
    }

    if (isInfoLine(trimmed)) {
      const infoItems: { icon: string; label: string; value: string }[] = [];
      while (i < lines.length) {
        const cur = lines[i].trim();
        if (!cur) {
          i++;
          break;
        }
        if (!isInfoLine(cur) && infoItems.length > 0) break;

        if (isInfoLine(cur)) {
          const icon = INFO_ICONS.find((ic) => cur.startsWith(ic)) || "📍";
          const rest = cur.slice(icon.length).trim();
          i++;
          const valueLines: string[] = [];
          while (i < lines.length) {
            const next = lines[i].trim();
            if (!next || isInfoLine(next) || next.startsWith("Q.")) break;
            valueLines.push(next);
            i++;
          }
          infoItems.push({
            icon,
            label: rest || icon,
            value: valueLines.join("\n"),
          });
        } else {
          break;
        }
      }
      elements.push(
        <div key={elements.length} className="kyu-info-grid">
          {infoItems.map((info, idx) => (
            <div key={idx} className="kyu-info-card">
              <span className="kyu-info-icon">{info.icon}</span>
              <div>
                <div className="kyu-info-label">{info.label}</div>
                {info.value && <div className="kyu-info-value">{info.value}</div>}
              </div>
            </div>
          ))}
        </div>
      );
      continue;
    }

    if (trimmed.startsWith("💡") || trimmed === "핵심" || trimmed === "자연" || trimmed === "전시" || trimmed === "체험") {
      elements.push(
        <p key={elements.length} className="kyu-program-label">
          {trimmed}
        </p>
      );
      i++;
      continue;
    }

    elements.push(<Paragraph key={elements.length} line={trimmed} />);
    i++;
  }

  if (tableBuf.length) flushTable();
  return <>{elements}</>;
}

function Paragraph({ line }: { line: string }) {
  if (!line.trim()) return null;
  return <p className="kyu-paragraph">{line}</p>;
}

function HeroBlock({ text }: { text: string }) {
  const lines = text.split("\n").filter((l) => l.trim());
  const watermarkIdx = lines.findIndex((l) => l.startsWith("©"));
  const heroLines = watermarkIdx >= 0 ? lines.slice(0, watermarkIdx) : lines;
  const watermark = watermarkIdx >= 0 ? lines[watermarkIdx] : null;

  return (
    <div className="kyu-hero">
      <div className="kyu-hero-text">
        {heroLines.map((line, i) => (
          <span key={i} className={i === 0 ? "kyu-hero-year" : i === 1 ? "kyu-hero-title" : "kyu-hero-tagline"}>
            {line}
          </span>
        ))}
      </div>
      {watermark && <p className="kyu-watermark">{watermark}</p>}
    </div>
  );
}

function BlockRenderer({ block, isFirstText }: { block: NaverBlock; isFirstText: boolean }) {
  if (block.type === "divider") {
    return <hr className="kyu-divider" />;
  }

  if (block.type === "quote") {
    const isTip = block.text.includes("💡");
    const isWarn = block.text.includes("⚠️");
    return (
      <blockquote
        className={`kyu-quote ${isTip ? "kyu-quote-tip" : ""} ${isWarn ? "kyu-quote-warn" : ""}`}
      >
        {block.text.split("\n").map((line, i) => (
          <p key={i}>{line}</p>
        ))}
      </blockquote>
    );
  }

  if (block.type === "image") {
    return (
      <figure className="kyu-figure">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={block.url} alt={block.caption || "행사 사진"} className="kyu-image" loading="lazy" />
        {block.caption && <figcaption>{block.caption}</figcaption>}
      </figure>
    );
  }

  if (block.type === "map") {
    return (
      <div className="kyu-map-card">
        <div className="kyu-map-header">📍 {block.address || block.query}</div>
        {block.mapEmbedUrl && (
          <iframe
            src={block.mapEmbedUrl}
            className="kyu-map-embed"
            loading="lazy"
            title={`${block.address || block.query} 지도`}
            referrerPolicy="no-referrer-when-downgrade"
          />
        )}
        {block.naverMapUrl && (
          <a
            href={block.naverMapUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="kyu-map-link"
          >
            네이버 지도에서 보기 →
          </a>
        )}
      </div>
    );
  }

  if (block.type === "text") {
    if (isFirstText) {
      return (
        <>
          <HeroBlock text={block.text} />
        </>
      );
    }
    return <TextBlock text={block.text} />;
  }

  return null;
}

export default function KyunalogDraftPreview({ content, media }: Props) {
  const blocks = parseContentToBlocks(content, media);
  let firstTextDone = false;
  const shownImages = new Set<string>();

  return (
    <article className="kyu-preview">
      <div className="kyu-preview-inner">
        {blocks.map((block, idx) => {
          if (block.type === "image") {
            if (shownImages.has(block.url)) return null;
            shownImages.add(block.url);
          }
          const isFirstText = block.type === "text" && !firstTextDone;
          if (isFirstText) firstTextDone = true;
          return (
            <BlockRenderer key={idx} block={block} isFirstText={isFirstText} />
          );
        })}
      </div>
    </article>
  );
}
