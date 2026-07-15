/**
 * 네이버 스마트에디터 ONE (2026 DOM) — MAIN world 주입용
 */
var AUTO_BLOG_VER = "1.13.2";

function autoblogSleep(ms) {
  return new Promise(function (r) {
    setTimeout(r, ms);
  });
}

function autoblogFillNaverEditor(payload) {
  if (typeof autoblogFillNaverEditorAsync === "function") {
    return autoblogFillNaverEditorAsync(payload);
  }
  return null;
}

async function autoblogFillNaverEditorAsync(payload) {
  var PLACEHOLDERS = [
    "나를 돌아보는 회고",
    "#모두의회고",
    "제목을 입력",
  ];

  if (window.top !== window.self) return null;

  function isPlaceholder(text) {
    var t = String(text || "").trim();
    if (!t || t === "제목") return true;
    for (var i = 0; i < PLACEHOLDERS.length; i++) {
      if (t.indexOf(PLACEHOLDERS[i]) !== -1) return true;
    }
    return false;
  }

  function readComponent(comp) {
    if (!comp) return "";
    var mod =
      comp.querySelector(".se-module-text") ||
      comp.querySelector(".se-text-paragraph") ||
      comp;
    return (mod.innerText || mod.textContent || "").trim();
  }

  function textMatchesComponent(comp, plain) {
    var cur = readComponent(comp);
    if (!cur || isPlaceholder(cur)) return false;
    var snippet = String(plain).replace(/\s+/g, " ").trim().slice(0, 12);
    return snippet.length > 0 && cur.indexOf(snippet) !== -1;
  }

  function findCEInComponent(comp) {
    if (!comp) return null;
    var ce = comp.querySelector('[contenteditable="true"]');
    if (ce) return ce;
    var pm = comp.querySelector(".ProseMirror");
    if (pm) return pm;
    if (
      document.activeElement &&
      comp.contains(document.activeElement) &&
      document.activeElement.isContentEditable
    ) {
      return document.activeElement;
    }
    var all = document.querySelectorAll('[contenteditable="true"]');
    for (var i = 0; i < all.length; i++) {
      if (comp.contains(all[i])) return all[i];
    }
    return comp.querySelector(".se-text-paragraph") || null;
  }

  async function activateComponent(comp) {
    if (!comp) return null;
    var mod = comp.querySelector(".se-module-text") || comp;
    var para = comp.querySelector(".se-text-paragraph") || mod;

    for (var attempt = 0; attempt < 20; attempt++) {
      try {
        comp.scrollIntoView({ block: "center" });
      } catch (e) {}

      mod.dispatchEvent(
        new MouseEvent("mousedown", { bubbles: true, cancelable: true, view: window })
      );
      mod.dispatchEvent(
        new MouseEvent("mouseup", { bubbles: true, cancelable: true, view: window })
      );
      mod.click();
      para.click();
      await autoblogSleep(280);

      var ce = findCEInComponent(comp);
      if (ce) {
        ce.focus();
        try {
          var sel = window.getSelection();
          var range = document.createRange();
          range.selectNodeContents(ce);
          sel.removeAllRanges();
          sel.addRange(range);
        } catch (e2) {}
        return ce;
      }
      await autoblogSleep(350);
    }
    return findCEInComponent(comp);
  }

  async function clearTarget(target) {
    if (!target) return;
    target.focus();
    try {
      document.execCommand("selectAll", false, null);
      document.execCommand("delete", false, null);
    } catch (e) {}
    await autoblogSleep(100);
  }

  async function insertToComponent(comp, text, isBody) {
    if (!comp || !text) return false;
    var str = String(text);
    var ce = await activateComponent(comp);
    if (!ce) {
      console.log("[AutoBlog " + AUTO_BLOG_VER + "] no CE for component");
      return false;
    }

    await clearTarget(ce);

    if (!isBody) {
      try {
        document.execCommand("insertText", false, str);
        await autoblogSleep(400);
        if (textMatchesComponent(comp, str)) return true;
      } catch (e) {}
    }

    if (isBody) {
      try {
        await navigator.clipboard.writeText(str);
        await autoblogSleep(100);
        ce.focus();
        document.execCommand("paste");
        await autoblogSleep(700);
        if (textMatchesComponent(comp, str)) return true;
      } catch (e) {}
    }

    try {
      ce.dispatchEvent(
        new InputEvent("beforeinput", {
          inputType: "insertFromPaste",
          data: str,
          bubbles: true,
          cancelable: true,
        })
      );
      ce.dispatchEvent(
        new InputEvent("input", { inputType: "insertFromPaste", data: str, bubbles: true })
      );
      await autoblogSleep(400);
      if (textMatchesComponent(comp, str)) return true;
    } catch (e2) {}

    try {
      document.execCommand("insertText", false, str);
      await autoblogSleep(400);
    } catch (e3) {}

    var ok = textMatchesComponent(comp, str);
    console.log(
      "[AutoBlog " + AUTO_BLOG_VER + "] insert",
      ok ? "ok" : "fail",
      "ce=" + !!ce.isContentEditable,
      "preview=" + readComponent(comp).slice(0, 30)
    );
    return ok;
  }

  function dismissPopups() {
    var labels = ["취소", "새로 작성", "다시 작성하지 않음", "닫기", "아니오"];
    var buttons = document.querySelectorAll("button");
    for (var i = 0; i < buttons.length; i++) {
      var t = (buttons[i].textContent || "").trim();
      for (var j = 0; j < labels.length; j++) {
        if (t === labels[j] || t.indexOf(labels[j]) === 0) buttons[i].click();
      }
    }
  }

  function getBodyComponent() {
    var main =
      document.querySelector(".se-canvas") ||
      document.querySelector(".se-content");
    if (!main) return null;
    var comps = main.querySelectorAll(".se-component.se-text");
    for (var i = 0; i < comps.length; i++) {
      if (!comps[i].closest(".se-documentTitle")) return comps[i];
    }
    return null;
  }

  function waitForEditor() {
    return new Promise(function (resolve, reject) {
      var tries = 0;
      function tick() {
        var titleComp = document.querySelector(".se-documentTitle");
        var bodyComp = getBodyComponent();
        if (
          titleComp &&
          bodyComp &&
          titleComp.getBoundingClientRect().width > 8 &&
          bodyComp.getBoundingClientRect().width > 8
        ) {
          resolve({ titleComp: titleComp, bodyComp: bodyComp });
          return;
        }
        tries++;
        if (tries > 120) {
          reject(new Error("editor timeout"));
          return;
        }
        setTimeout(tick, 500);
      }
      tick();
    });
  }

  try {
    window.focus();
  } catch (e) {}

  var statusBanner = document.createElement("div");
  statusBanner.textContent = "AutoBlog — 제목·본문 입력 중...";
  statusBanner.style.cssText =
    "position:fixed;top:0;left:0;right:0;z-index:2147483647;background:#ff6b00;color:#fff;padding:10px;text-align:center;font-size:14px;font-weight:600;";
  try {
    document.body.appendChild(statusBanner);
  } catch (e) {}

  var title = payload.title || "";
  var content = payload.content || "";
  if (!content && payload.blocks && payload.blocks.length) {
    var parts = [];
    for (var b = 0; b < payload.blocks.length; b++) {
      var block = payload.blocks[b];
      if (block.type === "text" || block.type === "quote") parts.push(block.text);
      else if (block.type === "divider") parts.push("───────────");
      else if (block.type === "map")
        parts.push("📍 " + (block.address || block.query));
    }
    content = parts.join("\n\n");
  }

  console.log("[AutoBlog " + AUTO_BLOG_VER + "] MAIN fill start", {
    title: (title || "").slice(0, 30),
    bodyLen: (content || "").length,
  });

  dismissPopups();
  await autoblogSleep(500);

  var editor;
  try {
    editor = await waitForEditor();
  } catch (e) {
    try {
      if (statusBanner.parentNode) statusBanner.parentNode.removeChild(statusBanner);
    } catch (e2) {}
    return null;
  }

  var titleOk = !title;
  var bodyOk = !content;

  if (title) {
    titleOk = await insertToComponent(editor.titleComp, title, false);
    if (!titleOk) {
      await autoblogSleep(500);
      titleOk = await insertToComponent(editor.titleComp, title, false);
    }
  }

  if (content) {
    await autoblogSleep(600);
    bodyOk = await insertToComponent(editor.bodyComp, content, true);
    if (!bodyOk) {
      await autoblogSleep(500);
      bodyOk = await insertToComponent(editor.bodyComp, content, true);
    }
  }

  var titleText = readComponent(editor.titleComp);
  var bodyText = readComponent(editor.bodyComp);
  var titleSnippet = String(title || "").trim().slice(0, 10);
  var bodySnippet = String(content || "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 15);

  var check = {
    titleOk:
      !title ||
      (!isPlaceholder(titleText) && titleText.indexOf(titleSnippet) !== -1),
    bodyOk:
      !content ||
      (!isPlaceholder(bodyText) &&
        bodyText.indexOf(bodySnippet) !== -1 &&
        bodyText.replace(/\s/g, "").length > 50),
    bodyLen: bodyText.length,
    titlePreview: titleText.slice(0, 30),
    bodyPreview: bodyText.slice(0, 40),
  };

  var saved = false;
  if (check.bodyOk || check.titleOk) {
    var saveBtn =
      document.querySelector('[data-click-area="tpb.save"]') ||
      document.querySelector('[data-click-area="tpb.tempSave"]');
    if (!saveBtn) {
      var btns = document.querySelectorAll("button");
      for (var k = 0; k < btns.length; k++) {
        var lbl = (btns[k].textContent || "").trim();
        if (lbl === "저장" || lbl === "임시저장") {
          saveBtn = btns[k];
          break;
        }
      }
    }
    if (saveBtn) {
      saveBtn.click();
      saved = true;
    }
  }

  try {
    if (statusBanner && statusBanner.parentNode) {
      statusBanner.parentNode.removeChild(statusBanner);
    }
  } catch (e) {}

  var result = {
    bodyOk: check.bodyOk,
    titleOk: check.titleOk,
    bodyLen: check.bodyLen,
    saved: saved,
    href: location.href,
    titlePreview: check.titlePreview,
    bodyPreview: check.bodyPreview,
    insertTitleOk: titleOk,
    insertBodyOk: bodyOk,
  };
  console.log("[AutoBlog " + AUTO_BLOG_VER + "] MAIN fill done", result);
  return result;
}

if (typeof window !== "undefined") {
  window.autoblogFillNaverEditor = autoblogFillNaverEditor;
  window.autoblogFillNaverEditorAsync = autoblogFillNaverEditorAsync;
}
