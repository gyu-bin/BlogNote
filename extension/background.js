var DEFAULT_BLOG_ID = "rbqls6651";
var EXT_VERSION = "1.6.1";
var WATCH_TIMEOUT_MS = 300000; // 5분

var pendingWatches = {};
var activeFillTabs = {};

function getBlogId(fallback, callback) {
  chrome.storage.sync.get(["blogId"], function (stored) {
    var id = stored.blogId || fallback || DEFAULT_BLOG_ID;
    callback(id);
  });
}

function notifySenderTab(requestId, payload) {
  var watch = pendingWatches[requestId];
  if (!watch) return;

  delete pendingWatches[requestId];
  clearTimeout(watch.timeoutId);

  chrome.tabs
    .sendMessage(watch.senderTabId, {
      type: "NAVER_SAVE_DRAFT_RESULT",
      requestId: requestId,
      payload: payload,
    })
    .catch(function () {});

  chrome.storage.local.remove("autoblogFillPending");
}

function startWatch(requestId, senderTabId) {
  if (pendingWatches[requestId]) {
    clearTimeout(pendingWatches[requestId].timeoutId);
  }

  var timeoutId = setTimeout(function () {
    if (!pendingWatches[requestId]) return;
    notifySenderTab(requestId, {
      ok: false,
      error:
        "시간 초과입니다(약 5분). 네이버 글쓰기 탭에서 제목·본문이 채워졌는지 확인하세요.",
    });
  }, WATCH_TIMEOUT_MS);

  pendingWatches[requestId] = { senderTabId: senderTabId, timeoutId: timeoutId };
}

function buildWriteUrl(blogId) {
  return (
    "https://blog.naver.com/" +
    encodeURIComponent(blogId) +
    "/postwrite"
  );
}

function isWriteTabUrl(url) {
  if (!url) return false;
  return /postwrite|PostWrite|Redirect=Write|redirect=Write|BlogWrite|RabbitWrite/i.test(
    url
  );
}

function injectNaverScript(tabId, callback) {
  chrome.scripting.executeScript(
    {
      target: { tabId: tabId },
      files: ["content-naver.js"],
    },
    function () {
      if (callback) callback(!chrome.runtime.lastError);
    }
  );
}

function dispatchFillDraft(tabId, draft) {
  var payload = {
    action: "fillDraft",
    requestId: draft.requestId,
    title: draft.title,
    content: draft.content,
    blocks: draft.blocks,
    media: draft.media,
  };

  activeFillTabs[tabId] = draft.requestId;

  var attempts = 0;
  var maxAttempts = 100;
  var finished = false;

  function markDone() {
    finished = true;
    delete activeFillTabs[tabId];
  }

  function trySend() {
    if (finished) return;
    attempts++;
    if (attempts > maxAttempts) {
      markDone();
      return;
    }

    injectNaverScript(tabId, function () {
      chrome.tabs.sendMessage(tabId, payload, function (response) {
        if (chrome.runtime.lastError) {
          setTimeout(trySend, 2000);
          return;
        }
        if (response && response.ok) {
          markDone();
          return;
        }
        if (response && response.busy) {
          setTimeout(trySend, 2500);
          return;
        }
        setTimeout(trySend, 2000);
      });
    });
  }

  setTimeout(trySend, 3000);
  setTimeout(trySend, 8000);
  setTimeout(trySend, 15000);
  setTimeout(trySend, 30000);
  setTimeout(trySend, 50000);
  setTimeout(trySend, 80000);
  setTimeout(trySend, 120000);
  setTimeout(trySend, 180000);
}

chrome.tabs.onUpdated.addListener(function (tabId, changeInfo, tab) {
  if (changeInfo.status !== "complete") return;
  if (!isWriteTabUrl(tab.url)) return;

  var requestId = activeFillTabs[tabId];
  if (!requestId) return;

  chrome.storage.local.get(["autoblogFillPending"], function (data) {
    var pending = data.autoblogFillPending;
    if (!pending || pending.requestId !== requestId) return;
    dispatchFillDraft(tabId, pending);
  });
});

chrome.runtime.onMessage.addListener(function (message, sender, sendResponse) {
  if (message.action === "ping") {
    sendResponse({ ok: true, version: EXT_VERSION });
    return true;
  }

  if (message.action === "draftResult") {
    if (message.requestId && message.payload) {
      notifySenderTab(message.requestId, message.payload);
    }
    sendResponse({ ok: true });
    return true;
  }

  if (message.action === "saveDraft") {
    var requestId = message.requestId;
    var senderTabId = sender.tab && sender.tab.id;

    if (!requestId || !senderTabId) {
      sendResponse({ ok: false, error: "요청 정보가 올바르지 않습니다." });
      return true;
    }

    getBlogId(message.blogId, function (blogId) {
      var draft = {
        requestId: requestId,
        title: message.title || "",
        content: message.content || "",
        blocks: message.blocks || null,
        media: message.media || null,
        blogId: blogId,
        createdAt: Date.now(),
      };

      chrome.storage.local.set({ autoblogFillPending: draft }, function () {
        chrome.tabs.create(
          { url: buildWriteUrl(blogId), active: true },
          function (tab) {
            if (chrome.runtime.lastError) {
              sendResponse({
                ok: false,
                error: chrome.runtime.lastError.message,
              });
              return;
            }

            startWatch(requestId, senderTabId);
            activeFillTabs[tab.id] = requestId;
            dispatchFillDraft(tab.id, draft);
            sendResponse({ ok: true, blogId: blogId });
          }
        );
      });
    });
    return true;
  }

  if (message.action === "openWriteTab") {
    getBlogId(message.blogId, function (blogId) {
      chrome.tabs.create({ url: buildWriteUrl(blogId), active: true }, function () {
        if (chrome.runtime.lastError) {
          sendResponse({ ok: false, error: chrome.runtime.lastError.message });
          return;
        }
        sendResponse({ ok: true, blogId: blogId });
      });
    });
    return true;
  }
});

chrome.runtime.onInstalled.addListener(function () {
  chrome.storage.sync.set({ blogId: DEFAULT_BLOG_ID });
});
