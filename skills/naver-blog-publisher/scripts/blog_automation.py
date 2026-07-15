from __future__ import annotations

import argparse
import html
import json
import os
import re
import sys
import time
from pathlib import Path


ROOT = Path.cwd().resolve()
PROFILE_DIR = ROOT / ".naver-profile"
STORAGE_STATE = ROOT / ".naver-storage.json"
CDP_URL = "http://127.0.0.1:9222"
IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp", ".gif", ".heic"}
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
TOPICS = ("food", "travel", "festival")
SELECT_ALL = "Meta+A" if sys.platform == "darwin" else "Control+A"


def configure_utf8_stdio() -> None:
    for stream in (sys.stdin, sys.stdout, sys.stderr):
        reconfigure = getattr(stream, "reconfigure", None)
        if reconfigure:
            reconfigure(encoding="utf-8", errors="replace")


configure_utf8_stdio()


def read_json(path: Path) -> dict:
    return json.loads(path.read_text(encoding="utf-8"))


def write_json(path: Path, data: dict) -> None:
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def resolve_image(draft_path: Path, value: str) -> Path:
    path = Path(value)
    if not path.is_absolute():
        path = draft_path.parent / path
    return path.resolve()


def looks_like_sensitive_image(path: Path) -> bool:
    name = path.name.casefold()
    return any(marker in name for marker in SENSITIVE_IMAGE_MARKERS)


def validate_draft(draft_path: Path, *, for_publish: bool = False) -> dict:
    data = read_json(draft_path)
    if data.get("visibility") != "private":
        raise ValueError("visibility는 반드시 private이어야 합니다.")
    if data.get("topic") is not None:
        normalize_topic(str(data["topic"]))
    if not isinstance(data.get("blocks"), list):
        raise ValueError("blocks가 필요합니다.")
    if for_publish and not str(data.get("title", "")).strip():
        raise ValueError("발행하려면 title이 필요합니다.")
    if for_publish and not str(data.get("blog_id", "")).strip():
        raise ValueError("발행하려면 blog_id가 필요합니다.")
    if for_publish and not re.fullmatch(r"[A-Za-z0-9_-]+", str(data["blog_id"]).strip()):
        raise ValueError("blog_id 형식이 올바르지 않습니다.")
    if for_publish and data.get("missing_facts"):
        raise ValueError("확인하지 못한 사실이 남아 있어 발행을 중단합니다. 답을 받거나 글에서 제외하세요.")
    if for_publish and not any(
        isinstance(block, dict) and block.get("type") == "text" and str(block.get("text", "")).strip()
        for block in data["blocks"]
    ):
        raise ValueError("발행하려면 본문 text 블록이 하나 이상 필요합니다.")

    for index, block in enumerate(data["blocks"], start=1):
        if not isinstance(block, dict):
            raise ValueError(f"{index}번 블록이 객체가 아닙니다.")
        block_type = block.get("type")
        if block_type == "text":
            if not str(block.get("text", "")).strip():
                raise ValueError(f"{index}번 text 블록이 비어 있습니다.")
        elif block_type == "image":
            value = str(block.get("path", "")).strip()
            if not value:
                raise ValueError(f"{index}번 image 블록에 path가 없습니다.")
            image_path = resolve_image(draft_path, value)
            if not image_path.is_file():
                raise ValueError(f"이미지 파일을 찾을 수 없습니다: {value}")
            if for_publish and looks_like_sensitive_image(image_path) and block.get("privacy_reviewed") is not True:
                raise ValueError(
                    f"영수증·스캔 추정 이미지는 개인정보 확인 후 privacy_reviewed=true가 필요합니다: {value}"
                )
        elif block_type == "map":
            if not str(block.get("query", "")).strip():
                raise ValueError(f"{index}번 map 블록에 query가 없습니다.")
        else:
            raise ValueError(f"지원하지 않는 블록 형식입니다: {block_type}")
    return data


def normalize_topic(topic: str | None) -> str:
    value = (topic or "food").strip().lower()
    aliases = {
        "맛집": "food",
        "음식": "food",
        "restaurant": "food",
        "여행": "travel",
        "trip": "travel",
        "축제": "festival",
        "행사": "festival",
        "event": "festival",
    }
    value = aliases.get(value, value)
    if value not in TOPICS:
        raise ValueError(f"topic은 {', '.join(TOPICS)} 중 하나여야 합니다. 받은 값: {topic}")
    return value


def prepare(source_dir: Path, topic: str = "food") -> Path:
    source_dir = source_dir.resolve()
    if not source_dir.is_dir():
        raise ValueError(f"입력 폴더를 찾을 수 없습니다: {source_dir}")
    topic = normalize_topic(topic)

    images = sorted(
        path for path in source_dir.rglob("*")
        if path.is_file() and path.suffix.lower() in IMAGE_EXTENSIONS
    )
    if not images:
        raise ValueError("입력 폴더에 사진이 없습니다.")

    output_dir = ROOT / "output" / source_dir.name
    output_dir.mkdir(parents=True, exist_ok=True)
    draft_path = output_dir / "draft.json"
    if draft_path.exists():
        raise ValueError(f"기존 초안을 덮어쓰지 않습니다: {draft_path}")

    blocks = []
    for image in images:
        try:
            value = Path(os.path.relpath(image, draft_path.parent)).as_posix()
        except ValueError:
            value = str(image)
        block = {"type": "image", "path": value, "caption": ""}
        if looks_like_sensitive_image(image):
            block["privacy_reviewed"] = False
        blocks.append(block)

    note_path = source_dir / "note.txt"
    data = {
        "version": 1,
        "topic": topic,
        "blog_id": "",
        "title": "",
        "visibility": "private",
        "tags": [],
        "source_dir": str(source_dir),
        "source_note": note_path.read_text(encoding="utf-8").strip() if note_path.is_file() else "",
        "blocks": blocks,
        "missing_facts": [],
    }
    write_json(draft_path, data)
    return draft_path


def preview(draft_path: Path) -> Path:
    draft_path = draft_path.resolve()
    data = validate_draft(draft_path)
    parts = []
    for block in data["blocks"]:
        if block["type"] == "text":
            paragraphs = "".join(
                f"<p>{html.escape(line)}</p>"
                for line in str(block["text"]).splitlines()
                if line.strip()
            )
            parts.append(f'<section class="text">{paragraphs}</section>')
        else:
            if block["type"] == "image":
                image_path = resolve_image(draft_path, block["path"])
                caption = html.escape(str(block.get("caption", "")))
                parts.append(
                    '<figure>'
                    f'<img src="{image_path.as_uri()}" alt="{caption}">'
                    f'<figcaption>{caption}</figcaption>'
                    '</figure>'
                )
            else:
                name = html.escape(str(block.get("name") or block["query"]))
                address = html.escape(str(block.get("address", "")))
                parts.append(f'<section class="map"><strong>📍 {name}</strong><br>{address}</section>')

    tags = " ".join(f"#{html.escape(str(tag).lstrip('#'))}" for tag in data.get("tags", []))
    missing = "".join(f"<li>{html.escape(str(item))}</li>" for item in data.get("missing_facts", []))
    document = f"""<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{html.escape(str(data.get('title') or '블로그 초안'))}</title>
<style>
body {{ margin: 0 auto; padding: 32px 18px 80px; max-width: 720px; color: #222; font-family: Arial, sans-serif; line-height: 1.75; }}
h1 {{ font-size: 26px; line-height: 1.35; }}
section, figure {{ margin: 36px 0; }}
.text {{ text-align: center; }}
p {{ margin: 8px 0; }}
img {{ display: block; width: 100%; height: auto; border-radius: 4px; }}
figcaption {{ margin-top: 8px; color: #777; font-size: 14px; text-align: center; }}
.tags {{ color: #16883e; }}
.missing {{ margin-top: 60px; padding: 18px; background: #fff4d6; }}
.map {{ padding: 22px; border: 1px solid #dfe5e8; border-radius: 4px; text-align: left; }}
</style>
</head>
<body>
<h1>{html.escape(str(data.get('title') or '제목 미작성'))}</h1>
{''.join(parts)}
<p class="tags">{tags}</p>
<aside class="missing"><strong>확인 필요한 정보</strong><ul>{missing}</ul></aside>
</body>
</html>
"""
    output_path = draft_path.with_name("preview.html")
    output_path.write_text(document, encoding="utf-8")
    return output_path


def launch_context(playwright):
    options = {
        "headless": False,
        "viewport": None,
        "slow_mo": 40,
        "args": ["--remote-debugging-address=127.0.0.1", "--remote-debugging-port=9222"],
    }
    try:
        context = playwright.chromium.launch_persistent_context(
            str(PROFILE_DIR), channel="chrome", **options
        )
    except Exception:
        context = playwright.chromium.launch_persistent_context(
            str(PROFILE_DIR), **options
        )
    if STORAGE_STATE.is_file():
        state = read_json(STORAGE_STATE)
        if state.get("cookies"):
            context.add_cookies(state["cookies"])
    return context


def connect_context(playwright):
    try:
        browser = playwright.chromium.connect_over_cdp(CDP_URL, timeout=3000)
    except Exception as exc:
        raise RuntimeError("먼저 'python blog_automation.py login'으로 Chrome을 열어 주세요.") from exc
    if not browser.contexts:
        raise RuntimeError("실행 중인 Chrome에서 브라우저 프로필을 찾지 못했습니다.")
    return browser.contexts[0]


def login() -> None:
    from playwright.sync_api import sync_playwright

    with sync_playwright() as playwright:
        context = launch_context(playwright)
        page = context.pages[0] if context.pages else context.new_page()
        cookie_names = {cookie["name"] for cookie in context.cookies()}
        if not {"NID_AUT", "NID_SES"} <= cookie_names:
            page.goto("https://nid.naver.com/nidlogin.login", wait_until="domcontentloaded")
            while True:
                input("브라우저에서 네이버 로그인을 마친 뒤 Enter를 누르세요: ")
                cookie_names = {cookie["name"] for cookie in context.cookies()}
                if {"NID_AUT", "NID_SES"} <= cookie_names:
                    break
                print("로그인 세션을 확인하지 못했습니다. 열린 창에서 다시 로그인해 주세요.")
        context.storage_state(path=str(STORAGE_STATE))
        print("네이버 로그인 세션을 확인했습니다.")
        print("Playwright 지속 세션이 준비됐습니다. 이 터미널은 그대로 두세요.")
        print("사용 가능 명령: show <draft>, inspect <draft>, inspect-map <draft>, test-map <draft>, publish <draft>, close")
        while True:
            command = input("session> ").strip()
            try:
                if command == "close":
                    break
                if command.startswith("show "):
                    show_preview(Path(command[5:].strip()), context)
                elif command.startswith("test-map "):
                    test_map(Path(command[9:].strip()), context)
                elif command.startswith("inspect-map "):
                    inspect_map(Path(command[12:].strip()), context)
                elif command.startswith("inspect "):
                    inspect_editor(Path(command[8:].strip()), context)
                elif command.startswith("publish "):
                    publish(Path(command[8:].strip()), context)
                elif command:
                    print("알 수 없는 명령입니다.")
            except Exception as exc:
                print(f"오류: {exc}")
        context.close()


def open_browser() -> None:
    """웹 UI용: Chrome을 열어 두고 로그인 세션을 자동 감지·저장한다. 프로세스 종료 전까지 유지."""
    from playwright.sync_api import sync_playwright

    with sync_playwright() as playwright:
        context = launch_context(playwright)
        page = context.pages[0] if context.pages else context.new_page()
        cookie_names = {cookie["name"] for cookie in context.cookies()}
        saved = {"NID_AUT", "NID_SES"} <= cookie_names
        if saved:
            context.storage_state(path=str(STORAGE_STATE))
            print("LOGIN_OK: 기존 네이버 세션을 확인했습니다.", flush=True)
        else:
            page.goto("https://nid.naver.com/nidlogin.login", wait_until="domcontentloaded")
            print("WAIT_LOGIN: 열린 Chrome에서 네이버 로그인을 해주세요.", flush=True)
        print("READY: 발행 요청을 받을 수 있습니다. 이 창을 닫으면 세션이 끊깁니다.", flush=True)
        while True:
            try:
                time.sleep(2)
                if not context.pages:
                    break
                cookie_names = {cookie["name"] for cookie in context.cookies()}
            except Exception:
                break
            if not saved and {"NID_AUT", "NID_SES"} <= cookie_names:
                context.storage_state(path=str(STORAGE_STATE))
                saved = True
                print("LOGIN_OK: 네이버 로그인 세션을 저장했습니다.", flush=True)
        print("CLOSED: 브라우저가 닫혔습니다.", flush=True)


def show_preview(draft_path: Path, context=None) -> None:
    preview_path = preview(draft_path.resolve())
    if context is not None:
        page = context.new_page()
        page.goto(preview_path.as_uri(), wait_until="load")
        print(f"미리보기를 Chrome에 열었습니다: {preview_path}")
        return

    from playwright.sync_api import sync_playwright

    with sync_playwright() as playwright:
        context = connect_context(playwright)
        page = context.new_page()
        page.goto(preview_path.as_uri(), wait_until="load")
        print(f"미리보기를 Chrome에 열었습니다: {preview_path}")


def find_editor_scope(page):
    deadline = time.time() + 20
    while time.time() < deadline:
        for scope in [page, *page.frames]:
            try:
                if scope.locator(".se-title-text").count():
                    return scope
            except Exception:
                pass
        page.wait_for_timeout(300)
    raise RuntimeError("SmartEditor 제목 입력란을 찾지 못했습니다.")


def dismiss_restore_prompt(page) -> None:
    deadline = time.time() + 2
    while time.time() < deadline:
        for scope in [page, *page.frames]:
            popup = scope.locator(".se-popup-alert-confirm").filter(has_text="작성 중인 글이 있습니다")
            if not popup.count() or not popup.first.is_visible():
                continue
            cancel = popup.first.locator("button.se-popup-button-cancel").filter(has_text="취소")
            cancel.click()
            popup.first.wait_for(state="hidden", timeout=5000)
            return
        page.wait_for_timeout(100)


def inspect_editor(draft_path: Path, context) -> None:
    data = validate_draft(draft_path.resolve(), for_publish=True)
    page = context.new_page()
    blog_id = str(data["blog_id"]).strip()
    page.goto(f"https://blog.naver.com/{blog_id}?Redirect=Write&", wait_until="domcontentloaded")
    page.bring_to_front()
    scope = find_editor_scope(page)
    dismiss_restore_prompt(page)
    print(f"SmartEditor 확인: {page.url}")
    selectors = [
        ".se-title-text",
        ".se-text-paragraph",
        '[contenteditable="true"]',
        'button[aria-label*="사진"]',
        'button:has-text("사진")',
        'button[class*="publish_btn"]',
        'button:has-text("발행")',
    ]
    for selector in selectors:
        print(f"{selector}: {scope.locator(selector).count()}")


def inspect_map(draft_path: Path, context) -> None:
    data = validate_draft(draft_path.resolve(), for_publish=True)
    page = context.new_page()
    blog_id = str(data["blog_id"]).strip()
    page.goto(f"https://blog.naver.com/{blog_id}?Redirect=Write&", wait_until="domcontentloaded")
    page.bring_to_front()
    scope = find_editor_scope(page)
    dismiss_restore_prompt(page)
    place_button = visible_first(scope, [
        'button[aria-label*="장소"]',
        'button:has-text("장소")',
        '[role="button"]:has-text("장소")',
    ])
    if place_button is None:
        raise RuntimeError("장소 버튼을 찾지 못했습니다.")
    print(f"장소 버튼: {place_button.evaluate('(element) => element.outerHTML')}")
    place_button.click()
    page.wait_for_timeout(1200)
    query = next(
        (str(block["query"]).strip() for block in data["blocks"] if block.get("type") == "map"),
        "우장회관 화곡본동점",
    )
    search = scope.locator('input[placeholder="장소명을 입력하세요."]')
    if not search.count():
        raise RuntimeError("장소 검색창을 찾지 못했습니다.")
    search.fill(query)
    page.wait_for_timeout(1800)
    result = scope.get_by_text(query, exact=True)
    if result.count():
        node = result.first
        for level in range(5):
            markup = node.evaluate("(element) => element.outerHTML")
            print(f"RESULT LEVEL {level}", markup[:4000])
            node = node.locator("xpath=..")
        result.first.locator("xpath=ancestor::li[@role='option'][1]").click()
        page.wait_for_timeout(1800)
        matches = scope.get_by_text(query, exact=False)
        print(f"AFTER SUGGESTION MATCHES: {matches.count()}")
        for index in range(min(matches.count(), 10)):
            node = matches.nth(index)
            print("AFTER RESULT", node.evaluate("(element) => element.outerHTML")[:4000])
        if matches.count():
            node = matches.first
            for level in range(6):
                print(f"AFTER LEVEL {level}", node.evaluate("(element) => element.outerHTML")[:6000])
                node = node.locator("xpath=..")
            card = matches.first.locator("xpath=ancestor::li[contains(@class, 'se-place-map-search-result-item')][1]")
            card.locator("a.se-place-map-search-result-link").click()
            page.wait_for_timeout(300)
            card.hover()
            add_button = card.locator("button.se-place-add-button")
            if add_button.count():
                add_button.click()
                page.wait_for_timeout(700)
                for index in range(scope.locator("button").count()):
                    button = scope.locator("button").nth(index)
                    text = button.inner_text().strip()
                    if text in {"확인", "추가", "취소"}:
                        print("AFTER ADD BUTTON", button.evaluate("(element) => element.outerHTML"))
    confirm = scope.get_by_text("확인", exact=True)
    if confirm.count():
        print("CONFIRM", confirm.first.evaluate("(element) => element.outerHTML"))
    for frame_index, frame in enumerate(page.frames):
        print(f"장소 화면 FRAME {frame_index}: {frame.url}")
        inputs = frame.locator("input")
        for index in range(min(inputs.count(), 20)):
            item = inputs.nth(index)
            print("INPUT", {
                "id": item.get_attribute("id"),
                "class": item.get_attribute("class"),
                "placeholder": item.get_attribute("placeholder"),
                "aria-label": item.get_attribute("aria-label"),
            })
        button_texts = [text.strip().replace("\n", " ") for text in frame.locator("button").all_inner_texts()]
        print("BUTTONS", [text for text in button_texts if text][:50])
        try:
            lines = [line.strip() for line in frame.locator("body").inner_text().splitlines() if line.strip()]
            print("PLACE TEXT", [line for line in lines if re.search(r"우장|초록마을|추가|확인", line)][:50])
        except Exception:
            pass


def visible_first(scope, selectors: list[str]):
    for selector in selectors:
        locator = scope.locator(selector)
        for index in range(locator.count()):
            candidate = locator.nth(index)
            if candidate.is_visible():
                return candidate
    return None


def type_visible(page, text: str, delay_ms: int = 10) -> None:
    for character in text:
        page.keyboard.insert_text(character)
        page.wait_for_timeout(delay_ms)


def insert_image(page, scope, image_path: Path) -> None:
    photo_button = visible_first(scope, [
        'button[aria-label*="사진"]',
        'button:has-text("사진")',
        '[role="button"]:has-text("사진")',
    ])
    if photo_button is None:
        raise RuntimeError("사진 추가 버튼을 찾지 못했습니다.")

    images = scope.locator(".se-image-resource, .se-module-image img")
    before = images.count()
    try:
        with page.expect_file_chooser(timeout=3000) as chooser_info:
            photo_button.click()
        chooser_info.value.set_files(str(image_path))
    except Exception as exc:
        file_inputs = scope.locator('input[type="file"][accept*="image"], input[type="file"]')
        if not file_inputs.count():
            raise RuntimeError(f"사진 파일 선택 창을 열지 못했습니다: {image_path.name}") from exc
        file_inputs.last.set_input_files(str(image_path))

    deadline = time.time() + 30
    while time.time() < deadline:
        if images.count() > before:
            source = images.last.get_attribute("src") or ""
            if source.startswith("http"):
                page.wait_for_timeout(500)
                page.keyboard.press("Enter")
                return
        page.wait_for_timeout(300)
    raise RuntimeError(f"사진 업로드 완료를 확인하지 못했습니다: {image_path.name}")


def insert_map(page, scope, block: dict) -> None:
    query = str(block["query"]).strip()
    name = str(block.get("name") or query).strip()
    address = str(block.get("address", "")).strip()
    components = scope.locator(".se-component")
    before = components.count()

    place_button = visible_first(scope, [
        "button.se-map-toolbar-button",
        'button[aria-label*="장소"]',
        'button:has-text("장소")',
    ])
    if place_button is None:
        raise RuntimeError("장소 버튼을 찾지 못했습니다.")
    place_button.click()
    page.wait_for_timeout(600)

    search = scope.locator('input[placeholder="장소명을 입력하세요."]')
    search.wait_for(state="visible", timeout=5000)
    search.click()
    search.fill("")
    type_visible(page, query, delay_ms=45)
    page.wait_for_timeout(700)

    suggestion = scope.locator('li[role="option"]').filter(has_text=query).first
    suggestion.wait_for(state="visible", timeout=5000)
    suggestion.click()
    page.wait_for_timeout(700)

    cards = scope.locator("li.se-place-map-search-result-item")
    chosen = None
    deadline = time.time() + 8
    while time.time() < deadline and chosen is None:
        for index in range(cards.count()):
            card = cards.nth(index)
            text = card.inner_text()
            normalized_text = text.replace("서울특별시", "서울")
            normalized_address = address.replace("서울특별시", "서울")
            if name in text and (not address or normalized_address in normalized_text):
                chosen = card
                break
        if chosen is None:
            page.wait_for_timeout(200)
    if chosen is None:
        raise RuntimeError(f"일치하는 장소 검색 결과를 찾지 못했습니다: {name}")

    chosen.locator("a.se-place-map-search-result-link").click()
    page.wait_for_timeout(500)
    chosen.hover()
    page.wait_for_timeout(400)
    add_button = chosen.locator("button.se-place-add-button")
    add_button.wait_for(state="visible", timeout=5000)
    add_button.click()
    page.wait_for_timeout(700)

    confirm = scope.locator("button.se-popup-button-confirm")
    confirm.wait_for(state="visible", timeout=5000)
    deadline = time.time() + 5
    while time.time() < deadline and not confirm.is_enabled():
        page.wait_for_timeout(200)
    if not confirm.is_enabled():
        raise RuntimeError("장소 확인 버튼이 활성화되지 않았습니다.")
    page.wait_for_timeout(500)
    confirm.click()

    deadline = time.time() + 10
    while time.time() < deadline:
        map_name = scope.get_by_text(name, exact=True)
        inserted_by_name = any(
            map_name.nth(index).is_visible()
            and map_name.nth(index).locator("xpath=ancestor::*[contains(@class, 'se-component')][1]").count()
            for index in range(map_name.count())
        )
        if components.count() > before or inserted_by_name:
            page.keyboard.press("Enter")
            return
        page.wait_for_timeout(200)
    raise RuntimeError("지도 컴포넌트가 본문에 삽입됐는지 확인하지 못했습니다.")


def test_map(draft_path: Path, context) -> None:
    data = validate_draft(draft_path.resolve(), for_publish=True)
    block = next((item for item in data["blocks"] if item.get("type") == "map"), None)
    if block is None:
        raise RuntimeError("초안에 map 블록이 없습니다.")
    page = context.new_page()
    blog_id = str(data["blog_id"]).strip()
    page.goto(f"https://blog.naver.com/{blog_id}?Redirect=Write&", wait_until="domcontentloaded")
    page.bring_to_front()
    scope = find_editor_scope(page)
    dismiss_restore_prompt(page)
    body = visible_first(scope, [".se-component.se-text .se-text-paragraph"])
    if body is None:
        raise RuntimeError("본문 입력란을 찾지 못했습니다.")
    body.click()
    insert_map(page, scope, block)
    print(f"지도 삽입 확인: {block.get('name') or block['query']}")


def verify_private(scope) -> None:
    private_input = scope.locator("#open_private")
    private_label = scope.locator("label[for='open_private']")
    if private_input.count() and private_label.count():
        private_label.click()
        if private_input.is_checked():
            return

    private_text = visible_first(scope, [
        'label:has-text("비공개")',
        '[role="radio"]:has-text("비공개")',
    ])
    if private_text is None:
        raise RuntimeError("비공개 선택 항목을 찾지 못해 발행을 중단했습니다.")
    private_text.click()

    verified = False
    try:
        verified = private_text.get_attribute("aria-checked") == "true"
    except Exception:
        pass
    if not verified:
        try:
            verified = private_text.locator("input[type=radio]").is_checked()
        except Exception:
            pass
    if not verified:
        try:
            parent = private_text.locator("xpath=ancestor-or-self::*[self::label or @role='radio'][1]")
            verified = parent.get_attribute("aria-checked") == "true" or parent.locator("input[type=radio]").is_checked()
        except Exception:
            pass
    if not verified:
        raise RuntimeError("비공개 선택 상태를 확인하지 못해 발행을 중단했습니다.")


def publish(draft_path: Path, context=None) -> None:
    draft_path = draft_path.resolve()
    data = validate_draft(draft_path, for_publish=True)
    if context is None:
        from playwright.sync_api import sync_playwright

        with sync_playwright() as playwright:
            publish(draft_path, connect_context(playwright))
        return

    blog_id = str(data["blog_id"]).strip()
    for candidate in list(context.pages):
        if "Redirect=Write" in candidate.url:
            candidate.close()
    page = context.new_page()
    page.goto(
        f"https://blog.naver.com/{blog_id}?Redirect=Write&",
        wait_until="domcontentloaded",
        timeout=60000,
    )
    page.bring_to_front()
    scope = find_editor_scope(page)
    dismiss_restore_prompt(page)

    title = visible_first(scope, [".se-title-text", '[contenteditable="true"][data-placeholder*="제목"]'])
    if title is None:
        raise RuntimeError("제목 입력란을 찾지 못했습니다.")
    title.click()
    page.keyboard.press(SELECT_ALL)
    page.keyboard.press("Backspace")
    type_visible(page, str(data["title"]).strip())
    page.wait_for_timeout(500)

    body = visible_first(scope, [
        ".se-component.se-text .se-text-paragraph",
        '.se-text-paragraph[contenteditable="true"]',
    ])
    if body is None:
        raise RuntimeError("본문 입력란을 찾지 못했습니다.")
    body.click()
    page.keyboard.press(SELECT_ALL)
    page.keyboard.press("Backspace")

    for index, block in enumerate(data["blocks"], start=1):
        print(f"본문 입력 {index}/{len(data['blocks'])}: {block['type']}")
        if block["type"] == "text":
            type_visible(page, str(block["text"]).strip())
            page.keyboard.press("Enter")
            page.keyboard.press("Enter")
            page.wait_for_timeout(500)
        elif block["type"] == "image":
            insert_image(page, scope, resolve_image(draft_path, block["path"]))
            caption = str(block.get("caption", "")).strip()
            if caption:
                type_visible(page, caption)
                page.keyboard.press("Enter")
                page.wait_for_timeout(500)
        else:
            insert_map(page, scope, block)

    tags = [str(tag).strip().lstrip("#") for tag in data.get("tags", []) if str(tag).strip()]
    if tags:
        type_visible(page, " ".join(f"#{tag}" for tag in tags))

    open_publish = visible_first(scope, [
        'button[class*="publish_btn"]',
        'button:has-text("발행")',
    ])
    if open_publish is None:
        raise RuntimeError("발행 설정 버튼을 찾지 못했습니다.")
    open_publish.click()
    page.wait_for_timeout(500)
    verify_private(scope)

    confirm = visible_first(scope, ['button[class*="confirm_btn"]'])
    if confirm is None:
        raise RuntimeError("최종 발행 버튼을 찾지 못했습니다.")
    confirm.click()
    try:
        page.wait_for_url(re.compile(rf"(PostView|logNo=|/{re.escape(blog_id)}/\d+)"), timeout=15000)
    except Exception as exc:
        raise RuntimeError("최종 클릭 후 발행된 글 화면으로 전환되지 않았습니다.") from exc
    print(f"비공개 발행 완료: {page.url}")


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="AutoBlog 네이버 블로그 자동화 (맛집·여행·축제)")
    subparsers = parser.add_subparsers(dest="command", required=True)
    prepare_parser = subparsers.add_parser("prepare", help="입력 사진으로 draft.json 틀 생성")
    prepare_parser.add_argument("source_dir", type=Path)
    prepare_parser.add_argument(
        "--topic",
        default="food",
        help="주제: food|travel|festival (또는 맛집|여행|축제)",
    )
    preview_parser = subparsers.add_parser("preview", help="draft.json 로컬 미리보기 생성")
    preview_parser.add_argument("draft", type=Path)
    subparsers.add_parser("login", help="네이버 최초 수동 로그인")
    subparsers.add_parser("open", help="웹 UI용: Chrome 열고 로그인 자동 감지 (비대화형)")
    show_parser = subparsers.add_parser("show", help="열린 Chrome에서 미리보기 표시")
    show_parser.add_argument("draft", type=Path)
    publish_parser = subparsers.add_parser("publish", help="SmartEditor에서 비공개 발행")
    publish_parser.add_argument("draft", type=Path)
    return parser


def main() -> int:
    args = build_parser().parse_args()
    try:
        if args.command == "prepare":
            print(prepare(args.source_dir, args.topic))
        elif args.command == "preview":
            print(preview(args.draft))
        elif args.command == "login":
            login()
        elif args.command == "open":
            open_browser()
        elif args.command == "show":
            show_preview(args.draft)
        elif args.command == "publish":
            publish(args.draft)
        return 0
    except (ValueError, RuntimeError, json.JSONDecodeError) as exc:
        print(f"오류: {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
