#!/usr/bin/env bash
# AutoBlog 루트에서 npm run publisher:* 로 호출.
# 예: ./skills/naver-blog-publisher/scripts/run.sh prepare ./input/폴더 food
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
SKILL_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
REPO_ROOT="$(cd "$SKILL_ROOT/../.." && pwd)"
VISITS_DIR="$REPO_ROOT/visits"
VENV_DIR="$SKILL_ROOT/.venv"

cmd="${1:-}"
shift || true

if [[ -z "$cmd" ]]; then
  echo "usage: run.sh <prepare|lint|preview|login|publish|show|deps> ..." >&2
  exit 1
fi

ensure_venv() {
  if [[ ! -x "$VENV_DIR/bin/python" ]]; then
    echo "가상환경 생성: $VENV_DIR"
    python3 -m venv "$VENV_DIR"
  fi
  # shellcheck disable=SC1091
  source "$VENV_DIR/bin/activate"
  PYTHON="$VENV_DIR/bin/python"
}

cd "$VISITS_DIR"

case "$cmd" in
  deps)
    ensure_venv
    "$PYTHON" -m pip install --upgrade pip
    "$PYTHON" -m pip install -r "$SKILL_ROOT/scripts/requirements.txt"
    "$PYTHON" -m playwright install chromium
    echo "완료: $VENV_DIR 에 playwright 설치됨"
    ;;
  prepare)
    ensure_venv
    source_dir="${1:?source dir required}"
    topic="${2:-food}"
    "$PYTHON" "$SKILL_ROOT/scripts/blog_automation.py" prepare "$source_dir" --topic "$topic"
    ;;
  lint)
    ensure_venv
    "$PYTHON" "$SKILL_ROOT/scripts/lint_draft.py" "${1:?draft path required}"
    ;;
  preview|show|publish)
    ensure_venv
    "$PYTHON" "$SKILL_ROOT/scripts/blog_automation.py" "$cmd" "${1:?draft path required}"
    ;;
  login)
    ensure_venv
    "$PYTHON" "$SKILL_ROOT/scripts/blog_automation.py" login
    ;;
  open)
    ensure_venv
    "$PYTHON" "$SKILL_ROOT/scripts/blog_automation.py" open
    ;;
  *)
    echo "unknown command: $cmd" >&2
    exit 1
    ;;
esac
