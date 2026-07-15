# 사용법 (AutoBlog)

비개발자용 “말로 시켜 쓰기” 흐름은 [howto-lilys.md](./howto-lilys.md)를 먼저 본다.

## 1. 설치 (최초 1회)

Python 3.10+ 와 Chrome이 필요하다. macOS Homebrew Python은 시스템 pip가 막혀 있으므로 **venv를 자동 생성**하는 명령을 쓴다.

```bash
npm run publisher:deps
```

내부적으로 `skills/naver-blog-publisher/.venv`를 만들고 Playwright를 설치한다.  
시스템 전역 `pip install`은 쓰지 않는다 (`externally-managed-environment` 방지).

외부 AI/OCR/네이버 API 키는 필요 없다. 로그인은 열린 Chrome에서 사용자가 직접 한다.

Cursor는 `.cursor/skills/naver-blog-publisher` → `skills/naver-blog-publisher` 심볼릭 링크로 이 스킬을 읽는다.

## 2. 작업 폴더

게시마다 `visits/`를 작업 루트로 쓴다. 자동화 명령은 **반드시 이 폴더에서** 실행한다.

```text
AutoBlog/
  visits/
    .gitignore
    .naver-blog-style.json      # 선택(동의 후 저장)
    input/
      2026-07-방문명/
        photos/                 # 또는 폴더 직하 이미지
        note.txt                # 선택: 경험 메모
    output/
      2026-07-방문명/
        draft.json
        preview.html
    .naver-profile/             # 로그인 프로필(로컬만)
    .naver-storage.json
```

`.gitignore`에는 사진·세션·스타일·산출물을 넣는다(레포 `visits/.gitignore` 참고).

## 3. Cursor에서 시작

```text
$naver-blog-publisher 맛집(또는 여행/축제) 글로 이 사진 폴더 써서 비공개 발행까지 해줘.
경로: visits/input/2026-07-방문명
```

첫 사용이면 본인 글 링크 2~5개 또는 TXT/MD, 없으면 짧은 말투 질문을 한다. 답을 받기 전에는 초안을 쓰지 않는다.

## 4. 초안 틀 만들기

`visits/`에서:

```bash
SkillRoot="../skills/naver-blog-publisher"

# 맛집
python3 "$SkillRoot/scripts/blog_automation.py" prepare "./input/2026-07-방문명" --topic food

# 여행
python3 "$SkillRoot/scripts/blog_automation.py" prepare "./input/2026-07-제주2박" --topic travel

# 축제
python3 "$SkillRoot/scripts/blog_automation.py" prepare "./input/2026-07-진주남강유등" --topic festival
```

생성된 `output/.../draft.json`을 사진 분석과 사용자 답변으로 채운다. 영수증·티켓 추정 파일명은 `privacy_reviewed: false`라 그대로는 발행되지 않는다.

`blog_id`는 사용자 확인 또는 AutoBlog `.env.local`의 `NEXT_PUBLIC_NAVER_BLOG_ID`만 사용한다.

## 5. 검사와 미리보기

```bash
SkillRoot="../skills/naver-blog-publisher"
python3 "$SkillRoot/scripts/lint_draft.py" "./output/2026-07-방문명/draft.json"
python3 "$SkillRoot/scripts/blog_automation.py" preview "./output/2026-07-방문명/draft.json"
```

`missing_facts`가 남거나 개인정보 미검토 이미지가 있으면 발행을 중단한다.

## 6. 로그인과 비공개 발행

```bash
SkillRoot="../skills/naver-blog-publisher"
python3 "$SkillRoot/scripts/blog_automation.py" login
```

Chrome에서 로그인한 뒤 Enter. 같은 `session>`에서:

```text
show ./output/2026-07-방문명/draft.json
publish ./output/2026-07-방문명/draft.json
```

비공개 글 URL로 전환되는지까지 확인한다. `close`는 사용자가 허용할 때만.

## 7. npm 단축 명령 (AutoBlog 루트)

```bash
npm run publisher:deps                          # 의존성
npm run publisher:prepare -- ./input/폴더 food  # visits에서 상대경로로 쓸 것
npm run publisher:lint -- ./output/폴더/draft.json
npm run publisher:preview -- ./output/폴더/draft.json
npm run publisher:login
```

`prepare`/`lint`/`preview`/`login`은 내부적으로 `visits/`를 cwd로 쓰는 것을 권장한다. 상세는 루트 `README.md`의 「사진·지도 비공개 발행」 절을 본다.

## 8. AutoBlog 웹(축제 초안)과 함께 쓰기

1. 웹 `/events`에서 행사 수집·초안 생성
2. 필요한 문장을 `note.txt` 또는 draft `text` 블록에 옮김
3. 현장 사진을 `input/`에 넣고 `--topic festival`로 prepare
4. 이 스킬로 사진·지도까지 맞춰 비공개 발행

웹 Chrome 확장은 **임시저장**, 이 스킬은 **사진·지도 포함 비공개 발행**이다.
