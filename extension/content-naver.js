(function () {
  var EXT_VER = "1.7.0";

  function sleep(ms) {
    return new Promise(function (r) {
      setTimeout(r, ms);
    });
  }

  function frameHasEditor(doc) {
    doc = doc || document;
    return !!(
      doc.querySelector(".se-main-container") &&
      (doc.querySelector(".se-title-text") ||
        doc.querySelector(".se-documentTitle") ||
        doc.querySelector(".se-title"))
    );
  }

  var inEditorFrame = frameHasEditor();
  var isTop = window.top === window.self;

  if (!isTop && !inEditorFrame) return;

  var frameKey = "__AUTO_BLOG_NAVER_" + (inEditorFrame ? "ED" : "TOP") + "__";
  if (window[frameKey]) return;
  window[frameKey] = true;

  function logDebug(msg) {
    try {
      chrome.storage.local.set({
        autoblogDebug: { at: Date.now(), msg: String(msg), href: location.href },
      });
    } catch (e) {
      // ignore
    }
  }

  function getEditorDoc() {
    if (frameHasEditor(document)) return document;

    if (!isTop) return null;

    var mainFrame = document.getElementById("mainFrame");
    if (mainFrame) {
      try {
        var fd =
          mainFrame.contentDocument || mainFrame.contentWindow.document;
        if (frameHasEditor(fd)) return fd;
      } catch (e) {
        // ignore
      }
    }

    var iframes = document.querySelectorAll("iframe");
    for (var i = 0; i < iframes.length; i++) {
      try {
        var idoc = iframes[i].contentDocument;
        if (frameHasEditor(idoc)) return idoc;
      } catch (e2) {
        // ignore
      }
    }
    return null;
  }

  function waitForEditorDoc(timeoutMs) {
    timeoutMs = timeoutMs || 120000;
    return new Promise(function (resolve, reject) {
      var start = Date.now();
      function tick() {
        var edoc = getEditorDoc();
        if (edoc) {
          resolve(edoc);
          return;
        }
        if (Date.now() - start > timeoutMs) {
          reject(
            new Error(
              "스마트에디터를 찾지 못했습니다. URL: " + location.href
            )
          );
          return;
        }
        setTimeout(tick, 400);
      }
      tick();
    });
  }

  function findEditable(el) {
    if (!el) return null;
    if (el.isContentEditable) return el;
    return (
      el.querySelector(".se-text-paragraph") ||
      el.querySelector("[contenteditable='true']") ||
      el.querySelector("p") ||
      el
    );
  }

  function findTitleEl(edoc) {
    return findEditable(
      edoc.querySelector(".se-title-text") ||
        edoc.querySelector(".se-documentTitle") ||
        edoc.querySelector(".se-title") ||
        edoc.querySelector("[placeholder*='제목']")
    );
  }

  function findBodyEl(edoc) {
    var main = edoc.querySelector(".se-main-container");
    if (main) {
      var p =
        main.querySelector(".se-component.se-text .se-text-paragraph") ||
        main.querySelector(".se-text-paragraph") ||
        main.querySelector("[contenteditable='true']");
      if (p) return findEditable(p);
    }
    return findEditable(edoc.querySelector(".se-text-paragraph"));
  }

  async function focusAndClear(edoc, el) {
    if (!el) return;
    el.scrollIntoView({ block: "center" });
    el.click();
    el.focus();
    await sleep(200);
    try {
      edoc.execCommand("selectAll", false, null);
      await sleep(80);
      edoc.execCommand("delete", false, null);
      await sleep(80);
    } catch (e) {
      // ignore
    }
  }

  async function insertInto(edoc, el, text) {
    if (!el || !text) return;
    await focusAndClear(edoc, el);
    var str = String(text);

    try {
      await navigator.clipboard.writeText(str);
      await sleep(150);
      edoc.execCommand("paste");
      await sleep(500);
      if ((el.innerText || "").trim().length > 2) return;
    } catch (e1) {
      // fallback
    }

    try {
      edoc.execCommand("insertText", false, str);
      await sleep(400);
      if ((el.innerText || "").trim().length > 2) return;
    } catch (e2) {
      // fallback
    }

    var lines = str.split("\n");
    for (var i = 0; i < lines.length; i++) {
      if (lines[i]) edoc.execCommand("insertText", false, lines[i]);
      if (i < lines.length - 1) {
        el.dispatchEvent(
          new KeyboardEvent("keydown", {
            key: "Enter",
            code: "Enter",
            keyCode: 13,
            bubbles: true,
          })
        );
      }
      await sleep(15);
    }
    await sleep(200);
  }

  async function insertImage(edoc, url) {
    if (!url) return;
    try {
      var resp = await fetch(url);
      if (!resp.ok) return;
      var blob = await resp.blob();
      var el = findBodyEl(edoc);
      if (!el) return;
      await focusAndClear(edoc, el);
      var type = blob.type || "image/jpeg";
      var item = {};
      item[type] = blob;
      await navigator.clipboard.write([new ClipboardItem(item)]);
      await sleep(200);
      edoc.execCommand("paste");
      await sleep(1500);
    } catch (e) {
      // ignore
    }
  }

  async function dismissPopups() {
    var labels = ["취소", "새로 작성", "다시 작성하지 않음", "닫기", "아니오"];
    var buttons = document.querySelectorAll("button");
    for (var i = 0; i < buttons.length; i++) {
      var t = (buttons[i].textContent || "").trim();
      for (var j = 0; j < labels.length; j++) {
        if (t === labels[j] || t.indexOf(labels[j]) === 0) {
          buttons[i].click();
          await sleep(500);
        }
      }
    }
  }

  function findSaveButton(edoc) {
    var roots = [document];
    if (edoc) roots.push(edoc);
    for (var r = 0; r < roots.length; r++) {
      var btn =
        roots[r].querySelector('[data-click-area="tpb.save"]') ||
        roots[r].querySelector('[data-click-area="tpb.tempSave"]');
      if (btn) return btn;
      var buttons = roots[r].querySelectorAll("button");
      for (var i = 0; i < buttons.length; i++) {
        var label = (buttons[i].textContent || "").trim();
        if (label === "저장" || label === "임시저장") return buttons[i];
      }
    }
    return null;
  }

  function blocksToPlain(blocks) {
    var parts = [];
    for (var i = 0; i < blocks.length; i++) {
      var b = blocks[i];
      if (b.type === "text" || b.type === "quote") parts.push(b.text);
      else if (b.type === "divider") parts.push("───────────");
      else if (b.type === "map") parts.push("📍 " + (b.address || b.query));
    }
    return parts.join("\n\n");
  }

  var PLACEHOLDER_SNIPPETS = [
    "나를 돌아보는 회고",
    "제목을 입력",
    "#모두의회고",
  ];

  function isPlaceholderText(text) {
    var t = String(text || "").trim();
    if (!t || t === "제목") return true;
    for (var i = 0; i < PLACEHOLDER_SNIPPETS.length; i++) {
      if (t.indexOf(PLACEHOLDER_SNIPPETS[i]) !== -1) return true;
    }
    return false;
  }

  function verify(edoc, title, plainBody) {
    var titleEl = findTitleEl(edoc);
    var titleText = (titleEl && titleEl.innerText) || "";
    var titleOk =
      !title ||
      (!isPlaceholderText(titleText) &&
        titleText.indexOf(String(title).slice(0, 8)) !== -1);

    var main = edoc.querySelector(".se-main-container");
    var full = ((main && main.innerText) || "").trim();
    var snippet = String(plainBody || "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 15);

    var bodyOk = false;
    if (full && !isPlaceholderText(full) && full.replace(/\s/g, "").length > 30) {
      bodyOk = !snippet || full.indexOf(snippet) !== -1 || full.length > 100;
    }

    return { titleOk: titleOk, bodyOk: bodyOk, len: full.length, titleText: titleText };
  }

  async function fillDraft(payload) {
    logDebug("fillDraft start " + (inEditorFrame ? "editor-frame" : "top-frame"));
    var edoc = await waitForEditorDoc();
    logDebug("editor found");
    await sleep(1500);
    await dismissPopups();
    await sleep(400);

    var title = payload.title || "";
    var blocks =
      payload.blocks && payload.blocks.length ? payload.blocks : null;
    var plainBody = payload.content || (blocks ? blocksToPlain(blocks) : "");

    var titleEl = findTitleEl(edoc);
    if (titleEl && title) {
      await insertInto(edoc, titleEl, title);
      await sleep(600);
    }

    var bodyEl = findBodyEl(edoc);
    var main = edoc.querySelector(".se-main-container");
    if (main) {
      main.click();
      await sleep(250);
    }
    bodyEl = findBodyEl(edoc);

    if (blocks && blocks.length) {
      for (var i = 0; i < blocks.length; i++) {
        var block = blocks[i];
        bodyEl = findBodyEl(edoc);
        if (block.type === "text" || block.type === "quote") {
          await insertInto(edoc, bodyEl, block.text);
          await sleep(250);
        } else if (block.type === "divider") {
          await insertInto(edoc, bodyEl, "───────────");
          await sleep(150);
        } else if (block.type === "image") {
          await insertImage(edoc, block.url);
          await sleep(600);
        } else if (block.type === "map") {
          var mapLine = "📍 " + (block.address || block.query);
          if (block.naverMapUrl) mapLine += "\n" + block.naverMapUrl;
          await insertInto(edoc, bodyEl, mapLine);
          await sleep(250);
        }
      }
    } else if (plainBody && bodyEl) {
      await insertInto(edoc, bodyEl, plainBody);
      await sleep(400);
    }

    var check = verify(edoc, title, plainBody);
    if (!check.bodyOk && plainBody) {
      logDebug("retry body insert, len=" + check.len);
      bodyEl = findBodyEl(edoc);
      await insertInto(edoc, bodyEl, plainBody);
      await sleep(500);
      check = verify(edoc, title, plainBody);
    }

    if (!check.bodyOk) {
      throw new Error(
        "본문 입력 실패(길이 " +
          check.len +
          "). 제목=" +
          (check.titleText || "(없음)").slice(0, 20)
      );
    }

    var saveBtn = findSaveButton(edoc);
    if (saveBtn) {
      saveBtn.click();
      await sleep(2000);
    }

    logDebug("fillDraft done saved=" + !!saveBtn);
    return { saved: !!saveBtn, filled: check.bodyOk };
  }

  function sendResult(requestId, payload, attempt) {
    attempt = attempt || 0;
    try {
      chrome.runtime.sendMessage(
        { action: "draftResult", requestId: requestId, payload: payload },
        function () {
          if (chrome.runtime.lastError && attempt < 8) {
            setTimeout(function () {
              sendResult(requestId, payload, attempt + 1);
            }, 400);
          }
        }
      );
    } catch (e) {
      if (attempt < 8) {
        setTimeout(function () {
          sendResult(requestId, payload, attempt + 1);
        }, 400);
      }
    }
  }

  var busy = false;

  function acquireLock(requestId, callback) {
    chrome.storage.local.get(["autoblogFillLock"], function (data) {
      var lock = data.autoblogFillLock;
      if (
        lock &&
        lock.requestId === requestId &&
        Date.now() - (lock.at || 0) < 360000
      ) {
        callback(false);
        return;
      }
      chrome.storage.local.set(
        { autoblogFillLock: { requestId: requestId, at: Date.now() } },
        function () {
          callback(true);
        }
      );
    });
  }

  async function runFill(payload) {
    if (!payload || !payload.requestId) {
      return { ok: false, error: "요청 ID 없음" };
    }
    if (busy) return { ok: false, busy: true };

    if (!inEditorFrame && !isTop) {
      return { ok: false, error: "not-editor-frame" };
    }

    if (!inEditorFrame && isTop) {
      var edocNow = getEditorDoc();
      if (!edocNow) {
        return { ok: false, error: "editor-not-ready" };
      }
    }

    busy = true;

    try {
      var result = await fillDraft(payload);
      sendResult(payload.requestId, {
        ok: true,
        saved: result.saved,
        filled: result.filled,
      });
      chrome.storage.local.remove("autoblogFillPending");
      return { ok: true, version: EXT_VER };
    } catch (err) {
      var msg = err instanceof Error ? err.message : "저장 실패";
      logDebug("fillDraft error: " + msg);
      sendResult(payload.requestId, { ok: false, error: msg });
      return { ok: false, error: msg };
    } finally {
      busy = false;
    }
  }

  function tryRunFromStorage() {
    if (busy) return;
    if (!inEditorFrame && isTop && !getEditorDoc()) return;

    chrome.storage.local.get(["autoblogFillPending"], function (data) {
      var pending = data.autoblogFillPending;
      if (!pending || !pending.requestId) return;
      if (Date.now() - (pending.createdAt || 0) > 390000) {
        chrome.storage.local.remove("autoblogFillPending");
        return;
      }

      acquireLock(pending.requestId, function (got) {
        if (!got) return;
        if (inEditorFrame || getEditorDoc()) {
          runFill(pending);
        } else {
          chrome.storage.local.remove("autoblogFillLock");
        }
      });
    });
  }

  chrome.runtime.onMessage.addListener(function (message, _sender, sendResponse) {
    if (!message) return;

    if (message.action === "pingNaver") {
      sendResponse({
        ok: true,
        version: EXT_VER,
        frame: inEditorFrame ? "editor" : isTop ? "top" : "other",
      });
      return true;
    }

    if (message.action === "triggerFill") {
      tryRunFromStorage();
      sendResponse({ ok: true });
      return true;
    }

    if (message.action !== "fillDraft") return;

    acquireLock(message.requestId, function (got) {
      if (!got) {
        sendResponse({ ok: false, busy: true });
        return;
      }
      if (!(inEditorFrame || getEditorDoc())) {
        chrome.storage.local.remove("autoblogFillLock");
        sendResponse({ ok: false, error: "editor-not-ready" });
        return;
      }
      runFill(message).then(sendResponse);
    });

    return true;
  });

  logDebug("content-naver loaded " + (inEditorFrame ? "editor" : "top"));

  setInterval(tryRunFromStorage, 1500);
  setTimeout(tryRunFromStorage, 800);
  setTimeout(tryRunFromStorage, 3000);
  setTimeout(tryRunFromStorage, 6000);
  setTimeout(tryRunFromStorage, 12000);
})();
