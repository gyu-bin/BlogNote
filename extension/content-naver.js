(function () {
  var EXT_VER = "1.13.2";

  function sleep(ms) {
    return new Promise(function (r) {
      setTimeout(r, ms);
    });
  }

  // 2026 네이버 개편 후 DOM:
  //   .se-content > .se-canvas > .se-components-wrap
  //     > .se-component.se-documentTitle
  //     > .se-component.se-text
  // 구버전 .se-main-container 는 사라짐

  function frameHasEditor(doc) {
    doc = doc || document;
    return !!(
      doc.querySelector(".se-documentTitle") &&
      doc.querySelector(".se-text-paragraph")
    );
  }

  function getMainContainer(doc) {
    doc = doc || document;
    return (
      doc.querySelector(".se-canvas") ||
      doc.querySelector(".se-content") ||
      doc.querySelector(".se-container") ||
      doc.querySelector(".se-components-wrap")
    );
  }

  var inEditorFrame = frameHasEditor();
  var isTop = window.top === window.self;

  // top 또는 에디터 iframe만 유지 (광고 등 기타 iframe 제외)
  if (!inEditorFrame && !isTop) return;

  var frameKey = "__AUTO_BLOG_NAVER_" + (isTop ? "TOP" : "IFRAME") + "__";
  if (window[frameKey]) return;
  window[frameKey] = true;

  function logDebug(msg) {
    var line = "[AutoBlog " + EXT_VER + "] " + msg;
    try {
      console.log(line);
    } catch (e) {}
    try {
      chrome.storage.local.set({
        autoblogDebug: {
          at: Date.now(),
          msg: String(msg),
          href: location.href,
        },
      });
    } catch (e) {}
  }

  function getEditorDoc() {
    if (frameHasEditor(document)) return document;
    if (!isTop) return null;

    var mainFrame = document.getElementById("mainFrame");
    if (mainFrame) {
      try {
        var fd = mainFrame.contentDocument || mainFrame.contentWindow.document;
        if (frameHasEditor(fd)) return fd;
      } catch (e) {}
    }

    var iframes = document.querySelectorAll("iframe");
    for (var i = 0; i < iframes.length; i++) {
      try {
        var idoc = iframes[i].contentDocument;
        if (frameHasEditor(idoc)) return idoc;
      } catch (e2) {}
    }
    return null;
  }

  function waitForEditorDoc() {
    return new Promise(function (resolve) {
      function tick() {
        var edoc = getEditorDoc();
        if (edoc) {
          resolve(edoc);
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

    var ceList = el.querySelectorAll('[contenteditable="true"]');
    for (var i = 0; i < ceList.length; i++) {
      if (ceList[i].getBoundingClientRect().height > 0) return ceList[i];
    }

    var pm = el.querySelector(".ProseMirror");
    if (pm) return pm;

    return (
      el.querySelector(".se-text-paragraph") ||
      el.querySelector("[contenteditable='true']") ||
      el.querySelector("p") ||
      el
    );
  }

  function findTitleEl(edoc) {
    var titleComp = edoc.querySelector(".se-documentTitle");
    if (titleComp) {
      return findEditable(
        titleComp.querySelector(".se-title-text") ||
          titleComp.querySelector(".se-text-paragraph") ||
          titleComp
      );
    }
    return findEditable(
      edoc.querySelector(".se-title-text") ||
        edoc.querySelector(".se-title") ||
        edoc.querySelector("[placeholder*='제목']")
    );
  }

  function findBodyEl(edoc) {
    var main = getMainContainer(edoc);
    if (main) {
      var textComps = main.querySelectorAll(".se-component.se-text");
      for (var i = 0; i < textComps.length; i++) {
        if (textComps[i].closest(".se-documentTitle")) continue;
        var p =
          textComps[i].querySelector(".se-module-text") ||
          textComps[i].querySelector(".se-text-paragraph") ||
          textComps[i].querySelector("[contenteditable='true']");
        if (p) return findEditable(p);
      }
      var paragraphs = main.querySelectorAll(".se-text-paragraph");
      for (var j = 0; j < paragraphs.length; j++) {
        if (!paragraphs[j].closest(".se-documentTitle")) {
          return findEditable(paragraphs[j]);
        }
      }
    }
    return findEditable(edoc.querySelector(".se-text-paragraph"));
  }

  function isNodeInDoc(edoc, el) {
    if (!el || typeof el.isConnected === "boolean" && !el.isConnected) return false;
    try {
      var owner = el.ownerDocument;
      return owner === edoc || owner === document;
    } catch (e) {
      return false;
    }
  }

  function placeCaretAtEnd(edoc, el) {
    if (!isNodeInDoc(edoc, el)) return false;
    var doc = el.ownerDocument || edoc;
    var win = doc.defaultView;
    if (!win) {
      try { el.focus(); } catch (e) {}
      return false;
    }
    try {
      el.focus({ preventScroll: false });
      var range = doc.createRange();
      range.selectNodeContents(el);
      range.collapse(false);
      var sel = win.getSelection();
      if (!sel) return false;
      sel.removeAllRanges();
      sel.addRange(range);
      return true;
    } catch (e) {
      try { el.focus(); } catch (e2) {}
      return false;
    }
  }

  function clearElContent(edoc, el) {
    if (!isNodeInDoc(edoc, el)) return false;
    try {
      el.focus({ preventScroll: false });
      if (edoc.execCommand("selectAll", false, null)) {
        edoc.execCommand("delete", false, null);
        return true;
      }
    } catch (e) {}
    return false;
  }

  function dispatchPaste(el, text) {
    if (!el || text == null) return false;
    try {
      var dt = new DataTransfer();
      dt.setData("text/plain", String(text));
      dt.setData("text/html", String(text).replace(/\n/g, "<br>"));

      var evt = new ClipboardEvent("paste", {
        bubbles: true,
        cancelable: true,
        clipboardData: dt,
      });

      if (!evt.clipboardData) {
        try {
          Object.defineProperty(evt, "clipboardData", { value: dt, writable: false });
        } catch (e) {}
      }
      return el.dispatchEvent(evt);
    } catch (e) {
      logDebug("dispatchPaste error: " + e.message);
      return false;
    }
  }

  function dispatchBeforeInput(el, text) {
    if (!el || text == null) return false;
    try {
      var evt = new InputEvent("beforeinput", {
        inputType: "insertFromPaste",
        data: String(text),
        bubbles: true,
        cancelable: true,
      });
      return el.dispatchEvent(evt);
    } catch (e) {
      return false;
    }
  }

  function activateEl(el) {
    if (!el) return null;
    var mod = el.closest ? el.closest(".se-module-text") || el.closest(".se-module") : null;
    mod = mod || el;
    try { mod.scrollIntoView({ block: "center" }); } catch (e) {}
    mod.click();
    mod.focus();
    var para = mod.querySelector ? mod.querySelector(".se-text-paragraph") : null;
    para = para || mod;
    para.click();
    para.focus();
    return para;
  }

  function fireInput(target, inputType, data) {
    try {
      target.dispatchEvent(
        new InputEvent("beforeinput", {
          inputType: inputType,
          data: data,
          bubbles: true,
          cancelable: true,
        })
      );
    } catch (e) {}
    try {
      target.dispatchEvent(
        new InputEvent("input", { inputType: inputType, data: data, bubbles: true })
      );
    } catch (e2) {}
  }

  function textMatchesEl(el, plain) {
    var cur = (el.innerText || el.textContent || "").trim();
    if (!cur || isPlaceholderText(cur)) return false;
    var snippet = String(plain).replace(/\s+/g, " ").trim().slice(0, 12);
    return snippet.length > 0 && cur.indexOf(snippet) !== -1;
  }

  function waitForVisibleFields(edoc) {
    return new Promise(function (resolve) {
      function tick() {
        var titleEl = findTitleEl(edoc);
        var bodyEl = findBodyEl(edoc);
        if (titleEl && bodyEl) {
          var tr = titleEl.getBoundingClientRect();
          var br = bodyEl.getBoundingClientRect();
          if (tr.width > 8 && br.width > 8) {
            resolve({ titleEl: titleEl, bodyEl: bodyEl });
            return;
          }
        }
        setTimeout(tick, 400);
      }
      tick();
    });
  }

  function activateTitle(edoc, el) {
    var comp = (el.closest && el.closest(".se-documentTitle")) || el;
    var mod =
      comp.querySelector(".se-module-text.se-title-text") ||
      comp.querySelector(".se-module-text") ||
      el;
    try { mod.scrollIntoView({ block: "center" }); } catch (e) {}
    mod.click();
    mod.focus();
    var para = mod.querySelector(".se-text-paragraph") || mod;
    para.click();
    para.focus();
    return para;
  }

  function focusBodyTarget(edoc, el) {
    var bodyComp = el && el.closest ? el.closest(".se-component.se-text") : null;
    if (!bodyComp) {
      var comps = edoc.querySelectorAll(".se-canvas .se-component.se-text");
      for (var i = 0; i < comps.length; i++) {
        if (!comps[i].closest(".se-documentTitle")) {
          bodyComp = comps[i];
          break;
        }
      }
    }
    if (!bodyComp) return el;

    try { bodyComp.scrollIntoView({ block: "center" }); } catch (e) {}
    var ph = bodyComp.querySelector(".se-placeholder");
    var para = bodyComp.querySelector(".se-text-paragraph");
    if (ph) ph.click();
    if (para) para.click();

    var iframes = bodyComp.querySelectorAll("iframe");
    for (var j = 0; j < iframes.length; j++) {
      try {
        iframes[j].focus();
        var iwin = iframes[j].contentWindow;
        var idoc = iframes[j].contentDocument;
        if (iwin && idoc) {
          iwin.focus();
          var ce = idoc.querySelector('[contenteditable="true"]') || idoc.body;
          if (ce) {
            ce.focus();
            return ce;
          }
        }
      } catch (e2) {}
    }

    var ce2 = bodyComp.querySelector('[contenteditable="true"]');
    if (ce2) {
      ce2.focus();
      return ce2;
    }
    return para || el;
  }

  function activateBody(edoc, el) {
    var comp = (el.closest && el.closest(".se-component.se-text")) || el;
    if (comp.closest && comp.closest(".se-documentTitle")) {
      var comps = edoc.querySelectorAll(".se-canvas .se-component.se-text");
      for (var i = 0; i < comps.length; i++) {
        if (!comps[i].closest(".se-documentTitle")) {
          comp = comps[i];
          break;
        }
      }
    }
    var mod = comp.querySelector(".se-module-text") || comp;
    try { mod.scrollIntoView({ block: "center" }); } catch (e) {}
    var ph = comp.querySelector(".se-placeholder");
    if (ph) ph.click();
    mod.click();
    var para = mod.querySelector(".se-text-paragraph") || mod;
    para.click();
    para.focus();
    return para;
  }

  async function backspaceClear(edoc, target, count) {
    count = count || 60;
    try { target.focus(); } catch (e) {}
    for (var i = 0; i < count; i++) {
      try { edoc.execCommand("delete", false, null); } catch (e) {}
      if (i % 15 === 0) await sleep(15);
    }
    await sleep(100);
  }

  async function insertInto(edoc, el, text, field) {
    if (!el || !text) {
      logDebug("insertInto: skip");
      return false;
    }

    field = field || "body";
    var isBody = field === "body";
    var str = String(text);
    logDebug("insertInto " + field + " len=" + str.length);

    var target = field === "title" ? activateTitle(edoc, el) : activateBody(edoc, el);
    if (!target) return false;
    await sleep(isBody ? 350 : 200);

    if (!isBody) {
      try { edoc.execCommand("insertText", false, str); } catch (e) {}
      await sleep(300);
      if (textMatchesEl(target, str)) {
        logDebug("insert ok via execCommand");
        return true;
      }
      fireInput(target, "insertText", str);
      await sleep(400);
      if (textMatchesEl(target, str)) {
        logDebug("insert ok via InputEvent");
        return true;
      }
    }

    if (isBody) {
      target = activateBody(edoc, el) || target;
      await sleep(400);

      var mainPaste = await new Promise(function (resolve) {
        chrome.runtime.sendMessage(
          { action: "pasteBodyMain", content: str },
          function (resp) {
            if (chrome.runtime.lastError || !resp) {
              resolve(null);
              return;
            }
            resolve(resp);
          }
        );
      });
      if (mainPaste && mainPaste.ok && bodyMatchesContent(edoc, str)) {
        logDebug("insert ok via MAIN paste");
        return true;
      }

      try {
        dispatchPaste(target, str);
        await sleep(2200);
        if (bodyMatchesContent(edoc, str)) {
          logDebug("insert ok via dispatchPaste");
          return true;
        }
      } catch (e) {}

      try { edoc.execCommand("insertText", false, str.slice(0, 500)); } catch (e) {}
      await sleep(300);
      var chunkSize = 400;
      for (var ci = 500; ci < str.length; ci += chunkSize) {
        try { edoc.execCommand("insertText", false, str.slice(ci, ci + chunkSize)); } catch (e) {}
        await sleep(40);
      }
      await sleep(1000);
      if (bodyMatchesContent(edoc, str)) {
        logDebug("insert ok via insertText");
        return true;
      }
    }

    fireInput(target, "insertText", str);
    await sleep(400);
    if (textMatchesEl(target, str)) {
      logDebug("insert ok via InputEvent");
      return true;
    }

    try {
      var html = String(str)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/\n/g, "<br>");
      edoc.execCommand("insertHTML", false, html);
      await sleep(400);
      if (textMatchesEl(target, str)) {
        logDebug("insert ok via insertHTML");
        return true;
      }
    } catch (e) {}

    dispatchPaste(target, str);
    await sleep(400);
    if (textMatchesEl(target, str)) {
      logDebug("insert ok via paste");
      return true;
    }

    try { edoc.execCommand("insertText", false, str); } catch (e) {}
    await sleep(400);
    if (textMatchesEl(target, str)) {
      logDebug("insert ok via execCommand");
      return true;
    }

    logDebug("insert failed, got: " + (target.innerText || "").slice(0, 30));
    return false;
  }

  async function insertImage(edoc, url) {
    if (!url) return;
    try {
      var mime = "image/jpeg";
      var dataUrl = null;

      var fetched = await new Promise(function (resolve) {
        chrome.runtime.sendMessage(
          { action: "fetchImageBlob", url: url },
          function (resp) {
            if (chrome.runtime.lastError || !resp || !resp.ok) {
              resolve(null);
              return;
            }
            resolve(resp);
          }
        );
      });

      if (fetched && fetched.dataUrl) {
        dataUrl = fetched.dataUrl;
        mime = fetched.mime || mime;
      } else {
        var resp = await fetch(url);
        if (!resp.ok) return;
        var blob = await resp.blob();
        mime = blob.type || mime;
        dataUrl = await new Promise(function (resolve, reject) {
          var reader = new FileReader();
          reader.onload = function () { resolve(reader.result); };
          reader.onerror = reject;
          reader.readAsDataURL(blob);
        });
      }

      var mainResult = await new Promise(function (resolve) {
        chrome.runtime.sendMessage(
          { action: "insertImageMain", dataUrl: dataUrl, mime: mime },
          function (resp) {
            if (chrome.runtime.lastError || !resp) {
              resolve({ ok: false });
              return;
            }
            resolve(resp);
          }
        );
      });
      logDebug("insertImage main ok=" + !!(mainResult && mainResult.ok));
      if (mainResult && mainResult.ok) return;

      await focusBodyEnd(edoc);
      var el = findBodyEl(edoc);
      if (!el) return;
      var res2 = await fetch(dataUrl);
      var blob2 = await res2.blob();
      var dt = new DataTransfer();
      try {
        dt.items.add(new File([blob2], "image.jpg", { type: mime }));
      } catch (e) {}
      var evt = new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData: dt });
      el.dispatchEvent(evt);
      await sleep(2000);
    } catch (e) {
      logDebug("insertImage error: " + (e.message || "failed"));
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
      else if (b.type === "divider") parts.push("---");
      else if (b.type === "map") parts.push("📍 " + (b.address || b.query));
      else if (b.type === "table") {
        for (var r = 0; r < b.rows.length; r++) {
          parts.push("| " + b.rows[r].join(" | ") + " |");
        }
      }
    }
    return parts.join("\n\n");
  }

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function parseTableRows(lines) {
    return lines
      .filter(function (l) { return l.indexOf("|") !== -1; })
      .map(function (l) {
        return l.split("|").map(function (c) { return c.trim(); }).filter(Boolean);
      })
      .filter(function (r) {
        return r.length > 0 && !r.every(function (c) { return /^-+$/.test(c); });
      });
  }

  function tableRowsToHtml(rows) {
    if (!rows || !rows.length) return "";
    var html = '<table border="1" style="border-collapse:collapse;width:100%"><thead><tr>';
    for (var h = 0; h < rows[0].length; h++) {
      html += '<th style="border:1px solid #ddd;padding:8px">' + escapeHtml(rows[0][h]) + "</th>";
    }
    html += "</tr></thead><tbody>";
    for (var ri = 1; ri < rows.length; ri++) {
      html += "<tr>";
      for (var ci = 0; ci < rows[ri].length; ci++) {
        html += '<td style="border:1px solid #ddd;padding:8px">' + escapeHtml(rows[ri][ci]) + "</td>";
      }
      html += "</tr>";
    }
    html += "</tbody></table>";
    return html;
  }

  function textBlockToHtml(text) {
    var lines = String(text).split("\n");
    var parts = [];
    var tableBuf = [];

    function flushTable() {
      if (tableBuf.length >= 2) {
        var rows = parseTableRows(tableBuf);
        if (rows.length) parts.push(tableRowsToHtml(rows));
      } else {
        for (var ti = 0; ti < tableBuf.length; ti++) {
          if (tableBuf[ti].trim()) {
            parts.push('<p style="margin:0 0 8px 0">' + escapeHtml(tableBuf[ti]) + "</p>");
          }
        }
      }
      tableBuf = [];
    }

    for (var i = 0; i < lines.length; i++) {
      var trimmed = lines[i].trim();
      if (trimmed.indexOf("|") === 0 && trimmed.indexOf("|", 1) !== -1) {
        tableBuf.push(trimmed);
        continue;
      }
      if (tableBuf.length) flushTable();
      if (!trimmed) {
        parts.push("<br>");
        continue;
      }
      parts.push('<p style="margin:0 0 8px 0">' + escapeHtml(trimmed) + "</p>");
    }
    if (tableBuf.length) flushTable();
    return parts.join("");
  }

  async function focusBodyEnd(edoc) {
    var el = findBodyEl(edoc);
    if (!el) return null;
    var target = activateBody(edoc, el);
    placeCaretAtEnd(edoc, target);
    await sleep(150);
    return target;
  }

  function dispatchPasteHtml(el, html, plain) {
    if (!el || html == null) return false;
    try {
      var dt = new DataTransfer();
      dt.setData("text/plain", String(plain != null ? plain : html.replace(/<[^>]+>/g, "\n")));
      dt.setData("text/html", String(html));
      var evt = new ClipboardEvent("paste", {
        bubbles: true,
        cancelable: true,
        clipboardData: dt,
      });
      if (!evt.clipboardData) {
        try {
          Object.defineProperty(evt, "clipboardData", { value: dt, writable: false });
        } catch (e) {}
      }
      return el.dispatchEvent(evt);
    } catch (e) {
      logDebug("dispatchPasteHtml error: " + e.message);
      return false;
    }
  }

  function mainWorldPasteHtml(html, plain) {
    return new Promise(function (resolve) {
      chrome.runtime.sendMessage(
        { action: "pasteHtmlMain", html: html, plain: plain },
        function (resp) {
          if (chrome.runtime.lastError || !resp) {
            resolve({ ok: false });
            return;
          }
          resolve(resp);
        }
      );
    });
  }

  async function pasteHtml(edoc, html, plain) {
    plain = plain != null ? String(plain) : html.replace(/<[^>]+>/g, "\n");
    var win = edoc.defaultView;
    try {
      if (win) win.focus();
    } catch (e) {}
    await sleep(80);

    var result = await mainWorldPasteHtml(html, plain);
    if (result && result.ok) {
      await sleep(700);
      return true;
    }

    var target = await focusBodyEnd(edoc);
    if (!target) return false;
    dispatchPasteHtml(target, html, plain);
    try {
      edoc.execCommand("insertHTML", false, html);
    } catch (e2) {}
    await sleep(700);
    return true;
  }

  async function insertDivider(edoc) {
    await pasteHtml(edoc, "<hr>", "\n---\n");
  }

  async function insertBlocksInOrder(edoc, bodyEl, blocks) {
    activateBody(edoc, bodyEl);
    await sleep(400);

    for (var i = 0; i < blocks.length; i++) {
      var block = blocks[i];
      logDebug("block " + i + " type=" + block.type);

      if (block.type === "text") {
        await pasteHtml(edoc, textBlockToHtml(block.text), block.text);
        await sleep(350);
      } else if (block.type === "image") {
        await insertImage(edoc, block.url);
        await sleep(1000);
      } else if (block.type === "divider") {
        await insertDivider(edoc);
        await sleep(250);
      } else if (block.type === "quote") {
        var qhtml =
          '<blockquote style="border-left:4px solid #ccc;padding:8px 12px;margin:8px 0;color:#444">' +
          escapeHtml(block.text).replace(/\n/g, "<br>") +
          "</blockquote>";
        await pasteHtml(edoc, qhtml, block.text);
        await sleep(350);
      } else if (block.type === "map") {
        var mapText = "📍 " + (block.address || block.query);
        if (block.naverMapUrl) {
          await pasteHtml(
            edoc,
            '<p><a href="' + escapeHtml(block.naverMapUrl) + '">' + escapeHtml(mapText) + "</a></p>",
            mapText
          );
        } else {
          await pasteHtml(edoc, "<p>" + escapeHtml(mapText) + "</p>", mapText);
        }
        await sleep(350);
      } else if (block.type === "table") {
        await pasteHtml(edoc, tableRowsToHtml(block.rows), blocksToPlain([block]));
        await sleep(350);
      }
    }
  }

  function countExpectedImages(blocks) {
    if (!blocks) return 0;
    var n = 0;
    for (var i = 0; i < blocks.length; i++) {
      if (blocks[i].type === "image") n++;
    }
    return n;
  }

  function countEditorImages(edoc) {
    var canvas = edoc.querySelector(".se-canvas");
    if (!canvas) return 0;
    return canvas.querySelectorAll(
      ".se-component.se-image, .se-image-resource, img.se-image"
    ).length;
  }

  var PLACEHOLDER_SNIPPETS = ["나를 돌아보는 회고", "제목을 입력", "#모두의회고"];

  function isPlaceholderText(text) {
    var t = String(text || "").trim();
    if (!t || t === "제목") return true;
    for (var i = 0; i < PLACEHOLDER_SNIPPETS.length; i++) {
      if (t.indexOf(PLACEHOLDER_SNIPPETS[i]) !== -1) return true;
    }
    return false;
  }

  function readBodyText(edoc) {
    var canvas = edoc.querySelector(".se-canvas");
    if (!canvas) return "";
    var comps = canvas.querySelectorAll(".se-component.se-text");
    var chunks = [];
    for (var i = 0; i < comps.length; i++) {
      if (comps[i].closest(".se-documentTitle")) continue;
      var t = (comps[i].innerText || comps[i].textContent || "").trim();
      if (t) chunks.push(t);
    }
    if (chunks.length) return chunks.join("\n");
    return (canvas.innerText || canvas.textContent || "").trim();
  }

  function bodyMatchesContent(edoc, plainBody) {
    var actual = readBodyText(edoc).replace(/\s+/g, " ").trim();
    var expected = String(plainBody || "").replace(/\s+/g, " ").trim();
    if (!actual || !expected) return false;
    if (isPlaceholderText(actual)) return false;

    var aLen = actual.replace(/\s/g, "").length;
    var eLen = expected.replace(/\s/g, "").length;
    if (aLen < 60) return false;
    if (eLen > 400 && aLen < Math.floor(eLen * 0.7)) return false;

    var probes = [0, 40, 120, 240, 400, 800, 1200];
    var hits = 0;
    for (var p = 0; p < probes.length; p++) {
      var snip = expected.slice(probes[p], probes[p] + 18).trim();
      if (snip.length >= 6 && actual.indexOf(snip) !== -1) hits++;
    }
    return hits >= 2 || aLen >= Math.floor(eLen * 0.85);
  }

  function verify(edoc, title, plainBody, expectedImages) {
    var titleEl = findTitleEl(edoc);
    var titleText = (titleEl && titleEl.innerText) || "";
    var titleOk = !title || (!isPlaceholderText(titleText) &&
      titleText.indexOf(String(title).slice(0, 8)) !== -1);

    var full = readBodyText(edoc);
    var bodyOk = !plainBody || bodyMatchesContent(edoc, plainBody);
    var imgCount = countEditorImages(edoc);
    var imagesOk = !expectedImages || imgCount >= expectedImages;
    return {
      titleOk: titleOk,
      bodyOk: bodyOk && imagesOk,
      imagesOk: imagesOk,
      imgCount: imgCount,
      len: full.length,
      titleText: titleText,
    };
  }

  async function fillDraft(payload) {
    logDebug("fillDraft start " + (isTop ? "top" : "iframe") + "-editor");
    var edoc = inEditorFrame ? document : await waitForEditorDoc();
    logDebug("editor found");
    await sleep(2500);
    await dismissPopups();
    await sleep(600);

    var fields = await waitForVisibleFields(edoc);
    var titleEl = fields.titleEl;
    var bodyEl = fields.bodyEl;

    var title = payload.skipTitle ? "" : (payload.title || "");
    var blocks = payload.blocks && payload.blocks.length ? payload.blocks : null;
    var plainBody = payload.content || (blocks ? blocksToPlain(blocks) : "");
    var expectedImages = countExpectedImages(blocks);

    var titleAlready =
      titleEl &&
      title &&
      !isPlaceholderText((titleEl.innerText || "").trim()) &&
      (titleEl.innerText || "").indexOf(String(title).slice(0, 8)) !== -1;

    bodyEl = findBodyEl(edoc) || bodyEl;

    if (blocks && blocks.length && bodyEl) {
      logDebug("inserting blocks count=" + blocks.length + " images=" + expectedImages);
      await insertBlocksInOrder(edoc, bodyEl, blocks);
      await sleep(800);
    } else if (plainBody && bodyEl) {
      logDebug("inserting body plain len=" + plainBody.length);
      await insertInto(edoc, bodyEl, plainBody, "body");
      await sleep(1000);
    }

    if (titleEl && title && !titleAlready) {
      logDebug("inserting title");
      var titleOk = await insertInto(edoc, titleEl, title, "title");
      if (!titleOk) {
        await sleep(500);
        titleOk = await insertInto(edoc, titleEl, title, "title");
      }
      logDebug("title result=" + titleOk);
      await sleep(600);
    }

    var check = verify(edoc, title, plainBody, expectedImages);
    if (!check.titleOk && title && titleEl) {
      logDebug("retry title");
      await insertInto(edoc, titleEl, title, "title");
      await sleep(500);
      check = verify(edoc, title, plainBody, expectedImages);
    }

    if (!check.bodyOk && blocks && blocks.length) {
      logDebug("retry blocks, len=" + check.len + " imgs=" + check.imgCount);
      await insertBlocksInOrder(edoc, bodyEl, blocks);
      await sleep(800);
      check = verify(edoc, title, plainBody, expectedImages);
    } else if (!check.bodyOk && plainBody) {
      logDebug("retry body insert, len=" + check.len);
      bodyEl = findBodyEl(edoc);
      await insertInto(edoc, bodyEl, plainBody, "body");
      await sleep(500);
      check = verify(edoc, title, plainBody, expectedImages);
    }

    if (!check.titleOk && title) {
      throw new Error("제목 입력 실패: " + (check.titleText || "(없음)").slice(0, 20));
    }

    if (!check.bodyOk) {
      var imgMsg = expectedImages ? " 이미지=" + check.imgCount + "/" + expectedImages : "";
      throw new Error("본문 입력 실패(길이 " + check.len + imgMsg + "). 제목=" +
        (check.titleText || "(없음)").slice(0, 20));
    }

    var saveBtn = findSaveButton(edoc);
    if (saveBtn) { saveBtn.click(); await sleep(2000); }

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
            setTimeout(function () { sendResult(requestId, payload, attempt + 1); }, 400);
          }
        }
      );
    } catch (e) {
      if (attempt < 8) {
        setTimeout(function () { sendResult(requestId, payload, attempt + 1); }, 400);
      }
    }
  }

  var busy = false;
  var abortedRequestIds = {};

  function isRequestDone(requestId, callback) {
    if (abortedRequestIds[requestId]) {
      callback(true);
      return;
    }
    chrome.storage.local.get(["autoblogFillComplete"], function (data) {
      var done = data.autoblogFillComplete;
      callback(!!(done && done.requestId === requestId));
    });
  }

  function acquireLock(requestId, callback) {
    if (busy) {
      callback(false);
      return;
    }
    chrome.storage.local.set(
      { autoblogFillLock: { requestId: requestId, at: Date.now() } },
      function () { callback(true); }
    );
  }

  async function runFill(payload) {
    if (!payload || !payload.requestId) return { ok: false, error: "요청 ID 없음" };
    if (busy) return { ok: false, busy: true };

    var alreadyDone = await new Promise(function (resolve) {
      isRequestDone(payload.requestId, resolve);
    });
    if (alreadyDone) {
      logDebug("runFill skipped — already complete");
      return { ok: true, skipped: true };
    }

    if (!inEditorFrame && !getEditorDoc()) return { ok: false, error: "editor-not-ready" };

    busy = true;
    try {
      var result = await fillDraft(payload);
      sendResult(payload.requestId, { ok: true, saved: result.saved, filled: result.filled });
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

  chrome.runtime.onMessage.addListener(function (message, _sender, sendResponse) {
    if (!message) return;

    if (message.action === "fillAborted") {
      if (message.requestId) abortedRequestIds[message.requestId] = true;
      busy = false;
      sendResponse({ ok: true });
      return true;
    }

    if (message.action === "pingNaver") {
      sendResponse({ ok: true, version: EXT_VER, frame: inEditorFrame ? "editor" : isTop ? "top" : "other" });
      return true;
    }

    if (message.action !== "fillDraft") return;

    if (!message.fallbackOnly && !message.primary) {
      sendResponse({ ok: true, skipped: true, reason: "main-world" });
      return true;
    }

    isRequestDone(message.requestId, function (done) {
      if (done) {
        sendResponse({ ok: true, skipped: true, reason: "complete" });
        return;
      }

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
        sendResponse({ ok: true, accepted: true });
        runFill(message);
      });
    });

    return true;
  });

  logDebug("content-naver loaded " + (isTop ? "top" : "iframe"));
})();