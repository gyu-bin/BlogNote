from __future__ import annotations

import argparse
import json
import re
import sys
from collections import Counter
from pathlib import Path


STOCK_PHRASES = (
    "사진과 영수증을 기준으로",
    "정리한 방문 기록",
    "참고할 수 있는 기록",
    "확인할 수 있었다",
    "오늘 소개해드릴 곳은",
    "총평을 해보자면",
    "도움이 되셨길 바랍니다",
    "정리해 보았습니다",
    "가볼 만한 곳",
    "꿀팁 공유",
)
SENSITIVE_IMAGE_MARKERS = (
    "receipt",
    "scan",
    "영수증",
    "전표",
    "ticket",
    "boarding",
    "passport",
    "여권",
    "탑승권",
    "입장권",
    "티켓",
)
CURRENT_PLACE_TERMS = ("영업시간", "주차", "웨이팅", "대기", "휴무", "예약", "개장", "폐장", "운영시간")
TOPICS = ("food", "travel", "festival")


def configure_utf8_stdio() -> None:
    for stream in (sys.stdin, sys.stdout, sys.stderr):
        reconfigure = getattr(stream, "reconfigure", None)
        if reconfigure:
            reconfigure(encoding="utf-8", errors="replace")


configure_utf8_stdio()


def load_draft(path: Path) -> dict:
    data = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(data, dict):
        raise ValueError("draft.json 최상위 값은 객체여야 합니다.")
    return data


def lint_draft(path: Path) -> tuple[list[str], list[str]]:
    data = load_draft(path)
    blockers: list[str] = []
    warnings: list[str] = []

    if data.get("visibility") != "private":
        blockers.append("visibility는 반드시 private이어야 합니다.")

    topic = data.get("topic")
    if topic is not None and topic not in TOPICS:
        blockers.append(f"topic은 {', '.join(TOPICS)} 중 하나여야 합니다.")

    missing = data.get("missing_facts", [])
    if not isinstance(missing, list):
        blockers.append("missing_facts는 배열이어야 합니다.")
    elif missing:
        blockers.append("확인하지 못한 사실이 남았습니다: " + ", ".join(map(str, missing)))

    title = str(data.get("title", "")).strip()
    if not title:
        blockers.append("title이 비어 있습니다.")
    elif len(title) > 40:
        warnings.append(f"제목이 {len(title)}자로 깁니다. 정확한 핵심만 남길지 확인하세요.")

    title_tokens = re.findall(r"[가-힣A-Za-z0-9]{2,}", title.casefold())
    repeated_title_tokens = sorted(token for token, count in Counter(title_tokens).items() if count > 1)
    if repeated_title_tokens:
        warnings.append("제목에 같은 단어가 반복됩니다: " + ", ".join(repeated_title_tokens))

    blocks = data.get("blocks")
    if not isinstance(blocks, list) or not blocks:
        blockers.append("blocks가 없거나 비어 있습니다.")
        blocks = []

    texts: list[str] = []
    line_counts: list[int] = []
    for index, block in enumerate(blocks, start=1):
        if not isinstance(block, dict):
            blockers.append(f"{index}번 블록이 객체가 아닙니다.")
            continue
        block_type = block.get("type")
        if block_type == "text":
            text = str(block.get("text", "")).strip()
            if not text:
                blockers.append(f"{index}번 text 블록이 비어 있습니다.")
                continue
            texts.append(text)
            line_counts.append(len([line for line in text.splitlines() if line.strip()]))
        elif block_type == "image":
            value = str(block.get("path", "")).strip()
            if not value:
                blockers.append(f"{index}번 image 블록에 path가 없습니다.")
                continue
            name = Path(value).name.casefold()
            if any(marker in name for marker in SENSITIVE_IMAGE_MARKERS) and block.get("privacy_reviewed") is not True:
                blockers.append(
                    f"{index}번 영수증·티켓·스캔 추정 이미지는 개인정보 확인 후 privacy_reviewed=true가 필요합니다: {value}"
                )
        elif block_type == "map":
            if not str(block.get("query", "")).strip():
                blockers.append(f"{index}번 map 블록에 query가 없습니다.")
        else:
            blockers.append(f"{index}번 블록 형식은 지원하지 않습니다: {block_type}")

    body = "\n".join(texts)
    if not texts:
        blockers.append("본문 text 블록이 하나 이상 필요합니다.")
    for phrase in STOCK_PHRASES:
        count = body.count(phrase)
        if count:
            warnings.append(f"AI 정형 문구 후보 `{phrase}`가 {count}회 있습니다.")

    if len(line_counts) >= 5 and len(set(line_counts)) <= 2 and max(line_counts) - min(line_counts) <= 1:
        warnings.append("텍스트 블록의 줄 수가 거의 같습니다. 소제목·문단 리듬이 기계적으로 보이지 않는지 확인하세요.")

    sentences = [item.strip() for item in re.split(r"[.!?]\s+|\n+", body) if item.strip()]
    endings = Counter()
    for sentence in sentences:
        for ending in ("했다", "였다", "있었다", "같았다", "느꼈다", "보였다", "좋았다", "맞았다"):
            if sentence.endswith(ending):
                endings[ending] += 1
                break
    repeated_endings = [ending for ending, count in endings.items() if count >= 3]
    if repeated_endings:
        warnings.append("같은 문장 끝맺음이 반복됩니다: " + ", ".join(sorted(repeated_endings)))

    sources = data.get("sources", [])
    has_naver_place = isinstance(sources, list) and any(
        isinstance(source, dict)
        and source.get("type") == "naver_place"
        and str(source.get("url", "")).startswith("https://")
        and str(source.get("checked_at", "")).strip()
        for source in sources
    )
    if any(term in body for term in CURRENT_PLACE_TERMS) and not has_naver_place:
        warnings.append("영업시간·주차·웨이팅 등 현재 정보가 있지만 확인 날짜가 있는 네이버 플레이스 출처가 없습니다.")

    if len(texts) > 8:
        warnings.append(f"텍스트 블록이 {len(texts)}개입니다. 사진마다 소제목을 붙였는지 확인하세요.")

    return blockers, warnings


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="네이버 맛집·여행·축제 글의 사실·개인정보·AI 정형 문구 검사")
    parser.add_argument("draft", type=Path)
    return parser


def main() -> int:
    args = build_parser().parse_args()
    try:
        blockers, warnings = lint_draft(args.draft.resolve())
    except (OSError, ValueError, json.JSONDecodeError) as exc:
        print(f"BLOCK: 초안을 읽지 못했습니다: {exc}", file=sys.stderr)
        return 2

    for message in blockers:
        print(f"BLOCK: {message}")
    for message in warnings:
        print(f"WARN: {message}")
    print(f"결과: BLOCK={len(blockers)} WARN={len(warnings)}")
    return 2 if blockers else 0


if __name__ == "__main__":
    raise SystemExit(main())
