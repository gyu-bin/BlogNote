(function () {
  var EXT_VER = "1.6.1";

  if (window.top !== window.self) return;
  if (window.__AUTO_BLOG_NAVER_WRITE__) return;
  window.__AUTO_BLOG_NAVER_WRITE__ = true;

  function sleep(ms) {
    return new Promise(function (r) {
      setTimeout(r, ms);
    });
  }

  function isLikelyWriteUrl() {
    var href = location.href;
    return /postwrite|PostWrite|Redirect=Write|redirect=Write|BlogWrite|RabbitWrite/i.test(
      href
    );
  }

  function queryInDoc(doc, sel) {
    try {
      return doc.querySelector(sel);
    } catch (e) {
      return null;
    }
  }

  function getEditorDoc() {
    if (
      queryInDoc(document, ".se-main-container") ||
      queryInDoc(document, ".se-title-text") ||
      queryInDoc(document, ".se-documentTitle")
    ) {
      return document;
    }

    var mainFrame = document.getElementById("mainFrame");
    if (mainFrame) {
      try {
        var fd =
          mainFrame.contentDocument || mainFrame.contentWindow.document;
        if (
          fd &&
          (queryInDoc(fd, ".se-main-container") ||
            queryInDoc(fd, ".se-title-text") ||
            queryInDoc(fd, ".se-documentTitle"))
        ) {
          return fd;
        }
      } catch (e) {
        // ignore
      }
    }

    var iframes = document.querySelectorAll("iframe");
    for (var i = 0; i < iframes.length; i++) {
      try {
        var idoc = iframes[i].contentDocument;
        if (
          idoc &&
          (queryInDoc(idoc, ".se-main-container") ||
            queryInDoc(idoc, ".se-title-text"))
        ) {
          return idoc;
        }
      } catch (e2) {
        // ignore
      }
    }
    return null;
  }

  function waitForEditorDoc(timeoutMs) {
    timeoutMs = timeoutMs || 240000;
    return new Promise(function (resolve, reject) {
      var start = Date.now();
      function tick() {
        var edoc = getEditorDoc();
        if (
          edoc &&
          edoc.querySelector(".se-main-container") &&
          (edoc.querySelector(".se-title-text") ||
            edoc.querySelector(".se-documentTitle"))
        ) {
          resolve(edoc);
          return;
        }
        if (Date.now() - start > timeoutMs) {
          reject(
            new Error(
              "스마트에디터를 찾지 못했습니다. 네이버 글쓰기 페이지인지 확인해 주세요."
            )
          );
          return;
        }
        setTimeout(tick, 500);
      }
      tick();
    });
  }

  function findEditableRoot(el) {
    if (!el) return null;
    if (el.isContentEditable) return el;
    var inner =
      el.querySelector("[contenteditable='true']") ||
      el.querySelector(".se-text-paragraph") ||
      el.querySelector("p") ||
      el;
    return inner;
  }

  function findTitleEl(edoc) {
    return findEditableRoot(
      edoc.querySelector(".se-title-text") ||
        edoc.querySelector(".se-documentTitle") ||
        edoc.querySelector(".se-title .se-text-paragraph") ||
        edoc.querySelector("[placeholder*='제목']")
    );
  }

  function findBodyEl(edoc) {
    var main = edoc.querySelector(".se-main-container");
    if (main) {
      var inMain =
        main.querySelector(".se-text-paragraph") ||
        main.querySelector("[contenteditable='true']");
      if (inMain) return findEditableRoot(inMain);
    }
    return findEditableRoot(
      edoc.querySelector(".se-component.se-text .se-text-paragraph") ||
        edoc.querySelector(".se-text-paragraph")
    );
  }

  async function focusEditable(edoc, el) {
    if (!el) return;
    try {
      el.scrollIntoView({ block: "center", behavior: "instant" });
    } catch (e) {
      // ignore
    }
    el.dispatchEvent(
      new MouseEvent("mousedown", { bubbles: true, cancelable: true, view: edoc.defaultView })
    );
    el.dispatchEvent(
      new MouseEvent("mouseup", { bubbles: true, cancelable: true, view: edoc.defaultView })
    );
    el.click();
    el.focus();
    await sleep(350);
  }

  async function typeText(edoc, el, text) {
    var win = edoc.defaultView || window;
    var str = String(text);
    for (var i = 0; i < str.length; i++) {
      var ch = str.charAt(i);
      if (ch === "\n") {
        el.dispatchEvent(
          new KeyboardEvent("keydown", {
            key: "Enter",
            code: "Enter",
            keyCode: 13,
            which: 13,
            bubbles: true,
            cancelable: true,
          })
        );
        await sleep(30);
        continue;
      }
      try {
        el.dispatchEvent(
          new InputEvent("beforeinput", {
            bubbles: true,
            cancelable: true,
            inputType: "insertText",
            data: ch,
          })
        );
      } catch (e1) {
        // ignore
      }
      edoc.execCommand("insertText", false, ch);
      await sleep(8);
    }
    await sleep(200);
  }

  async function insertInto(edoc, el, text) {
    if (!el || !text) return;
    await focusEditable(edoc, el);

    try {
      await navigator.clipboard.writeText(String(text));
      await sleep(250);
      if (edoc.execCommand("paste")) {
        await sleep(800);
        return;
      }
    } catch (e1) {
      // fallback
    }

    try {
      var dt = new DataTransfer();
      dt.setData("text/plain", String(text));
      var pasted = el.dispatchEvent(
        new ClipboardEvent("paste", {
          bubbles: true,
          cancelable: true,
          clipboardData: dt,
        })
      );
      if (pasted !== false) {
        await sleep(800);
        return;
      }
    } catch (e2) {
      // fallback
    }

    await typeText(edoc, el, text);
  }

  async function insertImage(edoc, url) {
    if (!url) return;
    try {
      var resp = await fetch(url);
      if (!resp.ok) return;
      var blob = await resp.blob();
      var el = findBodyEl(edoc);
      if (!el) return;
      await focusEditable(edoc, el);

      var type = blob.type || "image/jpeg";
      var item = {};
      item[type] = blob;
      await navigator.clipboard.write([new ClipboardItem(item)]);
      await sleep(300);
      edoc.execCommand("paste");
      await sleep(1800);
    } catch (e) {
      // ignore
    }
  }

  async function dismissPopups(edoc) {
    var roots = [document, edoc];
    var labels = [
      "취소",
      "새로 작성",
      "다시 작성하지 않음",
      "닫기",
      "아니오",
      "확인",
    ];
    for (var r = 0; r < roots.length; r++) {
      var buttons = roots[r].querySelectorAll("button, [role='button']");
      for (var i = 0; i < buttons.length; i++) {
        var t = (buttons[i].textContent || "").trim();
        for (var j = 0; j < labels.length; j++) {
          if (t.indexOf(labels[j]) !== -1) {
            buttons[i].click();
            await sleep(600);
          }
        }
      }
    }
  }

  function findSaveButton() {
    var btn =
      document.querySelector('[data-click-area="tpb.save"]') ||
      document.querySelector('[data-click-area="tpb.tempSave"]') ||
      document.querySelector('[data-click-area="tpb.draft"]');
    if (btn) return btn;

    var edoc = getEditorDoc();
    if (edoc && edoc !== document) {
      btn =
        edoc.querySelector('[data-click-area="tpb.save"]') ||
        edoc.querySelector('[data-click-area="tpb.tempSave"]');
      if (btn) return btn;
    }

    var buttons = document.querySelectorAll("button");
    for (var i = 0; i < buttons.length; i++) {
      var label = (buttons[i].textContent || "").trim();
      if (label === "임시저장" || label === "저장") return buttons[i];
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

  function verify(edoc, title, plainBody) {
    var main = edoc.querySelector(".se-main-container");
    var full = (main ? main.innerText : edoc.body.innerText) || "";
    var titleEl = findTitleEl(edoc);
    var titleText = titleEl ? titleEl.innerText || "" : "";
    var titleOk =
      !title || titleText.indexOf(String(title).slice(0, 10)) !== -1;
    var snippet = String(plainBody || "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 20);
    var bodyOk = full.replace(/\s/g, "").length > 40;
    if (snippet && bodyOk) {
      bodyOk = full.indexOf(snippet) !== -1 || full.length > 120;
    }
    return { titleOk: titleOk, bodyOk: bodyOk, len: full.length };
  }

  async function fillDraft(payload) {
    var edoc = await waitForEditorDoc();
    await sleep(2500);
    await dismissPopups(edoc);
    await sleep(500);
    await dismissPopups(document);
    await sleep(400);

    var title = payload.title || "";
    var blocks =
      payload.blocks && payload.blocks.length ? payload.blocks : null;
    var plainBody = payload.content || (blocks ? blocksToPlain(blocks) : "");

    var titleEl = findTitleEl(edoc);
    if (titleEl && title) {
      await insertInto(edoc, titleEl, title);
      await sleep(900);
    }

    var bodyEl = findBodyEl(edoc);
    var main = edoc.querySelector(".se-main-container");
    if (main) {
      main.click();
      await sleep(350);
    }
    bodyEl = findBodyEl(edoc);

    if (blocks && blocks.length) {
      for (var i = 0; i < blocks.length; i++) {
        var block = blocks[i];
        bodyEl = findBodyEl(edoc);
        if (block.type === "text" || block.type === "quote") {
          await insertInto(edoc, bodyEl, block.text);
          await sleep(300);
        } else if (block.type === "divider") {
          await insertInto(edoc, bodyEl, "───────────");
          await sleep(180);
        } else if (block.type === "image") {
          await insertImage(edoc, block.url);
          await sleep(700);
        } else if (block.type === "map") {
          var mapLine = "📍 " + (block.address || block.query);
          if (block.naverMapUrl) mapLine += "\n" + block.naverMapUrl;
          await insertInto(edoc, bodyEl, mapLine);
          await sleep(300);
        }
      }
    } else if (plainBody && bodyEl) {
      await insertInto(edoc, bodyEl, plainBody);
      await sleep(500);
    }

    var check = verify(edoc, title, plainBody);
    if (!check.bodyOk && plainBody) {
      bodyEl = findBodyEl(edoc);
      await insertInto(edoc, bodyEl, plainBody);
      await sleep(700);
      check = verify(edoc, title, plainBody);
    }

    var saveBtn = findSaveButton();
    if (saveBtn) {
      saveBtn.click();
      await sleep(2500);
    }

    if (!check.bodyOk) {
      throw new Error(
        "본문 입력 확인 실패(길이 " + check.len + "). 네이버 탭을 확인해 주세요."
      );
    }

    return { saved: !!saveBtn, filled: check.bodyOk };
  }

  function sendResult(requestId, resultPayload) {
    try {
      chrome.runtime.sendMessage({
        action: "draftResult",
        requestId: requestId,
        payload: resultPayload,
      });
    } catch (e) {
      // ignore
    }
  }

  var busy = false;
  var lastRequestId = null;

  async function runFill(payload) {
    if (!payload || !payload.requestId) {
      return { ok: false, error: "요청 ID 없음" };
    }
    if (busy && lastRequestId === payload.requestId) {
      return { ok: true, duplicate: true };
    }
    if (busy) return { ok: false, busy: true };

    busy = true;
    lastRequestId = payload.requestId;

    try {
      var result = await fillDraft(payload);
      sendResult(payload.requestId, {
        ok: true,
        saved: result.saved,
        filled: result.filled,
      });
      return { ok: true, version: EXT_VER };
    } catch (err) {
      var msg = err instanceof Error ? err.message : "저장 실패";
      sendResult(payload.requestId, { ok: false, error: msg });
      return { ok: false, error: msg };
    } finally {
      busy = false;
    }
  }

  chrome.runtime.onMessage.addListener(function (message, _sender, sendResponse) {
    if (!message) return;

    if (message.action === "pingNaver") {
      sendResponse({ ok: true, version: EXT_VER, writeUrl: isLikelyWriteUrl() });
      return true;
    }

    if (message.action !== "fillDraft") return;

    runFill(message).then(function (res) {
      sendResponse(res);
    });

    return true;
  });

  function pollPendingFromStorage() {
    if (busy) return;
    try {
      chrome.storage.local.get(["autoblogFillPending"], function (data) {
        var pending = data.autoblogFillPending;
        if (!pending || !pending.requestId) return;
        if (Date.now() - (pending.createdAt || 0) > 390000) {
          chrome.storage.local.remove("autoblogFillPending");
          return;
        }
        runFill(pending);
      });
    } catch (e) {
      // ignore
    }
  }

  setInterval(pollPendingFromStorage, 2000);
  setTimeout(pollPendingFromStorage, 1500);
  setTimeout(pollPendingFromStorage, 5000);
  setTimeout(pollPendingFromStorage, 10000);
})();
