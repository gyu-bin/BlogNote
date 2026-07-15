# 큐나로그 AutoBlog — 네이버 블로그 AI 초안 생성기

행사 정보를 수집하고 큐나로그 템플릿에 맞춘 네이버 블로그 초안을 만드는 운영 도구입니다.  
추가로 **맛집·여행·축제 방문기**를 사진·지도와 함께 네이버에 **비공개 발행**하는 스킬(`skills/naver-blog-publisher`)을 포함합니다.

## 기술 스택

- Next.js 14 (App Router) + TypeScript + Tailwind CSS
- Supabase (Postgres + Auth)
- Anthropic Claude API / OpenAI
- Playwright (사진·지도 비공개 발행용, 선택)

## 시작하기 (웹 MVP)

### 1. 환경 변수

`.env.local`에 값을 넣습니다.

```
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
ANTHROPIC_API_KEY=
NAVER_SEARCH_AD_API_KEY=
NAVER_SEARCH_AD_SECRET_KEY=
NAVER_SEARCH_AD_CUSTOMER_ID=
NEXT_PUBLIC_NAVER_BLOG_ID=       # blog.naver.com/여기
```

### 2. Supabase

1. [Supabase](https://supabase.com)에서 프로젝트 생성
2. SQL Editor에서 `supabase/schema.sql` 실행
3. Authentication > Users에서 운영자 계정 생성

### 3. 개발 서버

```bash
npm install
npm run dev
```

http://localhost:3000

## 주요 기능 (웹)

| 페이지 | 기능 |
|--------|------|
| `/events` | 행사 일정표, 검색량, 월간 후보 수집 |
| `/events/[id]` | 공식정보 수집, 큐나로그 초안 생성 |
| `/drafts` | 초안 목록 |
| `/drafts/[id]` | 미리보기, **네이버 임시저장**(Chrome 확장), 복사, .md 다운로드 |

### 네이버 임시저장 (Chrome 확장)

1. `extension/README.md` 참고해 확장 로드
2. 네이버 로그인 + 블로그 ID 설정
3. 초안 상세에서 **네이버 임시저장** 클릭

---

## 사진·지도 비공개 발행 (맛집·여행·축제)

### 🌟 가장 쉬운 방법: 발행 스튜디오 (웹)

`npm run dev` 후 http://localhost:3000/publisher 에서 전 과정을 버튼으로 할 수 있습니다.

1. **새 글 만들기** → 주제(맛집/여행/축제) 선택, 사진 드래그 업로드, 경험 메모 입력
2. **AI로 초안 쓰기** → 사진+메모를 보고 본문·캡션·태그 자동 작성 (`.env.local`의 LLM 키 사용)
3. 블록 편집(순서 이동·캡션·지도), 미리보기, **검사**
4. **Chrome 열기** → 뜬 창에서 네이버 로그인 (자동 감지)
5. **비공개 발행** → 완료되면 글 링크 표시

발행 전 검사(BLOCK)와 개인정보 이미지 차단, 비공개 강제는 웹에서도 동일하게 적용됩니다.

### 스킬/터미널 방식

`skills/naver-blog-publisher`는 사진·메모를 보고 글을 구성한 뒤, 보이는 Chrome의 SmartEditor에 넣어 **비공개만** 발행합니다.  
Cursor 에이전트의 시각 분석 + 로컬 Playwright를 사용합니다.

| | 웹 + 확장 | 이 스킬 |
|--|-----------|---------|
| 결과 | 텍스트 **임시저장** | 사진·지도 포함 **비공개 발행** |
| 주제 | 주로 축제/행사 정보글 | `food` / `travel` / `festival` |
| 로그인 | 기존 Chrome 세션 | Playwright Chrome (직접 로그인) |

상세 규칙은 `skills/naver-blog-publisher/SKILL.md`, `references/usage.md`를 봅니다.

### 1회 설치

```bash
npm run publisher:deps
```

Python 3.10+ 필요. macOS에서는 자동으로 `skills/naver-blog-publisher/.venv`를 만든다 (시스템 pip 금지 우회).

말로 쓰는 전체 흐름(영상/Lilys 요지 포함):  
`skills/naver-blog-publisher/references/howto-lilys.md`

### 폴더 준비

```text
visits/
  input/
    2026-07-방문명/
      photos/          # jpg/png/webp …
      note.txt         # 선택: 경험 메모
  output/              # prepare 후 생성
```

### Cursor에서

```text
$naver-blog-publisher
주제: 맛집(또는 여행/축제)
경로: visits/input/2026-07-방문명
사진으로 초안 쓰고 확인 후 비공개 발행해줘.
```

에이전트가 말투 → prepare → 사실 질문 → draft 작성 → lint/preview → (요청 시) login/publish 순서로 진행합니다.

### 터미널만 쓸 때

AutoBlog 루트에서 (`visits/`가 cwd로 잡힘):

```bash
# 초안 틀 (topic: food | travel | festival)
npm run publisher:prepare -- ./input/2026-07-방문명 food
npm run publisher:prepare -- ./input/2026-07-제주2박 travel
npm run publisher:prepare -- ./input/2026-07-유등축제 festival

# draft.json 채운 뒤
npm run publisher:lint -- ./output/2026-07-방문명/draft.json
npm run publisher:preview -- ./output/2026-07-방문명/draft.json

# 발행
npm run publisher:login
# session> show ./output/2026-07-방문명/draft.json
# session> publish ./output/2026-07-방문명/draft.json
```

`blog_id`는 `.env.local`의 `NEXT_PUBLIC_NAVER_BLOG_ID` 또는 본인 블로그 URL에서 확인하고 draft에 넣습니다.

### 주제별 가이드

- 맛집: `skills/naver-blog-publisher/references/topics/food.md`
- 여행: `skills/naver-blog-publisher/references/topics/travel.md`
- 축제: `skills/naver-blog-publisher/references/topics/festival.md`

### 안전

- 공개 발행 없음 (항상 `private`)
- 비밀번호 저장 없음
- 영수증·티켓·여권류 이미지는 기본 차단 (`privacy_reviewed` 필요)
- `visits/input`, 세션 파일은 git에 올리지 않음

---

## MVP 웹 범위 외

- 이미지 생성
- 웹 UI에서의 자동 공개 발행
- 트렌드 모니터링
