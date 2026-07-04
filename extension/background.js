var DEFAULT_BLOG_ID = "rbqls6651";
var EXT_VERSION = "1.7.0";
var WATCH_TIMEOUT_MS = 360000;

var pendingWatches = {};
var activeFillTabs = {};
var fillIntervals = {};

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
  chrome.storage.local.remove("autoblogFillLock");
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
        "시간 초과입니다(약 6분). 네이버 글쓰기 탭 F12 → Console에 autoblog 오류가 있는지 확인해 주세요.",
    });
  }, WATCH_TIMEOUT_MS);

  pendingWatches[requestId] = { senderTabId: senderTabId, timeoutId: timeoutId };
}

function buildWriteUrl(blogId) {
  return (
    "https://blog.naver.com/PostWriteForm.naver?blogId=" +
    encodeURIComponent(blogId) +
    "&Redirect=Write&redirect=Write&categoryNo=0"
  );
}

function isWriteTabUrl(url) {
  if (!url) return false;
  return /postwrite|PostWrite|Redirect=Write|redirect=Write|BlogWrite|RabbitWrite/i.test(
    url
  );
}

function injectAllFrames(tabId, callback) {
  chrome.scripting.executeScript(
    {
      target: { tabId: tabId, allFrames: true },
      files: ["content-naver.js"],
    },
    function () {
      if (callback) callback(!chrome.runtime.lastError);
    }
  );
}

function triggerFillOnTab(tabId, draft) {
  injectAllFrames(tabId, function () {
    chrome.tabs.sendMessage(
      tabId,
      {
        action: "fillDraft",
        requestId: draft.requestId,
        title: draft.title,
        content: draft.content,
        blocks: draft.blocks,
        media: draft.media,
      },
      function (response) {
        if (chrome.runtime.lastError) {
          chrome.tabs.sendMessage(tabId, { action: "triggerFill" }, function () {
            // storage poll in content script will pick up pending
          });
        } else if (response && response.ok) {
          if (activeFillTabs[tabId]) {
            delete activeFillTabs[tabId];
          }
        }
      }
    );
  });
}

function dispatchFillDraft(tabId, draft) {
  activeFillTabs[tabId] = draft.requestId;

  var attempts = 0;
  var maxAttempts = 80;
  var finished = false;

  function markDone() {
    finished = true;
    delete activeFillTabs[tabId];
    if (fillIntervals[tabId]) {
      clearInterval(fillIntervals[tabId]);
      delete fillIntervals[tabId];
    }
  }

  function trySend() {
    if (finished) return;
    attempts++;
    if (attempts > maxAttempts) {
      markDone();
      if (pendingWatches[draft.requestId]) {
        notifySenderTab(draft.requestId, {
          ok: false,
          error:
            "네이버 탭에 확장 스크립트를 연결하지 못했습니다. chrome://extensions 에서 확장 ↻ 후 다시 시도해 주세요.",
        });
      }
      return;
    }

    triggerFillOnTab(tabId, draft);
  }

  var intervalId = setInterval(function () {
    if (finished) {
      clearInterval(intervalId);
      delete fillIntervals[tabId];
      return;
    }
    trySend();
  }, 4000);
  fillIntervals[tabId] = intervalId;

  setTimeout(function () {
    if (!finished) {
      clearInterval(intervalId);
      markDone();
    }
  }, WATCH_TIMEOUT_MS - 5000);

  trySend();
}

chrome.tabs.onUpdated.addListener(function (tabId, changeInfo, tab) {
  if (changeInfo.status !== "complete") return;
  if (!isWriteTabUrl(tab.url)) return;

  var requestId = activeFillTabs[tabId];
  if (!requestId) return;

  chrome.storage.local.get(["autoblogFillPending"], function (data) {
    var pending = data.autoblogFillPending;
    if (!pending || pending.requestId !== requestId) return;
    triggerFillOnTab(tabId, pending);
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
      if (sender.tab && sender.tab.id) {
        delete activeFillTabs[sender.tab.id];
        if (fillIntervals[sender.tab.id]) {
          clearInterval(fillIntervals[sender.tab.id]);
          delete fillIntervals[sender.tab.id];
        }
      }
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

      chrome.storage.local.remove("autoblogFillLock");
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
