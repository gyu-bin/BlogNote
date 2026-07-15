(function () {
  var BRIDGE_VERSION = "1.13.2";
  var SOURCE = "autoblog-app";
  var EXT_SOURCE = "autoblog-extension";
  var DEFAULT_BLOG_ID = "rbqls6651";
  var INSTANCE_ID =
    Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8);

  function extensionAlive() {
    try {
      return !!(chrome.runtime && chrome.runtime.id);
    } catch (e) {
      return false;
    }
  }

  function isActiveInstance() {
    return window.__AUTO_BLOG_BRIDGE_INSTANCE__ === INSTANCE_ID;
  }

  function safeDispose() {
    try {
      if (typeof window.__AUTO_BLOG_EXT_DISPOSE__ === "function") {
        window.__AUTO_BLOG_EXT_DISPOSE__();
      }
    } catch (e) {
      // ignore
    }
  }

  if (
    window.__AUTO_BLOG_EXT_BRIDGE_VERSION__ === BRIDGE_VERSION &&
    extensionAlive() &&
    window.__AUTO_BLOG_BRIDGE_INSTANCE__
  ) {
    return;
  }

  safeDispose();

  window.__AUTO_BLOG_EXT_BRIDGE_VERSION__ = BRIDGE_VERSION;
  window.__AUTO_BLOG_BRIDGE_INSTANCE__ = INSTANCE_ID;

  function postToPage(type, requestId, payload) {
    if (!isActiveInstance()) return;
    window.postMessage(
      { source: EXT_SOURCE, type: type, requestId: requestId, payload: payload },
      "*"
    );
  }

  function resolveBlogId(fromPage) {
    var id = (fromPage || "").trim();
    return id || DEFAULT_BLOG_ID;
  }

  function verifyBackground(callback) {
    if (!extensionAlive()) {
      callback(false);
      return;
    }
    try {
      chrome.runtime.sendMessage({ action: "ping" }, function (response) {
        if (!extensionAlive() || chrome.runtime.lastError) {
          callback(false);
          return;
        }
        callback(!!(response && response.ok));
      });
    } catch (e) {
      callback(false);
    }
  }

  function onPageMessage(event) {
    if (!isActiveInstance()) return;
    if (event.source !== window) return;
    var data = event.data;
    if (!data || data.source !== SOURCE) return;

    if (data.type === "NAVER_EXTENSION_PING") {
      verifyBackground(function (alive) {
        if (!isActiveInstance()) return;
        postToPage("NAVER_EXTENSION_PONG", data.requestId, {
          version: BRIDGE_VERSION,
          alive: alive,
        });
      });
      return;
    }

    if (data.type !== "NAVER_SAVE_DRAFT") return;

    var payload = data.payload || {};
    var requestId = data.requestId;
    var resolvedBlogId = resolveBlogId(payload.blogId);

    verifyBackground(function (alive) {
      if (!isActiveInstance()) return;

      if (!alive) {
        postToPage("NAVER_SAVE_DRAFT_RESULT", requestId, {
          ok: false,
          error:
            "Chrome 확장 연결이 끊겼습니다. chrome://extensions 에서 확장 ↻ (1.9.8) 후 이 페이지를 F5 하세요.",
        });
        return;
      }

      postToPage("NAVER_SAVE_DRAFT_ACK", requestId, { received: true });

      try {
        chrome.runtime.sendMessage(
          {
            action: "saveDraft",
            requestId: requestId,
            title: payload.title,
            content: payload.content,
            blocks: payload.blocks,
            media: payload.media,
            blogId: resolvedBlogId,
          },
          function (response) {
            if (!isActiveInstance()) return;
            if (!extensionAlive()) {
              postToPage("NAVER_SAVE_DRAFT_RESULT", requestId, {
                ok: false,
                error: "확장 연결이 끊겼습니다. 페이지를 새로고침(F5)하세요.",
              });
              return;
            }
            if (chrome.runtime.lastError) {
              postToPage("NAVER_SAVE_DRAFT_RESULT", requestId, {
                ok: false,
                error: chrome.runtime.lastError.message,
              });
              return;
            }
            if (!response || !response.ok) {
              postToPage("NAVER_SAVE_DRAFT_RESULT", requestId, {
                ok: false,
                error: (response && response.error) || "글쓰기 탭을 열지 못했습니다.",
              });
            }
          }
        );
      } catch (e) {
        postToPage("NAVER_SAVE_DRAFT_RESULT", requestId, {
          ok: false,
          error: e instanceof Error ? e.message : "확장 연결 오류",
        });
      }
    });
  }

  function onRuntimeMessage(message) {
    if (!isActiveInstance()) return;
    if (!message || message.type !== "NAVER_SAVE_DRAFT_RESULT") return;
    postToPage("NAVER_SAVE_DRAFT_RESULT", message.requestId, message.payload);
  }

  window.addEventListener("message", onPageMessage);

  if (extensionAlive()) {
    chrome.runtime.onMessage.addListener(onRuntimeMessage);
  }

  window.__AUTO_BLOG_EXT_DISPOSE__ = function () {
    window.removeEventListener("message", onPageMessage);
    try {
      if (extensionAlive()) {
        chrome.runtime.onMessage.removeListener(onRuntimeMessage);
      }
    } catch (e) {
      // ignore
    }
  };

  verifyBackground(function (alive) {
    if (!isActiveInstance()) return;
    postToPage("NAVER_EXTENSION_READY", null, {
      version: BRIDGE_VERSION,
      alive: alive,
    });
  });
})();
