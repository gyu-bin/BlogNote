# AutoBlog → 네이버 임시저장 확장

AutoBlog 웹에서 **「네이버 임시저장」** 버튼을 누르면, 이미 로그인된 Chrome 세션으로 네이버 블로그 글쓰기 페이지를 열고 제목·본문을 채운 뒤 **임시저장**합니다.

비밀번호는 저장하지 않습니다.

## 설치 (최초 1회)

1. Chrome에서 `chrome://extensions` 열기
2. **개발자 모드** 켜기
3. **압축해제된 확장 프로그램을 로드합니다** → 이 `extension` 폴더 선택
4. [네이버](https://nid.naver.com)에 로그인 (2단계 인증 포함)
5. 확장 아이콘 클릭 → **블로그 ID** 입력 (`https://blog.naver.com/여기` 의 `여기`)

또는 AutoBlog `.env.local`:

```
NEXT_PUBLIC_NAVER_BLOG_ID=your_blog_id
```

## 사용

1. `npm run dev` 로 AutoBlog 실행
2. 초안 상세 페이지 → **네이버 임시저장**
3. 글쓰기 탭이 열리며 임시저장까지 진행 (약 5~15초)

## 배포 시

Vercel 등에 올리면 `manifest.json`의 `content_scripts.matches`에 배포 URL을 추가하세요.

```json
"matches": ["https://your-domain.com/*"]
```


| 증상 | 해결 |
|------|------|
| 확장이 연결되지 않음 | Chrome 확장 설치·활성화 확인 |
| 로그인 필요 | 네이버 로그인 후 재시도 |
| 임시저장 버튼 못 찾음 | 네이버 UI 변경 — `content-naver.js` 선택자 수정 |
| 본문 서식 깨짐 | 마크다운은 플레인 텍스트로 변환됨 — 네이버에서 서식 보정 |
