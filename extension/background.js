var DEFAULT_BLOG_ID = "rbqls6651";
var EXT_VERSION = "1.13.2";

importScripts("debugger-fill.js");

var pendingWatches = {};
var activeFillTabs = {};
var fillIntervals = {};
var completedFillIds = {};
var fallbackTriggered = {};
var mainFillFailed = {};
var fillInFlight = {};
var debuggerFillFailed = {};
var primaryFillTriggered = {};
var primaryFillFailed = {};

function getBlogId(fallback, callback) {
  chrome.storage.sync.get(["blogId"], function (stored) {
    var id = stored.blogId || fallback || DEFAULT_BLOG_ID;
    callback(id);
  });
}

function markFillComplete(requestId, tabId) {
  completedFillIds[requestId] = true;
  chrome.storage.local.set(
    { autoblogFillComplete: { requestId: requestId, at: Date.now() } },
    function () {
      chrome.storage.local.remove("autoblogFillPending");
      chrome.storage.local.remove("autoblogFillLock");
    }
  );
  if (tabId) {
    chrome.tabs
      .sendMessage(tabId, { action: "fillAborted", requestId: requestId, reason: "complete" })
      .catch(function () {});
  }
}

function notifySenderTab(requestId, payload) {
  var watch = pendingWatches[requestId];
  if (!watch) return;

  delete pendingWatches[requestId];
  if (watch.timeoutId) {
    clearTimeout(watch.timeoutId);
  }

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
  if (pendingWatches[requestId] && pendingWatches[requestId].timeoutId) {
    clearTimeout(pendingWatches[requestId].timeoutId);
  }
  pendingWatches[requestId] = { senderTabId: senderTabId, timeoutId: null };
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

function sendTabMessage(tabId, message, callback) {
  try {
    chrome.tabs.sendMessage(tabId, message, function (response) {
      var err = chrome.runtime.lastError;
      if (err) {
        if (callback) callback(false, err.message, response);
        return;
      }
      if (callback) callback(true, null, response);
    });
  } catch (e) {
    if (callback) callback(false, e.message || String(e), null);
  }
}

function deliverFillDraft(tabId, draft, message, onDelivered) {
  var tryNum = 0;
  var maxTries = 10;

  function attempt() {
    chrome.tabs.update(tabId, { active: true }, function () {
      injectAllFrames(tabId, function () {
      setTimeout(function () {
        sendTabMessage(tabId, message, function (ok, errMsg, response) {
          if (ok && response && response.accepted) {
            if (onDelivered) onDelivered(true);
            return;
          }
          if (response && response.skipped) {
            if (onDelivered) onDelivered(true);
            return;
          }
          if (response && response.error === "editor-not-ready") {
            tryNum++;
            if (tryNum < maxTries) {
              setTimeout(attempt, 1500);
              return;
            }
          }
          if (ok && response && response.busy) {
            if (onDelivered) onDelivered(true);
            return;
          }
          tryNum++;
          if (tryNum < maxTries) {
            setTimeout(attempt, 1500);
            return;
          }
          console.log(
            "[AutoBlog " + EXT_VERSION + "] fillDraft message failed:",
            errMsg || (response && response.error) || "no receiver"
          );
          if (onDelivered) onDelivered(false, errMsg);
        });
      }, 700);
    });
    });
  }

  attempt();
}

function runDebuggerFillFlow(tabId, draft, callback) {
  if (fillInFlight[draft.requestId]) {
    return;
  }
  fillInFlight[draft.requestId] = true;

  chrome.tabs.update(tabId, { active: true }, function (tab) {
    // 클립보드 write에 필요한 document focus 확보를 위해 브라우저 창도 전면으로
    if (tab && tab.windowId != null) {
      try {
        chrome.windows.update(tab.windowId, { focused: true }, function () {
          void chrome.runtime.lastError;
        });
      } catch (e) {}
    }
    setTimeout(function () {
      runDebuggerFill(tabId, draft)
        .then(function (result) {
          delete fillInFlight[draft.requestId];
          callback(result);
        })
        .catch(function (err) {
          delete fillInFlight[draft.requestId];
          callback({ bodyOk: false, titleOk: false, error: String(err), method: "debugger" });
        });
    }, 4500);
  });
}

function runMainWorldFill(tabId, draft, callback) {
  if (fillInFlight[draft.requestId]) {
    return;
  }
  fillInFlight[draft.requestId] = true;

  var payload = {
    title: draft._skipTitle ? "" : draft.title || "",
    content: draft.content || "",
    blocks: draft.blocks || null,
  };

  function finish(result) {
    delete fillInFlight[draft.requestId];
    callback(result);
  }

  function injectAndRun() {
    chrome.scripting.executeScript(
      {
        target: { tabId: tabId, allFrames: false },
        files: ["fill-main-world.js"],
        world: "MAIN",
      },
      function () {
        if (chrome.runtime.lastError) {
          finish(null);
          return;
        }

        chrome.scripting.executeScript(
          {
            target: { tabId: tabId, allFrames: false },
            world: "MAIN",
            func: async function (p) {
              if (typeof window.autoblogFillNaverEditorAsync === "function") {
                return await window.autoblogFillNaverEditorAsync(p);
              }
              if (typeof window.autoblogFillNaverEditor === "function") {
                return window.autoblogFillNaverEditor(p);
              }
              return null;
            },
            args: [payload],
          },
          function (results) {
            if (chrome.runtime.lastError) {
              finish(null);
              return;
            }
            var r = results && results[0] ? results[0].result : null;
            finish(r);
          }
        );
      }
    );
  }

  chrome.tabs.update(tabId, { active: true }, function () {
    setTimeout(injectAndRun, 4500);
  });
}

function triggerPrimaryFill(tabId, draft) {
  if (primaryFillTriggered[draft.requestId]) return;
  primaryFillTriggered[draft.requestId] = true;

  deliverFillDraft(
    tabId,
    draft,
    {
      action: "fillDraft",
      requestId: draft.requestId,
      title: draft.title,
      content: draft.content,
      blocks: draft.blocks,
      media: draft.media,
      primary: true,
      skipTitle: !!draft._skipTitle,
    },
    function (ok) {
      if (ok) return;
      primaryFillFailed[draft.requestId] = true;
      if (!debuggerFillFailed[draft.requestId]) {
        runDebuggerFillFlow(tabId, draft, function (result) {
          handleDebuggerFillResult(tabId, draft, result, function () {});
        });
      }
    }
  );
}

function triggerFallback(tabId, draft) {
  if (fallbackTriggered[draft.requestId]) return;
  fallbackTriggered[draft.requestId] = true;

  deliverFillDraft(
    tabId,
    draft,
    {
      action: "fillDraft",
      requestId: draft.requestId,
      title: draft.title,
      content: draft.content,
      blocks: draft.blocks,
      media: draft.media,
      fallbackOnly: true,
      skipTitle: !!draft._skipTitle,
    },
    function (ok) {
      if (ok) return;
      notifySenderTab(draft.requestId, {
        ok: false,
        error: "네이버 에디터에 연결할 수 없습니다. 글쓰기 탭을 새로 열고 다시 시도하세요.",
      });
    }
  );
}

function triggerFillOnTab(tabId, draft, onComplete) {
  if (completedFillIds[draft.requestId]) {
    if (onComplete) onComplete(true);
    return;
  }

  if (fillInFlight[draft.requestId]) {
    return;
  }

  if (draft.blocks && draft.blocks.length) {
    runDebuggerFillFlow(tabId, draft, function (result) {
      handleDebuggerFillResult(tabId, draft, result, onComplete);
    });
    return;
  }

  if (!primaryFillTriggered[draft.requestId]) {
    triggerPrimaryFill(tabId, draft);
    return;
  }

  if (!primaryFillFailed[draft.requestId]) {
    return;
  }

  if (debuggerFillFailed[draft.requestId]) {
    if (!fallbackTriggered[draft.requestId]) {
      triggerFallback(tabId, draft);
    }
    return;
  }

  runDebuggerFillFlow(tabId, draft, function (result) {
    handleDebuggerFillResult(tabId, draft, result, onComplete);
  });
}

function isDraftFillSuccess(draft, result) {
  if (!result) return false;
  var hasBody = !!(draft.content || (draft.blocks && draft.blocks.length));
  var needsTitle = !!(draft.title && !draft._skipTitle);
  if (needsTitle && !result.titleOk) return false;
  if (hasBody && !result.bodyOk) return false;
  return result.titleOk || result.bodyOk;
}

function handleDebuggerFillResult(tabId, draft, result, onComplete) {
  if (completedFillIds[draft.requestId]) {
    if (onComplete) onComplete(true);
    return;
  }

  if (isDraftFillSuccess(draft, result)) {
    markFillComplete(draft.requestId, tabId);
    notifySenderTab(draft.requestId, {
      ok: true,
      saved: !!result.saved,
      filled: true,
      titleOk: !!result.titleOk,
      bodyOk: !!result.bodyOk,
    });
    if (onComplete) onComplete(true);
    return;
  }

  if (result === null) {
    return;
  }

  debuggerFillFailed[draft.requestId] = true;
  draft._skipTitle = !!(result && result.titleOk);
  console.log("[AutoBlog " + EXT_VERSION + "] CDP fill failed, trying fallback", result);
  triggerFallback(tabId, draft);
}

function handleMainFillResultUnused(tabId, draft, result, onComplete) {
  if (completedFillIds[draft.requestId]) {
    if (onComplete) onComplete(true);
    return;
  }

  if (result && (result.bodyOk || result.titleOk)) {
    markFillComplete(draft.requestId, tabId);
    notifySenderTab(draft.requestId, {
      ok: true,
      saved: !!result.saved,
      filled: true,
      titleOk: !!result.titleOk,
      bodyOk: !!result.bodyOk,
    });
    if (onComplete) onComplete(true);
    return;
  }

  if (result === null) {
    return;
  }

  mainFillFailed[draft.requestId] = true;
  draft._skipTitle = !!(result && result.titleOk);
  console.log("[AutoBlog " + EXT_VERSION + "] MAIN fill failed, trying CDP", result);

  if (!debuggerFillFailed[draft.requestId]) {
    runDebuggerFillFlow(tabId, draft, function (cdpResult) {
      handleDebuggerFillResult(tabId, draft, cdpResult, onComplete);
    });
    return;
  }

  triggerFallback(tabId, draft);
}

function dispatchFillDraft(tabId, draft) {
  activeFillTabs[tabId] = draft.requestId;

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
    if (fillInFlight[draft.requestId]) return;
    if (primaryFillTriggered[draft.requestId] && !primaryFillFailed[draft.requestId]) {
      return;
    }
    if (debuggerFillFailed[draft.requestId] && fallbackTriggered[draft.requestId]) {
      return;
    }

    triggerFillOnTab(tabId, draft, function (success) {
      if (success) markDone();
    });
  }

  setTimeout(trySend, 5000);

  var intervalId = setInterval(function () {
    if (finished) {
      clearInterval(intervalId);
      delete fillIntervals[tabId];
      return;
    }
    trySend();
  }, 4000);
  fillIntervals[tabId] = intervalId;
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
  if (message.action === "pasteBodyMain") {
    var tabId = sender.tab && sender.tab.id;
    if (!tabId || !message.content) {
      sendResponse({ ok: false });
      return true;
    }
    findEditorFrameId(tabId).then(function (frameId) {
      autoblogMainWorldPasteBody(tabId, message.content, frameId).then(function (result) {
        sendResponse(result || { ok: false });
      });
    });
    return true;
  }

  if (message.action === "pasteHtmlMain") {
    var htmlTabId = sender.tab && sender.tab.id;
    if (!htmlTabId || message.html == null) {
      sendResponse({ ok: false });
      return true;
    }
    findEditorFrameId(htmlTabId).then(function (frameId) {
      autoblogMainWorldPasteHtml(
        htmlTabId,
        message.html,
        message.plain != null ? message.plain : "",
        frameId
      ).then(function (result) {
        sendResponse(result || { ok: false });
      });
    });
    return true;
  }

  if (message.action === "insertImageMain") {
    var imgTabId = sender.tab && sender.tab.id;
    if (!imgTabId || !message.dataUrl) {
      sendResponse({ ok: false });
      return true;
    }
    findEditorFrameId(imgTabId).then(function (frameId) {
      autoblogMainWorldInsertImage(imgTabId, message.dataUrl, message.mime, frameId).then(function (result) {
        sendResponse(result || { ok: false });
      });
    });
    return true;
  }

  if (message.action === "ping") {
    sendResponse({ ok: true, version: EXT_VERSION });
    return true;
  }

  if (message.action === "draftResult") {
    if (message.requestId && message.payload) {
      if (message.payload.ok) {
        markFillComplete(message.requestId, sender.tab && sender.tab.id);
        notifySenderTab(message.requestId, message.payload);
      } else {
        primaryFillFailed[message.requestId] = true;
        var failTabId = sender.tab && sender.tab.id;
        chrome.storage.local.get(["autoblogFillPending"], function (data) {
          var pending = data.autoblogFillPending;
          if (!pending || pending.requestId !== message.requestId || !failTabId) {
            notifySenderTab(message.requestId, message.payload);
            return;
          }
          if (!debuggerFillFailed[message.requestId]) {
            runDebuggerFillFlow(failTabId, pending, function (result) {
              if (isDraftFillSuccess(pending, result)) {
                handleDebuggerFillResult(failTabId, pending, result, function () {});
              } else {
                debuggerFillFailed[message.requestId] = true;
                pending._skipTitle = !!(result && result.titleOk);
                triggerFallback(failTabId, pending);
                if (!fallbackTriggered[message.requestId]) {
                  notifySenderTab(message.requestId, message.payload);
                }
              }
            });
            return;
          }
          notifySenderTab(message.requestId, message.payload);
        });
      }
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

  if (message.action === "fetchImageBlob") {
    var imageUrl = message.url;
    if (!imageUrl) {
      sendResponse({ ok: false, error: "url 없음" });
      return true;
    }
    fetch(imageUrl)
      .then(function (resp) {
        if (!resp.ok) throw new Error("HTTP " + resp.status);
        return resp.blob();
      })
      .then(function (blob) {
        var reader = new FileReader();
        reader.onload = function () {
          sendResponse({ ok: true, dataUrl: reader.result, mime: blob.type });
        };
        reader.onerror = function () {
          sendResponse({ ok: false, error: "read failed" });
        };
        reader.readAsDataURL(blob);
      })
      .catch(function (err) {
        sendResponse({ ok: false, error: err.message || "fetch failed" });
      });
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
      chrome.storage.local.remove("autoblogFillComplete");
      delete completedFillIds[requestId];
      delete fallbackTriggered[requestId];
      delete mainFillFailed[requestId];
      delete primaryFillTriggered[requestId];
      delete primaryFillFailed[requestId];
      delete debuggerFillFailed[requestId];
      delete fillInFlight[requestId];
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
  injectBridgeIntoLocalhostTabs();
});

chrome.runtime.onStartup.addListener(function () {
  injectBridgeIntoLocalhostTabs();
});

function injectBridgeIntoLocalhostTabs() {
  chrome.tabs.query(
    { url: ["http://localhost/*", "http://127.0.0.1/*"] },
    function (tabs) {
      tabs.forEach(function (tab) {
        if (!tab.id) return;
        chrome.scripting.executeScript(
          {
            target: { tabId: tab.id, allFrames: false },
            files: ["content-autoblog.js"],
          },
          function () {
            // ignore injection errors on restricted pages
          }
        );
      });
    }
  );
}

chrome.tabs.onUpdated.addListener(function (tabId, changeInfo, tab) {
  if (changeInfo.status !== "complete") return;
  if (!tab.url) return;
  if (!/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//.test(tab.url)) return;

  chrome.scripting.executeScript(
    {
      target: { tabId: tabId, allFrames: false },
      files: ["content-autoblog.js"],
    },
    function () {}
  );
});
