/* global chrome */
/**
 * CDP로 네이버 스마트에디터에 실제 키보드 입력을 주입합니다.
 * React 에디터는 contenteditable이 없고 placeholder만 보이므로
 * 좌표 클릭 + Backspace + insertText/붙여넣기 방식을 사용합니다.
 */

var SEL_TITLE_COMP = ".se-documentTitle";
var SEL_BODY_COMP = ".se-canvas .se-component.se-text";
var SEL_TITLE_INPUT = ".se-documentTitle .se-text-paragraph, .se-documentTitle .se-module-text";
var SEL_BODY_INPUT = ".se-canvas .se-component.se-text .se-text-paragraph, .se-canvas .se-component.se-text .se-module-text";

function autoblogDebuggerSleep(ms) {
  return new Promise(function (r) {
    setTimeout(r, ms);
  });
}

function autoblogPageLog(tabId, msg) {
  chrome.scripting
    .executeScript({
      target: { tabId: tabId, allFrames: false },
      world: "MAIN",
      func: function (m) {
        console.log(m);
      },
      args: ["[AutoBlog CDP] " + String(msg)],
    })
    .catch(function () {});
}

function autoblogDebuggerCdp(tabId, method, params) {
  return new Promise(function (resolve, reject) {
    chrome.debugger.sendCommand({ tabId: tabId }, method, params || {}, function (result) {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
        return;
      }
      resolve(result);
    });
  });
}

function autoblogDebuggerAttach(tabId) {
  return new Promise(function (resolve, reject) {
    chrome.debugger.attach({ tabId: tabId }, "1.3", function () {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
        return;
      }
      resolve();
    });
  });
}

function autoblogDebuggerDetach(tabId) {
  return new Promise(function (resolve) {
    chrome.debugger.detach({ tabId: tabId }, function () {
      resolve();
    });
  });
}

async function autoblogDebuggerClick(tabId, x, y, clickCount) {
  clickCount = clickCount || 1;
  await autoblogDebuggerCdp(tabId, "Input.dispatchMouseEvent", {
    type: "mouseMoved",
    x: x,
    y: y,
  });
  await autoblogDebuggerCdp(tabId, "Input.dispatchMouseEvent", {
    type: "mousePressed",
    x: x,
    y: y,
    button: "left",
    clickCount: clickCount,
  });
  await autoblogDebuggerCdp(tabId, "Input.dispatchMouseEvent", {
    type: "mouseReleased",
    x: x,
    y: y,
    button: "left",
    clickCount: clickCount,
  });
}

async function autoblogDebuggerSelectAll(tabId) {
  var mods = [4, 2];
  for (var i = 0; i < mods.length; i++) {
    await autoblogDebuggerCdp(tabId, "Input.dispatchKeyEvent", {
      type: "rawKeyDown",
      key: "a",
      code: "KeyA",
      modifiers: mods[i],
      windowsVirtualKeyCode: 65,
      nativeVirtualKeyCode: 65,
    });
    await autoblogDebuggerCdp(tabId, "Input.dispatchKeyEvent", {
      type: "keyUp",
      key: "a",
      code: "KeyA",
      modifiers: mods[i],
    });
  }
  await autoblogDebuggerSleep(80);
}

async function autoblogDebuggerDeleteSelection(tabId) {
  await autoblogDebuggerCdp(tabId, "Input.dispatchKeyEvent", {
    type: "keyDown",
    key: "Backspace",
    code: "Backspace",
    windowsVirtualKeyCode: 8,
    nativeVirtualKeyCode: 8,
  });
  await autoblogDebuggerCdp(tabId, "Input.dispatchKeyEvent", {
    type: "keyUp",
    key: "Backspace",
    code: "Backspace",
    windowsVirtualKeyCode: 8,
    nativeVirtualKeyCode: 8,
  });
  await autoblogDebuggerSleep(60);
}

async function autoblogDebuggerSelectAll(tabId) {
  var mods = [4, 2];
  for (var i = 0; i < mods.length; i++) {
    await autoblogDebuggerCdp(tabId, "Input.dispatchKeyEvent", {
      type: "rawKeyDown",
      key: "a",
      code: "KeyA",
      modifiers: mods[i],
      windowsVirtualKeyCode: 65,
      nativeVirtualKeyCode: 65,
    });
    await autoblogDebuggerCdp(tabId, "Input.dispatchKeyEvent", {
      type: "keyUp",
      key: "a",
      code: "KeyA",
      modifiers: mods[i],
    });
    await autoblogDebuggerSleep(80);
  }
}

async function autoblogDebuggerEnter(tabId) {
  await autoblogDebuggerCdp(tabId, "Input.dispatchKeyEvent", {
    type: "keyDown",
    key: "Enter",
    code: "Enter",
    windowsVirtualKeyCode: 13,
    nativeVirtualKeyCode: 13,
  });
  await autoblogDebuggerCdp(tabId, "Input.dispatchKeyEvent", {
    type: "keyUp",
    key: "Enter",
    code: "Enter",
    windowsVirtualKeyCode: 13,
    nativeVirtualKeyCode: 13,
  });
  await autoblogDebuggerSleep(30);
}

async function autoblogCdpInsertTextByLines(tabId, text) {
  var lines = String(text).split("\n");
  for (var i = 0; i < lines.length; i++) {
    var line = lines[i];
    if (line) {
      await autoblogDebuggerInsertText(tabId, line);
    }
    if (i < lines.length - 1) {
      await autoblogDebuggerEnter(tabId);
    }
    if (i > 0 && i % 40 === 0) await autoblogDebuggerSleep(120);
  }
}

async function autoblogCdpInsertTextChunked(tabId, text) {
  var str = String(text);
  var chunkSize = 300;
  for (var i = 0; i < str.length; i += chunkSize) {
    await autoblogDebuggerInsertText(tabId, str.slice(i, i + chunkSize));
    await autoblogDebuggerSleep(i === 0 ? 200 : 60);
  }
}

function autoblogActivateBodyField(tabId) {
  return new Promise(function (resolve) {
    chrome.scripting.executeScript(
      {
        target: { tabId: tabId, allFrames: false },
        world: "MAIN",
        func: function () {
          var bodyComp = null;
          var comps = document.querySelectorAll(".se-canvas .se-component.se-text");
          for (var k = 0; k < comps.length; k++) {
            if (!comps[k].closest(".se-documentTitle")) {
              bodyComp = comps[k];
              break;
            }
          }
          if (!bodyComp) return false;
          try {
            bodyComp.scrollIntoView({ block: "center" });
          } catch (e) {}
          var ph = bodyComp.querySelector(".se-placeholder");
          var mod = bodyComp.querySelector(".se-module-text") || bodyComp;
          var para = bodyComp.querySelector(".se-text-paragraph") || mod;
          if (ph) ph.click();
          mod.click();
          para.click();
          bodyComp.click();
          return true;
        },
      },
      function () {
        resolve();
      }
    );
  });
}

async function autoblogDebuggerBackspaces(tabId, count) {
  for (var i = 0; i < count; i++) {
    await autoblogDebuggerCdp(tabId, "Input.dispatchKeyEvent", {
      type: "keyDown",
      key: "Backspace",
      code: "Backspace",
      windowsVirtualKeyCode: 8,
      nativeVirtualKeyCode: 8,
    });
    await autoblogDebuggerCdp(tabId, "Input.dispatchKeyEvent", {
      type: "keyUp",
      key: "Backspace",
      code: "Backspace",
      windowsVirtualKeyCode: 8,
      nativeVirtualKeyCode: 8,
    });
    if (i % 10 === 0) await autoblogDebuggerSleep(20);
  }
}

async function autoblogDebuggerInsertText(tabId, text) {
  await autoblogDebuggerCdp(tabId, "Input.insertText", { text: String(text) });
}

async function autoblogDebuggerPaste(tabId, text) {
  await new Promise(function (resolve, reject) {
    chrome.scripting.executeScript(
      {
        target: { tabId: tabId, allFrames: false },
        world: "MAIN",
        func: async function (t) {
          await navigator.clipboard.writeText(t);
        },
        args: [String(text)],
      },
      function () {
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
          return;
        }
        resolve();
      }
    );
  });
  await autoblogDebuggerSleep(150);
  var mods = [4, 2];
  for (var i = 0; i < mods.length; i++) {
    var mod = mods[i];
    await autoblogDebuggerCdp(tabId, "Input.dispatchKeyEvent", {
      type: "rawKeyDown",
      key: "v",
      code: "KeyV",
      modifiers: mod,
      windowsVirtualKeyCode: 86,
      nativeVirtualKeyCode: 86,
    });
    await autoblogDebuggerCdp(tabId, "Input.dispatchKeyEvent", {
      type: "keyUp",
      key: "v",
      code: "KeyV",
      modifiers: mod,
    });
    await autoblogDebuggerSleep(350);
  }
}

async function autoblogPrepareField(tabId, pt) {
  await autoblogDebuggerClick(tabId, pt.x, pt.y, 1);
  await autoblogDebuggerSleep(450);
  await autoblogDebuggerClick(tabId, pt.x, pt.y, 3);
  await autoblogDebuggerSleep(250);
  await autoblogDebuggerBackspaces(tabId, 40);
  await autoblogDebuggerSleep(150);
}

async function autoblogCdpQueryNode(tabId, selector, frameId) {
  var docParams = { depth: -1, pierce: true };
  if (frameId) docParams.frameId = frameId;
  var doc = await autoblogDebuggerCdp(tabId, "DOM.getDocument", docParams);
  var found = await autoblogDebuggerCdp(tabId, "DOM.querySelector", {
    nodeId: doc.root.nodeId,
    selector: selector,
  });
  return found && found.nodeId ? found.nodeId : null;
}

async function autoblogCdpClickNode(tabId, nodeId) {
  var box = await autoblogDebuggerCdp(tabId, "DOM.getBoxModel", { nodeId: nodeId });
  if (!box || !box.model || !box.model.content) return false;
  var q = box.model.content;
  var x = Math.round((q[0] + q[2] + q[4] + q[6]) / 4);
  var y = Math.round((q[1] + q[3] + q[5] + q[7]) / 4);
  await autoblogDebuggerClick(tabId, x, y, 1);
  return { x: x, y: y };
}

var SEL_BODY_PLACEHOLDER = ".se-canvas .se-component.se-text .se-placeholder";

function findEditorFrameId(tabId) {
  return new Promise(function (resolve) {
    chrome.scripting.executeScript(
      {
        target: { tabId: tabId, allFrames: true },
        world: "MAIN",
        func: function () {
          return !!(
            document.querySelector(".se-documentTitle") &&
            document.querySelector(".se-text-paragraph")
          );
        },
      },
      function (results) {
        if (chrome.runtime.lastError || !results) {
          resolve(0);
          return;
        }
        for (var i = 0; i < results.length; i++) {
          if (results[i].result === true) {
            resolve(results[i].frameId);
            return;
          }
        }
        resolve(0);
      }
    );
  });
}

function autoblogFrameTarget(tabId, frameId) {
  if (frameId) return { tabId: tabId, frameIds: [frameId] };
  return { tabId: tabId, allFrames: false };
}

function autoblogFocusBodyScript() {
  function getBodyComp(doc) {
    var comps = doc.querySelectorAll(".se-canvas .se-component.se-text");
    for (var k = 0; k < comps.length; k++) {
      if (!comps[k].closest(".se-documentTitle")) return comps[k];
    }
    return null;
  }

  function pointFromEl(el, offsetX, offsetY) {
    var r = el.getBoundingClientRect();
    return {
      x: Math.round(r.left + r.width * (offsetX == null ? 0.5 : offsetX)),
      y: Math.round(r.top + r.height * (offsetY == null ? 0.5 : offsetY)),
    };
  }

  function activate(doc) {
    var bodyComp = getBodyComp(doc);
    if (!bodyComp) return { ok: false, reason: "no-body" };

    try {
      bodyComp.scrollIntoView({ block: "center" });
    } catch (e) {}

    var ph = bodyComp.querySelector(".se-placeholder");
    var para = bodyComp.querySelector(".se-text-paragraph");
    if (ph) {
      ph.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }));
      ph.click();
    }
    if (para) {
      para.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }));
      para.click();
    }

    var iframes = bodyComp.querySelectorAll("iframe");
    for (var i = 0; i < iframes.length; i++) {
      try {
        iframes[i].focus();
        var idoc = iframes[i].contentDocument;
        var iwin = iframes[i].contentWindow;
        if (idoc && iwin) {
          iwin.focus();
          var ce = idoc.querySelector('[contenteditable="true"]') || idoc.body;
          if (ce) {
            ce.focus();
            var outer = iframes[i].getBoundingClientRect();
            var inner = ce.getBoundingClientRect();
            return {
              ok: true,
              nested: true,
              x: Math.round(outer.left + inner.left + inner.width / 2),
              y: Math.round(outer.top + inner.top + inner.height / 2),
              tag: ce.tagName,
            };
          }
        }
      } catch (e2) {}
    }

    var ce2 = bodyComp.querySelector('[contenteditable="true"]');
    if (ce2) {
      ce2.focus();
      var p1 = pointFromEl(ce2);
      return { ok: true, nested: false, x: p1.x, y: p1.y, tag: ce2.tagName };
    }
    if (para) {
      para.focus();
      var p2 = pointFromEl(para, 0.5, 0.55);
      return { ok: true, nested: false, x: p2.x, y: p2.y, tag: "PARA" };
    }
    var p3 = pointFromEl(bodyComp, 0.5, 0.55);
    return { ok: true, nested: false, x: p3.x, y: p3.y, tag: "COMP" };
  }

  var active = document.activeElement;
  if (active && active.tagName === "IFRAME") {
    try {
      var innerDoc = active.contentDocument;
      if (innerDoc) {
        var inner = activate(innerDoc);
        if (inner.ok) return inner;
      }
    } catch (e3) {}
  }
  return activate(document);
}

async function autoblogDebuggerTab(tabId, count) {
  count = count || 1;
  for (var i = 0; i < count; i++) {
    await autoblogDebuggerCdp(tabId, "Input.dispatchKeyEvent", {
      type: "keyDown",
      key: "Tab",
      code: "Tab",
      windowsVirtualKeyCode: 9,
      nativeVirtualKeyCode: 9,
    });
    await autoblogDebuggerCdp(tabId, "Input.dispatchKeyEvent", {
      type: "keyUp",
      key: "Tab",
      code: "Tab",
      windowsVirtualKeyCode: 9,
      nativeVirtualKeyCode: 9,
    });
    await autoblogDebuggerSleep(120);
  }
}

async function autoblogCdpClickSelector(tabId, selector, frameId) {
  var selectors = String(selector).split(",");
  for (var i = 0; i < selectors.length; i++) {
    var sel = selectors[i].trim();
    if (!sel) continue;
    var nodeId = await autoblogCdpQueryNode(tabId, sel, frameId);
    if (nodeId) {
      await autoblogCdpClickNode(tabId, nodeId);
      return true;
    }
  }
  return false;
}

async function autoblogCdpClearBodyParagraph(tabId, selector, frameId) {
  var selectors = String(selector).split(",");
  var nodeId = null;
  for (var i = 0; i < selectors.length; i++) {
    var sel = selectors[i].trim();
    if (!sel) continue;
    nodeId = await autoblogCdpQueryNode(tabId, sel, frameId);
    if (nodeId) break;
  }
  if (!nodeId) return false;

  var pt = await autoblogCdpClickNode(tabId, nodeId);
  if (!pt) return false;
  await autoblogDebuggerSleep(200);
  await autoblogDebuggerClick(tabId, pt.x, pt.y, 3);
  await autoblogDebuggerSleep(150);
  await autoblogDebuggerDeleteSelection(tabId);
  await autoblogDebuggerBackspaces(tabId, 15);
  return true;
}

async function autoblogDebuggerEscape(tabId) {
  await autoblogDebuggerCdp(tabId, "Input.dispatchKeyEvent", {
    type: "keyDown",
    key: "Escape",
    code: "Escape",
    windowsVirtualKeyCode: 27,
    nativeVirtualKeyCode: 27,
  });
  await autoblogDebuggerCdp(tabId, "Input.dispatchKeyEvent", {
    type: "keyUp",
    key: "Escape",
    code: "Escape",
    windowsVirtualKeyCode: 27,
    nativeVirtualKeyCode: 27,
  });
  await autoblogDebuggerSleep(80);
}

async function autoblogDebuggerArrowDown(tabId) {
  await autoblogDebuggerCdp(tabId, "Input.dispatchKeyEvent", {
    type: "keyDown",
    key: "ArrowDown",
    code: "ArrowDown",
    windowsVirtualKeyCode: 40,
    nativeVirtualKeyCode: 40,
  });
  await autoblogDebuggerCdp(tabId, "Input.dispatchKeyEvent", {
    type: "keyUp",
    key: "ArrowDown",
    code: "ArrowDown",
    windowsVirtualKeyCode: 40,
    nativeVirtualKeyCode: 40,
  });
  await autoblogDebuggerSleep(80);
}

function autoblogCheckEditorFocus(tabId, frameId) {
  return new Promise(function (resolve) {
    chrome.scripting.executeScript(
      {
        target: autoblogFrameTarget(tabId, frameId),
        world: "MAIN",
        func: function () {
          var active = document.activeElement;
          var inTitle = !!(active && active.closest && active.closest(".se-documentTitle"));
          var bodyComp = null;
          var comps = document.querySelectorAll(".se-canvas .se-component.se-text");
          for (var k = 0; k < comps.length; k++) {
            if (!comps[k].closest(".se-documentTitle")) {
              bodyComp = comps[k];
              break;
            }
          }
          var inBody = false;
          if (bodyComp && active) {
            inBody = bodyComp.contains(active);
            if (!inBody && active.tagName === "IFRAME") {
              try {
                if (bodyComp.contains(active)) inBody = true;
              } catch (e) {}
            }
          }
          var tag = active ? active.tagName + (active.className ? "." + String(active.className).split(" ")[0] : "") : "none";
          return { inTitle: inTitle, inBody: inBody, active: tag };
        },
      },
      function (results) {
        if (chrome.runtime.lastError || !results || !results[0]) {
          resolve({ inTitle: true, inBody: false, active: "unknown" });
          return;
        }
        resolve(results[0].result);
      }
    );
  });
}

async function autoblogFocusBodyForCdp(tabId, frameId) {
  var focus = await new Promise(function (resolve) {
    chrome.scripting.executeScript(
      {
        target: autoblogFrameTarget(tabId, frameId),
        world: "MAIN",
        func: function () {
          function getBodyComp(doc) {
            var comps = doc.querySelectorAll(".se-canvas .se-component.se-text");
            for (var k = 0; k < comps.length; k++) {
              if (!comps[k].closest(".se-documentTitle")) return comps[k];
            }
            return null;
          }
          function pointFromEl(el, ox, oy) {
            var r = el.getBoundingClientRect();
            return {
              x: Math.round(r.left + r.width * (ox == null ? 0.5 : ox)),
              y: Math.round(r.top + r.height * (oy == null ? 0.5 : oy)),
            };
          }
          function activate(doc) {
            var bodyComp = getBodyComp(doc);
            if (!bodyComp) return { ok: false, reason: "no-body" };
            try { bodyComp.scrollIntoView({ block: "center" }); } catch (e) {}
            var ph = bodyComp.querySelector(".se-placeholder");
            var para = bodyComp.querySelector(".se-text-paragraph");
            if (ph) { ph.dispatchEvent(new MouseEvent("mousedown", { bubbles: true })); ph.click(); }
            if (para) { para.dispatchEvent(new MouseEvent("mousedown", { bubbles: true })); para.click(); }
            var iframes = bodyComp.querySelectorAll("iframe");
            for (var i = 0; i < iframes.length; i++) {
              try {
                iframes[i].focus();
                var idoc = iframes[i].contentDocument;
                var iwin = iframes[i].contentWindow;
                if (idoc && iwin) {
                  iwin.focus();
                  var ce = idoc.querySelector('[contenteditable="true"]') || idoc.body;
                  if (ce) {
                    ce.focus();
                    var outer = iframes[i].getBoundingClientRect();
                    var inner = ce.getBoundingClientRect();
                    return {
                      ok: true, nested: true,
                      x: Math.round(outer.left + inner.left + inner.width / 2),
                      y: Math.round(outer.top + inner.top + inner.height / 2),
                      tag: ce.tagName,
                    };
                  }
                }
              } catch (e2) {}
            }
            var ce2 = bodyComp.querySelector('[contenteditable="true"]');
            if (ce2) {
              ce2.focus();
              var p1 = pointFromEl(ce2);
              return { ok: true, nested: false, x: p1.x, y: p1.y, tag: ce2.tagName };
            }
            if (para) {
              para.focus();
              var p2 = pointFromEl(para, 0.5, 0.55);
              return { ok: true, nested: false, x: p2.x, y: p2.y, tag: "PARA" };
            }
            var p3 = pointFromEl(bodyComp, 0.5, 0.55);
            return { ok: true, nested: false, x: p3.x, y: p3.y, tag: "COMP" };
          }
          var active = document.activeElement;
          if (active && active.tagName === "IFRAME") {
            try {
              var innerDoc = active.contentDocument;
              if (innerDoc) {
                var inner = activate(innerDoc);
                if (inner.ok) return inner;
              }
            } catch (e3) {}
          }
          return activate(document);
        },
      },
      function (results) {
        if (chrome.runtime.lastError || !results || !results[0]) {
          resolve({ ok: false, reason: "script-fail" });
          return;
        }
        resolve(results[0].result || { ok: false });
      }
    );
  });

  if (!focus.ok) {
    autoblogPageLog(tabId, "body focus failed: " + (focus.reason || "unknown"));
    return false;
  }

  autoblogPageLog(
    tabId,
    "body focus ok tag=" + focus.tag + " nested=" + focus.nested + " @" + focus.x + "," + focus.y
  );
  await autoblogDebuggerClick(tabId, focus.x, focus.y, 1);
  await autoblogDebuggerSleep(350);
  await autoblogDebuggerClick(tabId, focus.x, focus.y, 1);
  await autoblogDebuggerSleep(300);
  return true;
}

async function autoblogBlurTitleAndFocusBody(tabId, coords, frameId) {
  await autoblogDebuggerEscape(tabId);
  await autoblogDebuggerSleep(200);
  var focused = await autoblogFocusBodyForCdp(tabId, frameId);
  if (!focused && coords) {
    await autoblogDebuggerClick(tabId, coords.x, coords.y, 1);
    await autoblogDebuggerSleep(400);
  }
  return focused;
}

async function autoblogPasteChunked(tabId, text, frameId) {
  var str = String(text);
  var chunkSize = 500;
  var target = autoblogFrameTarget(tabId, frameId);
  for (var i = 0; i < str.length; i += chunkSize) {
    var chunk = str.slice(i, i + chunkSize);
    await new Promise(function (resolve, reject) {
      chrome.scripting.executeScript(
        {
          target: target,
          world: "MAIN",
          func: async function (t) {
            await navigator.clipboard.writeText(t);
          },
          args: [chunk],
        },
        function () {
          if (chrome.runtime.lastError) {
            reject(new Error(chrome.runtime.lastError.message));
            return;
          }
          resolve();
        }
      );
    });
    await autoblogDebuggerSleep(120);
    await autoblogDebuggerCdp(tabId, "Input.dispatchKeyEvent", {
      type: "rawKeyDown",
      key: "v",
      code: "KeyV",
      modifiers: 4,
      windowsVirtualKeyCode: 86,
      nativeVirtualKeyCode: 86,
    });
    await autoblogDebuggerCdp(tabId, "Input.dispatchKeyEvent", {
      type: "keyUp",
      key: "v",
      code: "KeyV",
      modifiers: 4,
    });
    await autoblogDebuggerSleep(350);
  }
}

async function autoblogPrepareBodyField(tabId, coords, frameId) {
  await autoblogDebuggerEscape(tabId);
  await autoblogDebuggerSleep(250);

  await new Promise(function (resolve) {
    chrome.scripting.executeScript(
      {
        target: autoblogFrameTarget(tabId, frameId),
        world: "MAIN",
        func: function () {
          var comps = document.querySelectorAll(".se-canvas .se-component.se-text");
          var bodyComp = null;
          for (var k = 0; k < comps.length; k++) {
            if (!comps[k].closest(".se-documentTitle")) {
              bodyComp = comps[k];
              break;
            }
          }
          if (!bodyComp) return false;
          try { bodyComp.scrollIntoView({ block: "center" }); } catch (e) {}
          var ph = bodyComp.querySelector(".se-placeholder");
          var para = bodyComp.querySelector(".se-text-paragraph");
          var mod = bodyComp.querySelector(".se-module-text") || bodyComp;
          if (ph) ph.click();
          mod.click();
          if (para) para.click();
          return true;
        },
      },
      function () { resolve(); }
    );
  });
  await autoblogDebuggerSleep(300);

  if (coords) {
    await autoblogDebuggerClick(tabId, coords.x, coords.y, 1);
    await autoblogDebuggerSleep(400);
  }
}

async function autoblogCdpFillField(tabId, selector, text, frameId, opts) {
  opts = opts || {};
  var backspaces = opts.backspaces != null ? opts.backspaces : 45;
  var chunked = !!opts.chunked;

  var selectors = String(selector).split(",");
  var nodeId = null;
  for (var i = 0; i < selectors.length; i++) {
    var sel = selectors[i].trim();
    if (!sel) continue;
    nodeId = await autoblogCdpQueryNode(tabId, sel, frameId);
    if (nodeId) break;
  }
  if (!nodeId) return false;

  await autoblogCdpClickNode(tabId, nodeId);
  await autoblogDebuggerSleep(350);
  try {
    await autoblogDebuggerCdp(tabId, "DOM.focus", { nodeId: nodeId });
  } catch (e) {}
  await autoblogDebuggerSleep(200);
  if (opts.selectAll) {
    await autoblogDebuggerSelectAll(tabId);
    await autoblogDebuggerSleep(120);
  } else if (backspaces > 0) {
    await autoblogDebuggerBackspaces(tabId, backspaces);
    await autoblogDebuggerSleep(150);
  } else if (opts.wake) {
    await autoblogDebuggerInsertText(tabId, " ");
    await autoblogDebuggerSleep(200);
  }

  if (chunked) {
    await autoblogCdpInsertTextChunked(tabId, text);
    await autoblogDebuggerSleep(1600);
  } else if (opts.byLines) {
    await autoblogCdpInsertTextByLines(tabId, text);
    await autoblogDebuggerSleep(2000);
  } else {
    await autoblogDebuggerInsertText(tabId, text);
    await autoblogDebuggerSleep(500);
  }
  return true;
}

async function autoblogCdpPasteInFrame(tabId, text, frameId) {
  var target = autoblogFrameTarget(tabId, frameId);
  await new Promise(function (resolve, reject) {
    chrome.scripting.executeScript(
      {
        target: target,
        world: "MAIN",
        func: async function (t) {
          await navigator.clipboard.writeText(t);
        },
        args: [String(text)],
      },
      function () {
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
          return;
        }
        resolve();
      }
    );
  });
  await autoblogDebuggerSleep(200);
  var mods = [4, 2];
  for (var i = 0; i < mods.length; i++) {
    await autoblogDebuggerCdp(tabId, "Input.dispatchKeyEvent", {
      type: "rawKeyDown",
      key: "v",
      code: "KeyV",
      modifiers: mods[i],
      windowsVirtualKeyCode: 86,
      nativeVirtualKeyCode: 86,
    });
    await autoblogDebuggerCdp(tabId, "Input.dispatchKeyEvent", {
      type: "keyUp",
      key: "v",
      code: "KeyV",
      modifiers: mods[i],
    });
    await autoblogDebuggerSleep(400);
  }
}

async function autoblogClickBodyOnly(tabId, coords, frameId) {
  await new Promise(function (resolve) {
    chrome.scripting.executeScript(
      {
        target: autoblogFrameTarget(tabId, frameId),
        world: "MAIN",
        func: function () {
          var comps = document.querySelectorAll(".se-canvas .se-component.se-text");
          for (var k = 0; k < comps.length; k++) {
            if (comps[k].closest(".se-documentTitle")) continue;
            try { comps[k].scrollIntoView({ block: "center" }); } catch (e) {}
            var ph = comps[k].querySelector(".se-placeholder");
            var para = comps[k].querySelector(".se-text-paragraph");
            if (ph) ph.click();
            if (para) para.click();
            comps[k].click();
            return true;
          }
          return false;
        },
      },
      function () { resolve(); }
    );
  });
  await autoblogDebuggerSleep(400);
  if (coords) {
    await autoblogDebuggerClick(tabId, coords.x, coords.y, 1);
    await autoblogDebuggerSleep(500);
  }
}

async function autoblogCdpFillBody(tabId, text, coords, frameId) {
  autoblogPageLog(tabId, "body CDP paste chunked len=" + text.length);
  await autoblogPrepareBodyField(tabId, coords, frameId);
  await autoblogPasteChunked(tabId, text, frameId);
  await autoblogDebuggerSleep(1200);
}

async function autoblogMainWorldPasteHtml(tabId, html, plain, frameId) {
  return new Promise(function (resolve) {
    chrome.scripting.executeScript(
      {
        target: autoblogFrameTarget(tabId, frameId),
        world: "MAIN",
        func: function (htmlContent, plainContent) {
          function getBodyTarget() {
            var canvas = document.querySelector(".se-canvas");
            if (!canvas) return null;
            var comps = canvas.querySelectorAll(".se-component.se-text");
            var bodyComp = null;
            for (var k = comps.length - 1; k >= 0; k--) {
              if (!comps[k].closest(".se-documentTitle")) {
                bodyComp = comps[k];
                break;
              }
            }
            if (!bodyComp) return null;
            try { window.focus(); } catch (e) {}
            var ph = bodyComp.querySelector(".se-placeholder");
            var para = bodyComp.querySelector(".se-text-paragraph");
            if (ph) ph.click();
            if (para) para.click();
            bodyComp.click();
            var ce = bodyComp.querySelector('[contenteditable="true"]');
            var target = ce || para || bodyComp;
            try {
              target.focus();
              var range = document.createRange();
              range.selectNodeContents(target);
              range.collapse(false);
              var sel = window.getSelection();
              if (sel) {
                sel.removeAllRanges();
                sel.addRange(range);
              }
            } catch (e2) {}
            return target;
          }

          function pasteData(target, html, plain) {
            var dt = new DataTransfer();
            dt.setData("text/plain", String(plain));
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
            target.dispatchEvent(evt);
            try {
              document.execCommand("insertHTML", false, String(html));
            } catch (e2) {}
          }

          var target = getBodyTarget();
          if (!target) return { ok: false, reason: "no-target" };
          pasteData(target, htmlContent, plainContent);
          return { ok: true };
        },
        args: [String(html), String(plain)],
      },
      function (results) {
        if (chrome.runtime.lastError || !results || !results[0]) {
          resolve({ ok: false });
          return;
        }
        resolve(results[0].result || { ok: false });
      }
    );
  });
}

async function autoblogMainWorldInsertImage(tabId, dataUrl, mime, frameId) {
  return new Promise(function (resolve) {
    chrome.scripting.executeScript(
      {
        target: autoblogFrameTarget(tabId, frameId),
        world: "MAIN",
        func: async function (url, fileMime) {
          function getBodyTarget() {
            var canvas = document.querySelector(".se-canvas");
            if (!canvas) return null;
            var comps = canvas.querySelectorAll(".se-component.se-text");
            var bodyComp = null;
            for (var k = comps.length - 1; k >= 0; k--) {
              if (!comps[k].closest(".se-documentTitle")) {
                bodyComp = comps[k];
                break;
              }
            }
            if (!bodyComp) return null;
            try { window.focus(); } catch (e) {}
            var ph = bodyComp.querySelector(".se-placeholder");
            var para = bodyComp.querySelector(".se-text-paragraph");
            if (ph) ph.click();
            if (para) para.click();
            var ce = bodyComp.querySelector('[contenteditable="true"]');
            var target = ce || para || bodyComp;
            try { target.focus(); } catch (e2) {}
            return target;
          }

          try {
            var res = await fetch(url);
            var blob = await res.blob();
            var target = getBodyTarget();
            if (!target) return { ok: false, reason: "no-target" };
            var dt = new DataTransfer();
            dt.items.add(new File([blob], "image.jpg", { type: fileMime || blob.type || "image/jpeg" }));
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
            target.dispatchEvent(evt);
            await new Promise(function (r) { setTimeout(r, 1500); });
            var imgs = document.querySelectorAll(".se-canvas .se-component.se-image, .se-canvas img");
            return { ok: imgs.length > 0, count: imgs.length };
          } catch (err) {
            return { ok: false, error: String(err) };
          }
        },
        args: [String(dataUrl), String(mime || "image/jpeg")],
      },
      function (results) {
        if (chrome.runtime.lastError || !results || !results[0]) {
          resolve({ ok: false });
          return;
        }
        resolve(results[0].result || { ok: false });
      }
    );
  });
}

async function autoblogMainWorldPasteBody(tabId, text, frameId) {
  autoblogPageLog(tabId, "body MAIN world paste len=" + text.length);
  return new Promise(function (resolve) {
    chrome.scripting.executeScript(
      {
        target: autoblogFrameTarget(tabId, frameId),
        world: "MAIN",
        func: async function (content) {
          var comps = document.querySelectorAll(".se-canvas .se-component.se-text");
          var bodyComp = null;
          for (var k = 0; k < comps.length; k++) {
            if (!comps[k].closest(".se-documentTitle")) {
              bodyComp = comps[k];
              break;
            }
          }
          if (!bodyComp) return { ok: false, len: 0 };
          var ph = bodyComp.querySelector(".se-placeholder");
          var para = bodyComp.querySelector(".se-text-paragraph");
          if (ph) ph.click();
          if (para) para.click();
          bodyComp.click();
          await new Promise(function (r) { setTimeout(r, 300); });
          var target = para || bodyComp;
          var ce = bodyComp.querySelector('[contenteditable="true"]');
          if (ce) target = ce;
          try { target.focus(); } catch (e) {}
          var dt = new DataTransfer();
          dt.setData("text/plain", String(content));
          dt.setData("text/html", String(content).replace(/\n/g, "<br>"));
          var evt = new ClipboardEvent("paste", {
            bubbles: true,
            cancelable: true,
            clipboardData: dt,
          });
          if (!evt.clipboardData) {
            try {
              Object.defineProperty(evt, "clipboardData", { value: dt, writable: false });
            } catch (e2) {}
          }
          target.dispatchEvent(evt);
          try {
            document.execCommand("insertText", false, String(content));
          } catch (e3) {}
          await new Promise(function (r) { setTimeout(r, 2000); });
          var canvas = document.querySelector(".se-canvas");
          var t = "";
          if (canvas) {
            t = (canvas.innerText || canvas.textContent || "").trim();
          } else {
            t = (bodyComp.innerText || bodyComp.textContent || "").trim();
          }
          var minLen = Math.max(80, Math.floor(String(content).replace(/\s/g, "").length * 0.7));
          return {
            ok: t.replace(/\s/g, "").length >= minLen,
            len: t.length,
            preview: t.slice(0, 40),
          };
        },
        args: [String(text)],
      },
      function (results) {
        if (chrome.runtime.lastError || !results || !results[0]) {
          resolve({ ok: false });
          return;
        }
        resolve(results[0].result || { ok: false });
      }
    );
  });
}

async function autoblogCdpFillBodyRetry(tabId, text, coords, frameId) {
  autoblogPageLog(tabId, "body retry by-lines");
  await autoblogCdpFillField(tabId, SEL_BODY_INPUT, text, frameId, {
    byLines: true,
    backspaces: 0,
    wake: true,
  });
}

function autoblogEscapeHtml(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function autoblogParseTableRows(lines) {
  return lines
    .filter(function (l) { return l.indexOf("|") !== -1; })
    .map(function (l) {
      return l.split("|").map(function (c) { return c.trim(); }).filter(Boolean);
    })
    .filter(function (r) {
      return r.length > 0 && !r.every(function (c) { return /^-+$/.test(c); });
    });
}

function autoblogTableRowsToHtml(rows) {
  if (!rows || !rows.length) return "";
  var html =
    '<table style="width:100%;border-collapse:collapse;margin:20px 0;font-size:15px;line-height:1.5">' +
    "<thead><tr>";
  for (var h = 0; h < rows[0].length; h++) {
    html +=
      '<th style="border:1px solid #ddd;padding:10px 12px;background:#f7f7f7;font-weight:700;text-align:left">' +
      autoblogEscapeHtml(rows[0][h]) +
      "</th>";
  }
  html += "</tr></thead><tbody>";
  for (var ri = 1; ri < rows.length; ri++) {
    html += "<tr>";
    for (var ci = 0; ci < rows[ri].length; ci++) {
      html +=
        '<td style="border:1px solid #ddd;padding:10px 12px;vertical-align:top">' +
        autoblogEscapeHtml(rows[ri][ci]) +
        "</td>";
    }
    html += "</tr>";
  }
  html += "</tbody></table>";
  return html;
}

function autoblogTextBlockToHtml(text) {
  var lines = String(text).split("\n");
  var parts = [];
  var tableBuf = [];

  function flushTable() {
    if (tableBuf.length >= 2) {
      var rows = autoblogParseTableRows(tableBuf);
      if (rows.length) parts.push(autoblogTableRowsToHtml(rows));
    } else {
      for (var ti = 0; ti < tableBuf.length; ti++) {
        if (tableBuf[ti].trim()) {
          parts.push(
            '<p style="margin:0 0 10px 0;line-height:1.7">' + autoblogEscapeHtml(tableBuf[ti]) + "</p>"
          );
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
    if (trimmed.indexOf("Q.") === 0) {
      parts.push(
        '<h3 style="margin:24px 0 10px;font-size:18px;font-weight:700">' +
          autoblogEscapeHtml(trimmed) +
          "</h3>"
      );
      continue;
    }
    if (trimmed.indexOf("✦") === 0) {
      parts.push(
        '<p style="margin:16px 0 8px;font-weight:700;color:#03c75a">' + autoblogEscapeHtml(trimmed) + "</p>"
      );
      continue;
    }
    parts.push('<p style="margin:0 0 10px 0;line-height:1.7">' + autoblogEscapeHtml(trimmed) + "</p>");
  }
  if (tableBuf.length) flushTable();
  return parts.join("");
}

function autoblogBlockToHtml(block) {
  if (block.type === "text") {
    return { html: autoblogTextBlockToHtml(block.text), plain: block.text };
  }
  if (block.type === "quote") {
    var isTip = String(block.text).indexOf("💡") !== -1;
    var isWarn = String(block.text).indexOf("⚠️") !== -1;
    var bg = isWarn ? "#fff8f0" : isTip ? "#f4fbf6" : "#f8f9fa";
    var border = isWarn ? "#f5a623" : "#03c75a";
    return {
      html:
        '<blockquote style="border-left:4px solid ' +
        border +
        ";padding:14px 16px;margin:16px 0;background:" +
        bg +
        ';color:#333;line-height:1.7">' +
        autoblogEscapeHtml(block.text).replace(/\n/g, "<br>") +
        "</blockquote>",
      plain: block.text,
    };
  }
  if (block.type === "divider") {
    return {
      html: '<hr style="border:0;border-top:2px solid #e8e8e8;margin:28px 0"/>',
      plain: "\n---\n",
    };
  }
  if (block.type === "map") {
    var mapText = "📍 " + (block.address || block.query);
    if (block.naverMapUrl) {
      return {
        html:
          '<p style="margin:14px 0"><a href="' +
          autoblogEscapeHtml(block.naverMapUrl) +
          '" style="color:#03c75a;font-weight:700;text-decoration:none">' +
          autoblogEscapeHtml(mapText) +
          "</a></p>",
        plain: mapText,
      };
    }
    return {
      html: '<p style="margin:14px 0;font-weight:700">' + autoblogEscapeHtml(mapText) + "</p>",
      plain: mapText,
    };
  }
  if (block.type === "table") {
    return { html: autoblogTableRowsToHtml(block.rows), plain: "" };
  }
  return { html: "", plain: "" };
}

async function autoblogFetchImageDataUrl(imageUrl) {
  if (String(imageUrl).indexOf("data:") === 0) {
    return { dataUrl: imageUrl, mime: "image/jpeg" };
  }
  try {
    var resp = await fetch(imageUrl);
    if (!resp.ok) return null;
    var blob = await resp.blob();
    var mime = blob.type || "image/jpeg";
    var dataUrl = await new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () { resolve(reader.result); };
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
    return { dataUrl: dataUrl, mime: mime };
  } catch (e) {
    return null;
  }
}

/** 실제 시스템 클립보드에 HTML+텍스트 기록 (탭 포커스 필요 — CDP 클릭 후 호출) */
function autoblogClipboardWriteHtml(tabId, html, plain, frameId) {
  return new Promise(function (resolve) {
    chrome.scripting.executeScript(
      {
        target: autoblogFrameTarget(tabId, frameId),
        world: "MAIN",
        func: async function (h, p) {
          try {
            window.focus();
            await navigator.clipboard.write([
              new ClipboardItem({
                "text/html": new Blob([h], { type: "text/html" }),
                "text/plain": new Blob([p], { type: "text/plain" }),
              }),
            ]);
            return { ok: true };
          } catch (e) {
            return { ok: false, error: String((e && e.message) || e) };
          }
        },
        args: [String(html), String(plain)],
      },
      function (results) {
        if (chrome.runtime.lastError || !results || !results[0]) {
          resolve({ ok: false });
          return;
        }
        resolve(results[0].result || { ok: false });
      }
    );
  });
}

/** 이미지를 PNG로 변환해 시스템 클립보드에 기록 */
function autoblogClipboardWriteImage(tabId, dataUrl, frameId) {
  return new Promise(function (resolve) {
    chrome.scripting.executeScript(
      {
        target: autoblogFrameTarget(tabId, frameId),
        world: "MAIN",
        func: async function (url) {
          try {
            window.focus();
            var res = await fetch(url);
            var blob = await res.blob();

            if (blob.type !== "image/png") {
              var bitmap = await createImageBitmap(blob);
              var canvas = document.createElement("canvas");
              canvas.width = bitmap.width;
              canvas.height = bitmap.height;
              canvas.getContext("2d").drawImage(bitmap, 0, 0);
              blob = await new Promise(function (r) {
                canvas.toBlob(r, "image/png");
              });
            }
            if (!blob) return { ok: false, error: "png-convert" };

            await navigator.clipboard.write([
              new ClipboardItem({ "image/png": blob }),
            ]);
            return { ok: true };
          } catch (e) {
            return { ok: false, error: String((e && e.message) || e) };
          }
        },
        args: [String(dataUrl)],
      },
      function (results) {
        if (chrome.runtime.lastError || !results || !results[0]) {
          resolve({ ok: false });
          return;
        }
        resolve(results[0].result || { ok: false });
      }
    );
  });
}

/** 신뢰된 CDP paste — keyDown + commands:["Paste"] 편집 명령이 실제 붙여넣기를 실행 */
async function autoblogCdpPasteKey(tabId) {
  await autoblogDebuggerCdp(tabId, "Input.dispatchKeyEvent", {
    type: "keyDown",
    key: "v",
    code: "KeyV",
    modifiers: 4,
    windowsVirtualKeyCode: 86,
    nativeVirtualKeyCode: 86,
    commands: ["Paste"],
  });
  await autoblogDebuggerCdp(tabId, "Input.dispatchKeyEvent", {
    type: "keyUp",
    key: "v",
    code: "KeyV",
    modifiers: 4,
  });
  await autoblogDebuggerSleep(300);
}

async function autoblogInsertImageBlock(tabId, imageUrl, frameId, coords) {
  autoblogPageLog(tabId, "image block url=" + String(imageUrl).slice(0, 60));
  var fetched = await autoblogFetchImageDataUrl(imageUrl);
  if (!fetched || !fetched.dataUrl) {
    autoblogPageLog(tabId, "image fetch failed");
    return { ok: false };
  }

  var written = await autoblogClipboardWriteImage(tabId, fetched.dataUrl, frameId);
  if ((!written || !written.ok) && coords) {
    await autoblogDebuggerClick(tabId, coords.x, coords.y, 1);
    await autoblogDebuggerSleep(250);
    written = await autoblogClipboardWriteImage(tabId, fetched.dataUrl, frameId);
  }
  if (written && written.ok) {
    await autoblogCdpPasteKey(tabId);
    await autoblogDebuggerSleep(2500);
    return { ok: true };
  }

  autoblogPageLog(tabId, "image clipboard failed: " + ((written && written.error) || ""));
  return autoblogMainWorldInsertImage(tabId, fetched.dataUrl, fetched.mime, frameId);
}

async function autoblogFillBlocksRich(tabId, blocks, coords, frameId) {
  if (!blocks || !blocks.length) return;
  autoblogPageLog(tabId, "rich blocks count=" + blocks.length);
  await autoblogPrepareBodyField(tabId, coords, frameId);
  await autoblogDebuggerSleep(400);

  for (var i = 0; i < blocks.length; i++) {
    var block = blocks[i];
    autoblogPageLog(tabId, "rich block " + i + " type=" + block.type);

    if (block.type === "image") {
      await autoblogInsertImageBlock(tabId, block.url, frameId, coords);
      await autoblogDebuggerSleep(800);
      continue;
    }

    var payload = autoblogBlockToHtml(block);
    if (!payload.html) continue;

    var written = await autoblogClipboardWriteHtml(tabId, payload.html, payload.plain, frameId);
    if (!written || !written.ok) {
      // 포커스 회복 후 1회 재시도 (CDP 클릭 = 사용자 활성화)
      if (coords) {
        await autoblogDebuggerClick(tabId, coords.x, coords.y, 1);
        await autoblogDebuggerSleep(250);
      }
      written = await autoblogClipboardWriteHtml(tabId, payload.html, payload.plain, frameId);
    }

    if (written && written.ok) {
      await autoblogCdpPasteKey(tabId);
      await autoblogDebuggerSleep(block.type === "table" ? 800 : 400);
    } else {
      autoblogPageLog(
        tabId,
        "clipboard html failed: " + ((written && written.error) || "") + " → insertText"
      );
      if (payload.plain) {
        await autoblogCdpInsertTextByLines(tabId, payload.plain);
        await autoblogDebuggerEnter(tabId);
        await autoblogDebuggerEnter(tabId);
      }
      await autoblogDebuggerSleep(300);
    }
  }
}

async function autoblogCdpFillSelector(tabId, selector, text, field, frameId) {
  return autoblogCdpFillField(tabId, selector, text, frameId, {
    chunked: false,
    backspaces: 0,
    selectAll: true,
  });
}

async function autoblogCdpFillAt(tabId, pt, text, field) {
  if (!pt || !text) return;
  field = field || "title";
  if (field === "body") return;

  await autoblogPrepareField(tabId, pt);
  await autoblogDebuggerInsertText(tabId, text);
  await autoblogDebuggerSleep(500);
}

function autoblogGetCoords(tabId, frameId) {
  return new Promise(function (resolve) {
    chrome.scripting.executeScript(
      {
        target: autoblogFrameTarget(tabId, frameId),
        world: "MAIN",
        func: function () {
          var labels = ["취소", "새로 작성", "다시 작성하지 않음", "닫기", "아니오"];
          var buttons = document.querySelectorAll("button");
          for (var i = 0; i < buttons.length; i++) {
            var t = (buttons[i].textContent || "").trim();
            for (var j = 0; j < labels.length; j++) {
              if (t === labels[j] || t.indexOf(labels[j]) === 0) buttons[i].click();
            }
          }

          function pt(el, isBody) {
            if (!el) return null;
            try {
              el.scrollIntoView({ block: "center" });
            } catch (e) {}
            var r = el.getBoundingClientRect();
            if (r.width < 8 || r.height < 4) return null;
            return {
              x: Math.round(r.left + r.width / 2),
              y: Math.round(r.top + (isBody ? r.height * 0.55 : r.height * 0.42)),
            };
          }

          var titleComp = document.querySelector(".se-documentTitle");
          var bodyComp = null;
          var comps = document.querySelectorAll(".se-canvas .se-component.se-text");
          for (var k = 0; k < comps.length; k++) {
            if (!comps[k].closest(".se-documentTitle")) {
              bodyComp = comps[k];
              break;
            }
          }

          return {
            title: pt(titleComp, false),
            body: pt(bodyComp, true),
          };
        },
      },
      function (results) {
        if (chrome.runtime.lastError || !results || !results[0]) {
          resolve(null);
          return;
        }
        resolve(results[0].result);
      }
    );
  });
}

async function autoblogWaitForCoords(tabId, frameId) {
  while (true) {
    var coords = await autoblogGetCoords(tabId, frameId);
    if (coords && coords.title && coords.body) return coords;
    await autoblogDebuggerSleep(500);
  }
}

function autoblogVerifyFill(tabId, title, content, frameId) {
  return new Promise(function (resolve) {
    chrome.scripting.executeScript(
      {
        target: autoblogFrameTarget(tabId, frameId),
        world: "MAIN",
        func: function (expectedTitle, expectedBody) {
          var PLACEHOLDERS = ["나를 돌아보는 회고", "#모두의회고", "제목을 입력"];

          function isPlaceholder(text) {
            var t = String(text || "").trim();
            if (!t || t === "제목") return true;
            for (var i = 0; i < PLACEHOLDERS.length; i++) {
              if (t.indexOf(PLACEHOLDERS[i]) !== -1) return true;
            }
            return false;
          }

          function readComp(sel) {
            var el = document.querySelector(sel);
            if (!el) return "";
            var mod =
              el.querySelector(".se-module-text") ||
              el.querySelector(".se-text-paragraph") ||
              el;
            return (mod.innerText || mod.textContent || "").trim();
          }

          function readBodyText() {
            var canvas = document.querySelector(".se-canvas");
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

          function bodyMatches(expected, actual) {
            var a = String(actual || "").replace(/\s+/g, " ").trim();
            var e = String(expected || "").replace(/\s+/g, " ").trim();
            if (!a || !e) return false;
            if (isPlaceholder(a)) return false;

            var aLen = a.replace(/\s/g, "").length;
            var eLen = e.replace(/\s/g, "").length;
            if (aLen < 60) return false;
            if (eLen > 400 && aLen < Math.floor(eLen * 0.7)) return false;

            var probes = [0, 40, 120, 240, 400, 800, 1200];
            var hits = 0;
            for (var p = 0; p < probes.length; p++) {
              var snip = e.slice(probes[p], probes[p] + 18).trim();
              if (snip.length >= 6 && a.indexOf(snip) !== -1) hits++;
            }
            return hits >= 2 || aLen >= Math.floor(eLen * 0.85);
          }

          var titleText = readComp(".se-documentTitle");
          var bodyText = readBodyText();

          var titleSnippet = String(expectedTitle || "").trim().slice(0, 10);

          return {
            titleOk:
              !expectedTitle ||
              (!isPlaceholder(titleText) && titleText.indexOf(titleSnippet) !== -1),
            bodyOk: !expectedBody || bodyMatches(expectedBody, bodyText),
            bodyLen: bodyText.length,
            titlePreview: titleText.slice(0, 30),
            bodyPreview: bodyText.slice(0, 40),
          };
        },
        args: [title || "", content || ""],
      },
      function (results) {
        if (chrome.runtime.lastError || !results || !results[0]) {
          resolve(null);
          return;
        }
        resolve(results[0].result);
      }
    );
  });
}

function autoblogClickSave(tabId) {
  return new Promise(function (resolve) {
    chrome.scripting.executeScript(
      {
        target: { tabId: tabId, allFrames: false },
        world: "MAIN",
        func: function () {
          var saveBtn =
            document.querySelector('[data-click-area="tpb.save"]') ||
            document.querySelector('[data-click-area="tpb.tempSave"]');
          if (!saveBtn) {
            var btns = document.querySelectorAll("button");
            for (var i = 0; i < btns.length; i++) {
              var lbl = (btns[i].textContent || "").trim();
              if (lbl === "저장" || lbl === "임시저장") {
                saveBtn = btns[i];
                break;
              }
            }
          }
          if (saveBtn) {
            saveBtn.click();
            return true;
          }
          return false;
        },
      },
      function (results) {
        resolve(!!(results && results[0] && results[0].result));
      }
    );
  });
}

/**
 * @returns {Promise<{bodyOk:boolean,titleOk:boolean,saved:boolean,method:string}|null>}
 */
async function runDebuggerFill(tabId, draft) {
  var title = draft._skipTitle ? "" : draft.title || "";
  var content = draft.content || "";
  if (!content && draft.blocks && draft.blocks.length) {
    var parts = [];
    for (var b = 0; b < draft.blocks.length; b++) {
      var block = draft.blocks[b];
      if (block.type === "text" || block.type === "quote") parts.push(block.text);
      else if (block.type === "divider") parts.push("");
      else if (block.type === "map") parts.push("📍 " + (block.address || block.query));
    }
    content = parts.join("\n\n");
  }
  if (content) {
    content = String(content)
      .replace(/\r\n/g, "\n")
      .replace(/\r/g, "\n")
      .replace(/^\[\[IMAGE:[^\]]+\]\]\s*$/gim, "")
      .replace(/^\[\[MAP\]\]\s*$/gim, "")
      .trim();
  }

  var hasRichBlocks = draft.blocks && draft.blocks.length > 0;

  var editorFrameId = await findEditorFrameId(tabId);
  autoblogPageLog(tabId, "editor frameId=" + editorFrameId);
  autoblogPageLog(tabId, "waiting for coords...");
  var coords = await autoblogWaitForCoords(tabId, editorFrameId);
  autoblogPageLog(
    tabId,
    "coords title=" + coords.title.x + "," + coords.title.y +
      " body=" + coords.body.x + "," + coords.body.y
  );

  var mainPaste = null;
  if (content && !hasRichBlocks) {
    mainPaste = await autoblogMainWorldPasteBody(tabId, content, editorFrameId);
    autoblogPageLog(
      tabId,
      "body MAIN paste ok=" + !!(mainPaste && mainPaste.ok) + " len=" + ((mainPaste && mainPaste.len) || 0)
    );
    await autoblogDebuggerSleep(600);
  }

  try {
    await autoblogDebuggerAttach(tabId);
  } catch (e) {
    autoblogPageLog(tabId, "attach failed: " + e.message + " (F12 닫고 재시도)");
    return { error: e.message, bodyOk: false, titleOk: false, method: "cdp" };
  }

  try {
    if (hasRichBlocks && draft.blocks && draft.blocks.length) {
      await autoblogFillBlocksRich(tabId, draft.blocks, coords.body, editorFrameId);
      await autoblogDebuggerSleep(600);
    } else if (content && !hasRichBlocks && (!mainPaste || !mainPaste.ok)) {
      await autoblogCdpFillBody(tabId, content, coords.body, editorFrameId);
      await autoblogDebuggerSleep(500);
    }
    if (title && !draft._skipTitle) {
      autoblogPageLog(tabId, "title len=" + title.length);
      var titleFilled = await autoblogCdpFillSelector(tabId, SEL_TITLE_INPUT, title, "title", editorFrameId);
      if (!titleFilled && coords.title) {
        await autoblogCdpFillAt(tabId, coords.title, title, "title");
      }
    }
  } catch (e) {
    autoblogPageLog(tabId, "fill error: " + e.message);
  } finally {
    await autoblogDebuggerDetach(tabId);
  }

  await autoblogDebuggerSleep(700);
  var check = await autoblogVerifyFill(tabId, draft._skipTitle ? "" : title, content, editorFrameId);

  if (check && !check.titleOk && title && !draft._skipTitle) {
    var titleSnip = String(title).slice(0, 8);
    if (check.titlePreview && check.titlePreview.indexOf(titleSnip) !== -1) {
      check.titleOk = true;
      autoblogPageLog(tabId, "title already ok, skip retry");
    } else {
      autoblogPageLog(tabId, "title retry, got: " + (check.titlePreview || ""));
      try {
        await autoblogDebuggerAttach(tabId);
        await autoblogCdpFillSelector(tabId, SEL_TITLE_INPUT, title, "title", editorFrameId);
        if (coords.title) await autoblogCdpFillAt(tabId, coords.title, title, "title");
      } catch (e) {
        autoblogPageLog(tabId, "title retry error: " + e.message);
      } finally {
        await autoblogDebuggerDetach(tabId);
      }
      await autoblogDebuggerSleep(600);
      check = await autoblogVerifyFill(tabId, draft._skipTitle ? "" : title, content, editorFrameId);
    }
  }

  if (check && !check.bodyOk && hasRichBlocks && draft.blocks && draft.blocks.length) {
    autoblogPageLog(tabId, "body retry rich blocks, got: " + (check.bodyPreview || ""));
    try {
      await autoblogDebuggerAttach(tabId);
      await autoblogFillBlocksRich(tabId, draft.blocks, coords.body, editorFrameId);
    } catch (e) {
      autoblogPageLog(tabId, "rich blocks retry error: " + e.message);
    } finally {
      await autoblogDebuggerDetach(tabId);
    }
    await autoblogDebuggerSleep(900);
    check = await autoblogVerifyFill(tabId, draft._skipTitle ? "" : title, content, editorFrameId);
  }

  if (check && !check.bodyOk && content && !hasRichBlocks) {
    autoblogPageLog(tabId, "body retry MAIN paste, got: " + (check.bodyPreview || ""));
    var mainRetry = await autoblogMainWorldPasteBody(tabId, content, editorFrameId);
    autoblogPageLog(
      tabId,
      "MAIN retry ok=" + !!(mainRetry && mainRetry.ok) + " len=" + ((mainRetry && mainRetry.len) || 0)
    );
    await autoblogDebuggerSleep(900);
    check = await autoblogVerifyFill(tabId, draft._skipTitle ? "" : title, content, editorFrameId);
  }

  if (check && !check.bodyOk && content && !hasRichBlocks) {
    autoblogPageLog(tabId, "body retry CDP paste, got: " + (check.bodyPreview || ""));
    try {
      await autoblogDebuggerAttach(tabId);
      await autoblogCdpFillBody(tabId, content, coords.body, editorFrameId);
    } catch (e) {
      autoblogPageLog(tabId, "body retry error: " + e.message);
    } finally {
      await autoblogDebuggerDetach(tabId);
    }
    await autoblogDebuggerSleep(900);
    check = await autoblogVerifyFill(tabId, draft._skipTitle ? "" : title, content, editorFrameId);
  }

  if (check && !check.bodyOk && content) {
    autoblogPageLog(tabId, "body retry by-lines, got: " + (check.bodyPreview || ""));
    try {
      await autoblogDebuggerAttach(tabId);
      await autoblogCdpFillBodyRetry(tabId, content, coords.body, editorFrameId);
    } catch (e) {
      autoblogPageLog(tabId, "body by-lines error: " + e.message);
    } finally {
      await autoblogDebuggerDetach(tabId);
    }
    await autoblogDebuggerSleep(900);
    check = await autoblogVerifyFill(tabId, draft._skipTitle ? "" : title, content, editorFrameId);
  }

  if (!check) {
    return { bodyOk: false, titleOk: false, method: "cdp" };
  }

  autoblogPageLog(
    tabId,
    "done titleOk=" + check.titleOk + " bodyOk=" + check.bodyOk + " bodyLen=" + check.bodyLen
  );

  var saved = false;
  if (check.bodyOk || check.titleOk) {
    saved = await autoblogClickSave(tabId);
  }

  return {
    bodyOk: check.bodyOk,
    titleOk: check.titleOk,
    bodyLen: check.bodyLen,
    saved: saved,
    titlePreview: check.titlePreview,
    bodyPreview: check.bodyPreview,
    method: "cdp",
  };
}
