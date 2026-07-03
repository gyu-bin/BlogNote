# 큐나로그 AutoBlog — 네이버 블로그 AI 초안 생성기 (MVP 1)

행사 정보를 수집하고 큐나로그 템플릿에 맞춘 네이버 블로그 초안(텍스트)을 자동 생성하는 내부 운영 도구입니다.

## 기술 스택

- Next.js 14 (App Router) + TypeScript + Tailwind CSS
- Supabase (Postgres + Auth)
- Anthropic Claude API

## 시작하기

### 1. 환경 변수 설정

`.env.local` 파일에 실제 값을 입력하세요:

```
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
ANTHROPIC_API_KEY=
NAVER_SEARCH_AD_API_KEY=        # 향후 검색량 API 연동용
NAVER_SEARCH_AD_SECRET_KEY=
NAVER_SEARCH_AD_CUSTOMER_ID=
NEXT_PUBLIC_NAVER_BLOG_ID=       # blog.naver.com/여기 (네이버 임시저장 확장용)
```


### 2. Supabase 설정

1. [Supabase](https://supabase.com)에서 프로젝트 생성
2. SQL Editor에서 `supabase/schema.sql` 실행
3. Authentication > Users에서 운영자 계정 생성 (이메일/비밀번호)

### 3. 개발 서버 실행

```bash
npm install
npm run dev
```

http://localhost:3000 에서 접속합니다.

## 주요 기능

| 페이지 | 기능 |
|--------|------|
| `/events` | 행사 일정표 CRUD, 검색량 임계값 설정, 월간 후보 수집 |
| `/events/[id]` | 공식정보 수집, 큐나로그 템플릿 기반 초안 생성 |
| `/drafts` | 초안 목록 조회 |
| `/drafts/[id]` | 본문 미리보기, **네이버 임시저장**(Chrome 확장), 복사, .md 다운로드 |

### 네이버 임시저장 (Chrome 확장)

웹 UI를 유지하면서 로그인된 Chrome 세션으로 임시저장합니다. 비밀번호는 저장하지 않습니다.

1. `extension/README.md` 참고해 Chrome에 확장 로드
2. 네이버 로그인 + 블로그 ID 설정
3. 초안 상세에서 **네이버 임시저장** 클릭

## MVP 1 범위 외

- 이미지 생성
- 네이버 자동 발행(임시저장은 Chrome 확장으로 지원)
- 트렌드 모니터링

