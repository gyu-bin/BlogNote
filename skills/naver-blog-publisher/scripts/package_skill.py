from __future__ import annotations

import argparse
import hashlib
import os
import re
import stat
import sys
import zipfile
from pathlib import Path, PurePosixPath


SKILL_ROOT = Path(__file__).resolve().parent.parent
ALLOWED_FILES = (
    "SKILL.md",
    "agents/openai.yaml",
    "scripts/blog_automation.py",
    "scripts/lint_draft.py",
    "scripts/package_skill.py",
    "scripts/requirements.txt",
    "references/usage.md",
    "references/writing-style.md",
    "references/draft-schema.md",
    "references/editor-contract.md",
    "references/topics/food.md",
    "references/topics/travel.md",
    "references/topics/festival.md",
    "references/howto-lilys.md",
    "scripts/run.sh",
)
FORBIDDEN_RUNTIME_NAMES = (
    ".naver-profile",
    ".naver-storage.json",
    ".naver-blog-style.json",
    "input",
    "output",
)
SECRET_PATTERNS = (
    re.compile(r"sk-[A-Za-z0-9_-]{20,}"),
    re.compile(r"gh[pousr]_[A-Za-z0-9]{20,}"),
    re.compile(r"AKIA[0-9A-Z]{16}"),
    re.compile(r"-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----"),
    re.compile(r"(?i)(?:api[_-]?key|client[_-]?secret|password)\s*[:=]\s*['\"][^'\"]{8,}['\"]"),
    re.compile(r"(?i)[A-Z]:\\Users\\[^\\\s'\"]+\\"),
)


def configure_utf8_stdio() -> None:
    for stream in (sys.stdin, sys.stdout, sys.stderr):
        reconfigure = getattr(stream, "reconfigure", None)
        if reconfigure:
            reconfigure(encoding="utf-8", errors="replace")


configure_utf8_stdio()


def is_link_or_reparse(path: Path) -> bool:
    if path.is_symlink():
        return True
    attributes = getattr(path.lstat(), "st_file_attributes", 0)
    return bool(attributes & getattr(stat, "FILE_ATTRIBUTE_REPARSE_POINT", 0))


def validate_sources() -> list[tuple[str, Path, bytes]]:
    root = SKILL_ROOT.resolve(strict=True)

    for parent in (root, root / "scripts"):
        for name in FORBIDDEN_RUNTIME_NAMES:
            candidate = parent / name
            if candidate.exists():
                raise ValueError(f"스킬 폴더에 배포 금지 자료가 있습니다: {candidate}")

    home = str(Path.home()).casefold()
    username = (os.environ.get("USERNAME") or Path.home().name).casefold()
    prepared: list[tuple[str, Path, bytes]] = []
    for relative in ALLOWED_FILES:
        archive_name = PurePosixPath(relative).as_posix()
        path = root / Path(relative)
        if not path.is_file():
            raise ValueError(f"필수 파일이 없습니다: {relative}")
        if is_link_or_reparse(path):
            raise ValueError(f"링크·리파스 포인트는 패키징하지 않습니다: {relative}")
        resolved = path.resolve(strict=True)
        if root not in resolved.parents:
            raise ValueError(f"스킬 폴더 밖 파일은 패키징하지 않습니다: {relative}")

        content = path.read_bytes()
        text = content.decode("utf-8")
        folded = text.casefold()
        if home and home in folded:
            raise ValueError(f"사용자 홈 절대경로가 들어 있습니다: {relative}")
        if username and len(username) >= 4 and username in folded:
            raise ValueError(f"Windows 사용자명이 들어 있습니다: {relative}")
        for pattern in SECRET_PATTERNS:
            if pattern.search(text):
                raise ValueError(f"비밀 또는 개인 경로 패턴이 탐지됐습니다: {relative}")
        prepared.append((archive_name, path, content))
    return prepared


def build_package(output: Path) -> tuple[str, list[str]]:
    files = validate_sources()
    output = output.resolve()
    root = SKILL_ROOT.resolve()
    if output == root or root in output.parents:
        raise ValueError("ZIP은 스킬 폴더 밖에 만들어야 합니다.")
    if output.exists():
        raise ValueError(f"기존 파일을 덮어쓰지 않습니다: {output}")
    output.parent.mkdir(parents=True, exist_ok=True)

    expected = sorted(name for name, _, _ in files)
    with zipfile.ZipFile(output, "w") as archive:
        for name, _, content in sorted(files):
            info = zipfile.ZipInfo(name, date_time=(1980, 1, 1, 0, 0, 0))
            info.compress_type = zipfile.ZIP_DEFLATED
            info.external_attr = 0o644 << 16
            archive.writestr(info, content)

    with zipfile.ZipFile(output) as archive:
        actual = sorted(archive.namelist())
        if actual != expected:
            raise ValueError("생성된 ZIP 파일 목록이 allowlist와 다릅니다.")
        for info in archive.infolist():
            if info.is_dir() or info.filename.startswith("/") or ".." in PurePosixPath(info.filename).parts:
                raise ValueError(f"안전하지 않은 ZIP 경로입니다: {info.filename}")

    digest = hashlib.sha256(output.read_bytes()).hexdigest()
    return digest, expected


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="개인정보를 제외한 네이버 블로그 스킬 ZIP 생성")
    parser.add_argument("output", type=Path)
    return parser


def main() -> int:
    args = build_parser().parse_args()
    try:
        digest, names = build_package(args.output)
    except (OSError, UnicodeDecodeError, ValueError, zipfile.BadZipFile) as exc:
        print(f"패키징 중단: {exc}", file=sys.stderr)
        return 2
    print("포함 파일:")
    for name in names:
        print(f"- {name}")
    print(f"SHA-256: {digest}")
    print(f"완료: {args.output.resolve()}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
