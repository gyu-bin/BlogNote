const APP_SOURCE = "autoblog-app";
const EXT_SOURCE = "autoblog-extension";

export type NaverSaveResult = {
  ok: boolean;
  error?: string;
  saved?: boolean;
  filled?: boolean;
};

export type NaverBlock =
  | { type: "text"; text: string }
  | { type: "divider" }
  | { type: "quote"; text: string }
  | { type: "image"; url: string; caption?: string }
  | { type: "map"; address: string; query: string; naverMapUrl?: string };

export type NaverDraftPayload = {
  title: string;
  content: string;
  blocks?: NaverBlock[];
  blogId?: string;
  media?: {
    hero?: string;
    parking?: string;
    program?: string;
    visit?: string;
    course?: string;
    stay1?: string;
    stay2?: string;
    mapAddress?: string;
    mapQuery?: string;
    naverMapUrl?: string;
  };
};

/** 네이버 에디터용 — 줄바꿈만 정규화 */
export function prepareNaverContent(text: string): string {
  return text.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
}

function randomId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export function pingNaverExtension(timeoutMs = 4000): Promise<boolean> {
  if (typeof window === "undefined") return Promise.resolve(false);

  if (window.__AUTO_BLOG_EXT_BRIDGE__) return Promise.resolve(true);

  return new Promise((resolve) => {
    const requestId = randomId();
    let done = false;

    const onMessage = (event: MessageEvent) => {
      if (event.source !== window) return;
      const data = event.data;
      if (data?.source !== EXT_SOURCE) return;
      if (
        data.type === "NAVER_EXTENSION_PONG" ||
        data.type === "NAVER_EXTENSION_READY"
      ) {
        done = true;
        window.removeEventListener("message", onMessage);
        resolve(true);
      }
    };

    window.addEventListener("message", onMessage);
    window.postMessage(
      { source: APP_SOURCE, type: "NAVER_EXTENSION_PING", requestId },
      "*"
    );

    setTimeout(() => {
      if (!done) {
        window.removeEventListener("message", onMessage);
        resolve(Boolean(window.__AUTO_BLOG_EXT_BRIDGE__));
      }
    }, timeoutMs);
  });
}

export function saveDraftToNaver(
  payload: NaverDraftPayload
): Promise<NaverSaveResult> {
  if (typeof window === "undefined") {
    return Promise.resolve({ ok: false, error: "브라우저에서만 사용할 수 있습니다." });
  }

  const resolvedBlogId =
    payload.blogId?.trim() ||
    process.env.NEXT_PUBLIC_NAVER_BLOG_ID?.trim() ||
    "rbqls6651";

  const body = prepareNaverContent(payload.content);

  return new Promise((resolve) => {
    const requestId = randomId();
    let done = false;
    let acked = false;

    const finish = (result: NaverSaveResult) => {
      if (done) return;
      done = true;
      window.removeEventListener("message", onMessage);
      clearTimeout(ackTimer);
      clearTimeout(totalTimer);
      resolve(result);
    };

    const onMessage = (event: MessageEvent) => {
      if (event.source !== window) return;
      const data = event.data;
      if (data?.source !== EXT_SOURCE) return;
      if (data.requestId !== requestId) return;

      if (data.type === "NAVER_SAVE_DRAFT_ACK") {
        acked = true;
        return;
      }

      if (data.type === "NAVER_SAVE_DRAFT_RESULT") {
        finish(data.payload as NaverSaveResult);
      }
    };

    const ackTimer = setTimeout(() => {
      if (!acked) {
        finish({
          ok: false,
          error:
            "Chrome 확장이 이 페이지에 연결되지 않았습니다. chrome://extensions 에서 확장 ↻ (1.6.1) 후 이 페이지 F5를 누르세요.",
        });
      }
    }, 5000);

    const totalTimer = setTimeout(() => {
      finish({
        ok: false,
        error:
          "응답 시간이 초과되었습니다(약 5분 30초). 네이버 글쓰기 탭이 열렸는지 확인하세요.",
      });
    }, 330000);

    window.addEventListener("message", onMessage);
    window.postMessage(
      {
        source: APP_SOURCE,
        type: "NAVER_SAVE_DRAFT",
        requestId,
        payload: {
          title: payload.title,
          content: body,
          blocks: payload.blocks,
          media: payload.media,
          blogId: resolvedBlogId,
        },
      },
      "*"
    );
  });
}

export function getNaverWriteUrl(blogId?: string): string | null {
  const id =
    blogId?.trim() ||
    process.env.NEXT_PUBLIC_NAVER_BLOG_ID?.trim() ||
    "rbqls6651";
  return id ? `https://blog.naver.com/${id}/postwrite` : null;
}

declare global {
  interface Window {
    __AUTO_BLOG_EXT_BRIDGE__?: boolean;
  }
}
