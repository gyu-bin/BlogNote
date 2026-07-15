# 쓰는 법 (Lilys 영상 흐름 → AutoBlog)

참고: [자연어로 만드는 네이버 블로그 글쓰기 자동화](https://lilys.ai/digest/10553769/12346713?s=1&noteVersionId=8920713)  
원 영상 요지: **사진(+영수증) → AI가 글 구성 → Playwright로 네이버 SmartEditor에 넣고 비공개 발행**. API 키로 네이버를 치지 않고, 에이전트에게 말로 시킨다.

AutoBlog에는 그 스킬을 `food` / `travel` / `festival`까지 확장해 두었다.

---

## 한 줄로

> **웹**: `npm run dev` → http://localhost:3000/publisher 에서 사진 올리고 버튼만 누르면 된다.
> **Cursor**: 사진 폴더를 넣고 `$naver-blog-publisher`로 “비공개 발행까지”라고 말하면 된다.

개발자가 파이썬을 일일이 칠 필요는 없다. 터미널 명령은 웹/에이전트/npm 스크립트가 대신 돌린다.

### 웹(발행 스튜디오) 순서

1. `/publisher` → 새 글 만들기 (주제·사진·메모)
2. AI로 초안 쓰기 → 블록 편집 → 검사
3. Chrome 열기 → 네이버 로그인 (자동 감지됨)
4. 비공개 발행 → 글 링크 확인

---

## 전체 흐름 (영상과 동일)

```text
1. 폴더에 사진(+메모) 넣기
2. Cursor/에이전트에 자연어로 목적 말하기
3. (첫 사용) 내 말투 샘플 주기
4. AI가 사진 보고 부족한 경험 질문 → draft.json 채움
5. 미리보기 확인
6. Chrome에서 네이버 로그인(직접) → 비공개 발행
```

영상에서의 “프로젝트 하나 만들고 목적 말하기” = AutoBlog에서 `visits/input/...` 준비한 뒤 `$naver-blog-publisher` 호출.

---

## 사전 준비 (1회)

Mac Homebrew Python은 시스템에 pip를 못 박는다. 그래서 **가상환경(venv)** 을 쓴다.

```bash
cd /Users/mungyubin/Desktop/Coding/AutoBlog
npm run publisher:deps
```

성공하면 `skills/naver-blog-publisher/.venv`가 생기고 Playwright Chromium이 깔린다.

Chrome이 이미 있으면 발행 시 시스템 Chrome 채널을 우선 쓴다.

---

## 매 글마다

### 1) 자료 넣기

```text
visits/input/2026-07-우장회관/
  photos/          ← 음식·풍경·행사 사진
  note.txt         ← “웨이팅 20분, 삼겹 괜찮음” 정도면 충분
```

| 주제 | `--topic` / 말로 |
|------|------------------|
| 맛집 | `food` / 맛집 |
| 여행 | `travel` / 여행 |
| 축제 | `festival` / 축제 |

### 2) Cursor에 이렇게 말하기 (영상식 자연어)

```text
$naver-blog-publisher

네이버 블로그 자동화 해줘.
주제는 맛집이고,
visits/input/2026-07-우장회관 사진이랑 note 보고
내 말투로 글 만들어서 비공개 발행까지 해줘.
blog_id는 .env의 NEXT_PUBLIC_NAVER_BLOG_ID 써.
```

여행/축제면 “주제는 여행/축제”만 바꾸면 된다.

### 3) 에이전트가 하는 일

1. 말투 없으면 샘플/짧은 질문  
2. `publisher:prepare` → `draft.json` 틀  
3. 사진 분석 + 경험 질문 (맛·동선·혼잡 등 **추정 금지**)  
4. `lint` / `preview`  
5. 확인 후 `login` → `publish` (항상 **비공개**)

### 4) 로그인은 사람이

비밀번호를 코드에 넣지 않는다. 뜬 Chrome 창에서 네이버 로그인한 뒤 터미널에서 Enter.

---

## 터미널만 쓰고 싶을 때

```bash
npm run publisher:prepare -- ./input/2026-07-우장회관 food
# draft.json 을 직접/에이전트로 채운 뒤
npm run publisher:lint -- ./output/2026-07-우장회관/draft.json
npm run publisher:preview -- ./output/2026-07-우장회관/draft.json
npm run publisher:login
# session> publish ./output/2026-07-우장회관/draft.json
```

---

## AutoBlog 웹과의 역할 나누기

| 도구 | 하는 일 |
|------|---------|
| 웹 `/events` + Chrome 확장 | 축제 **정보글** 텍스트 → **임시저장** |
| `$naver-blog-publisher` | 현장 사진 있는 **방문기** → 사진·지도 **비공개 발행** |

영상처럼 “사진 주면 끝까지”가 필요하면 스킬 쪽을 쓴다.

---

## 자주 막히는 것

| 증상 | 해결 |
|------|------|
| `externally-managed-environment` | `npm run publisher:deps` (venv 자동 생성). 시스템 pip에 직접 install 하지 말 것 |
| 로그인 안 됨 | `publisher:login` 창에서 직접 로그인 |
| 영수증/티켓 사진 발행 거부 | 본문에서 빼거나 가린 뒤 `privacy_reviewed: true` |
| 지도 삽입 실패 | `query`/`name`/`address`를 네이버 플레이스와 동일하게 |
| BLOCK on lint | `missing_facts` 비우기, title·text 블록 채우기 |

---

## 안전 (영상·스킬 공통)

- 공개 발행으로 바꾸지 않음  
- 비밀번호·세션을 git/ZIP에 넣지 않음 (`visits/`, `.venv` ignore)  
- 확인 안 한 맛·혼잡·주차는 쓰지 않음  
