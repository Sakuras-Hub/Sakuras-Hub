/* Sakura’s Hub — spatial navigation for TV remotes and gamepads.
   Arrow keys, OK/Enter and Back move a visible focus ring across the page.
   On a normal desktop it stays out of the way: arrows keep scrolling,
   keyboard focus works exactly as before. It engages on TV-like browsers,
   when a gamepad is connected, or with ?tv=1 / localStorage sakura-tv=1. */
(function () {
  "use strict";

  if (window.__sakuraTVLoaded) return;
  window.__sakuraTVLoaded = true;

  var FOCUSABLE =
    'a[href],button:not([disabled]),input:not([disabled]):not([type="hidden"]),' +
    'select:not([disabled]),textarea:not([disabled]),summary,[tabindex]:not([tabindex="-1"])';

  function detectTV() {
    try {
      if (/[?&]tv=1\b/.test(location.search)) return true;
      if (localStorage.getItem("sakura-tv") === "1") return true;
    } catch (e) {}
    var ua = navigator.userAgent || "";
    if (
      /(SmartTV|SMART-TV|Tizen|Web0S|webOS|NetCast|BRAVIA|AFT[A-Z]|Android TV|Google ?TV|HbbTV|Opera TV|CrKey|Roku|PlayStation|Xbox|AppleTV|tvOS)/i.test(
        ua
      )
    ) {
      return true;
    }
    try {
      // A real TV has no pointing device at all. This deliberately avoids
      // "coarse" pointers, which also match touch laptops, where the page
      // must keep its normal desktop size.
      if (matchMedia("(hover: none) and (pointer: none) and (min-width: 900px)").matches)
        return true;
    } catch (e) {}
    return false;
  }

  var isTV = detectTV();
  document.documentElement.classList.add(isTV ? "tv-ui" : "tv-ready");

  var focusSet = [];
  var current = -1;
  var focusMode = false;
  var observer = null;
  var rebuildTimer = null;
  var padPrev = {};

  function isVisible(el) {
    if (!el || el.tabIndex < 0) return false;
    var rect = el.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2) return false;
    var cs = getComputedStyle(el);
    if (
      cs.display === "none" ||
      cs.visibility === "hidden" ||
      parseFloat(cs.opacity) === 0 ||
      el.closest("[hidden]")
    ) {
      return false;
    }
    return (
      rect.bottom > -2 &&
      rect.right > -2 &&
      rect.top < (window.innerHeight || 0) + 2000 &&
      rect.left < (window.innerWidth || 0) + 2000
    );
  }

  function collect() {
    var all = document.querySelectorAll(FOCUSABLE);
    var out = [];
    for (var i = 0; i < all.length; i++) {
      if (isVisible(all[i])) out.push(all[i]);
    }
    return out;
  }

  function center(el) {
    var r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, r: r };
  }

  function nearest(el, dir) {
    var c = center(el);
    var best = -1;
    var bestD = Infinity;
    for (var i = 0; i < focusSet.length; i++) {
      var n = focusSet[i];
      if (n === el) continue;
      var nc = center(n);
      var dx = nc.x - c.x;
      var dy = nc.y - c.y;
      var ok = false;
      if (dir === "up" && dy < -6) ok = true;
      else if (dir === "down" && dy > 6) ok = true;
      else if (dir === "left" && dx < -6) ok = true;
      else if (dir === "right" && dx > 6) ok = true;
      if (!ok) continue;

      // Prefer elements that share a row/column with the current one.
      var aligned =
        dir === "up" || dir === "down"
          ? !(nc.r.right < c.r.left || nc.r.left > c.r.right)
          : !(nc.r.bottom < c.r.top || nc.r.top > c.r.bottom);

      var d = Math.abs(dx) + Math.abs(dy) * 0.5;
      if (aligned) d *= 0.6;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return best;
  }

  function paint(idx) {
    if (idx < 0 || idx >= focusSet.length) return;
    var prev = focusSet[current];
    if (prev) {
      prev.classList.remove("tv-focus");
    }
    current = idx;
    var el = focusSet[idx];
    el.classList.add("tv-focus");
    try {
      el.focus({ preventScroll: true });
    } catch (e) {
      el.focus();
    }
    el.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" });
  }

  function clearPaint() {
    if (focusSet[current]) focusSet[current].classList.remove("tv-focus");
    current = -1;
  }

  function enter() {
    if (focusMode && current >= 0 && current < focusSet.length) {
      // Keep the current position if it is still reachable.
      paint(current);
      return true;
    }
    focusSet = collect();
    if (!focusSet.length) return false;
    focusMode = true;
    paint(0);
    return true;
  }

  function leave() {
    clearPaint();
    focusMode = false;
  }

  function rebuild() {
    var prevEl = focusSet[current] || null;
    focusSet = collect();
    if (!focusSet.length) {
      leave();
      return;
    }
    if (prevEl && focusSet.indexOf(prevEl) !== -1) {
      current = focusSet.indexOf(prevEl);
    } else if (focusMode) {
      current = Math.min(current < 0 ? 0 : current, focusSet.length - 1);
    } else {
      current = -1;
    }
  }

  function scheduleRebuild() {
    if (rebuildTimer) return;
    rebuildTimer = setTimeout(function () {
      rebuildTimer = null;
      rebuild();
    }, 150);
  }

  function back() {
    var dd = document.querySelector(".fl-custom-dd.open");
    if (dd) {
      var trigger = dd.querySelector(".fl-trigger");
      if (trigger) trigger.click();
      else dd.classList.remove("open");
      return true;
    }
    var overlay = document.querySelector(
      ".modal-overlay.show,.guide-overlay.show,.suit-modal-overlay.show,#dialogOverlay.show"
    );
    if (overlay) {
      var close = overlay.querySelector(
        ".guide-close,.btn-exit,[data-close],.suit-modal-close,button"
      );
      if (close) close.click();
      else overlay.classList.remove("show");
      return true;
    }
    if (focusMode) {
      leave();
      return true;
    }
    return false;
  }

  function focusedIsEditable() {
    var el = document.activeElement;
    if (!el) return false;
    var tag = el.tagName;
    return (
      tag === "INPUT" ||
      tag === "TEXTAREA" ||
      tag === "SELECT" ||
      el.isContentEditable ||
      el.getAttribute("role") === "combobox"
    );
  }

  function activate() {
    var el = document.activeElement;
    if (!el) return;
    if (el === document.body) {
      enter();
      return;
    }
    if (focusedIsEditable()) return; // let the on-screen keyboard / native input act
    var tag = el.tagName;
    if (tag === "A" || tag === "BUTTON" || tag === "SUMMARY") {
      el.click();
    } else {
      el.click();
    }
  }

  function onKey(e) {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (focusedIsEditable()) return;

    var nav = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"];
    if (nav.indexOf(e.key) !== -1) {
      // Outside TV mode the arrows must keep scrolling the page.
      if (!isTV && !focusMode) return;
      var dir = e.key.slice(5).toLowerCase();
      if (!focusMode) {
        if (!enter()) return;
        e.preventDefault();
        return;
      }
      var idx = nearest(focusSet[current] || document.activeElement, dir);
      if (idx >= 0) paint(idx);
      e.preventDefault();
      e.stopPropagation();
      return;
    }

    if (e.key === "Enter" || e.key === " ") {
      if (!isTV && !focusMode) return;
      if (!focusMode) {
        enter();
        e.preventDefault();
        return;
      }
      if (e.key === " ") {
        activate();
        e.preventDefault();
      }
      // Enter is left to the browser's native activation of the focused control.
      return;
    }

    if (e.key === "Escape" || e.key === "Backspace" || e.key === "BrowserBack") {
      if (!isTV && !focusMode) return;
      if (back()) {
        e.preventDefault();
        e.stopPropagation();
      }
    }
  }

  function pollPads() {
    var pads = navigator.getGamepads ? navigator.getGamepads() : [];
    var any = false;
    for (var i = 0; i < pads.length; i++) {
      var gp = pads[i];
      if (!gp) continue;
      any = true;
      var prev = padPrev[gp.index] || (padPrev[gp.index] = {});
      var buttons = gp.buttons;

      function edge(b, fn) {
        if (!buttons[b]) return;
        var down = buttons[b].pressed || buttons[b].value > 0.5;
        if (down && !prev[b]) fn();
        prev[b] = down;
      }

      edge(12, function () { step("up"); });
      edge(13, function () { step("down"); });
      edge(14, function () { step("left"); });
      edge(15, function () { step("right"); });
      edge(0, function () { isTV = true; document.documentElement.classList.add("tv-ui"); if (!focusMode) enter(); else activate(); });
      edge(1, function () { back(); });
      edge(9, function () { back(); });
    }
    if (any) requestAnimationFrame(pollPads);
    else setTimeout(pollPads, 1500);
  }

  function step(dir) {
    if (!focusMode) {
      enter();
      return;
    }
    var idx = nearest(focusSet[current] || document.activeElement, dir);
    if (idx >= 0) paint(idx);
  }

  function injectSkipLink() {
    if (document.querySelector(".sakura-skip-link")) return;
    var target = document.querySelector(
      "main, [role='main'], .page, .container, #grid, #view-home, .hero, .app-section"
    );
    if (!target) {
      // Last resort: the first content element that is not the nav/header/canvas.
      var kids = document.body.children;
      for (var i = 0; i < kids.length; i++) {
        var k = kids[i];
        if (k.tagName === "HEADER" || k.tagName === "CANVAS" || k.tagName === "SCRIPT")
          continue;
        target = k;
        break;
      }
    }
    if (!target) return;
    if (!target.id) target.id = "sakura-main";
    var a = document.createElement("a");
    a.className = "sakura-skip-link";
    a.href = "#" + target.id;
    a.textContent = "Skip to content";
    a.addEventListener("click", function () {
      target.setAttribute("tabindex", "-1");
      target.focus({ preventScroll: true });
    });
    document.body.insertBefore(a, document.body.firstChild);
  }

  function init() {
    injectSkipLink();
    document.addEventListener("keydown", onKey, true);
    document.addEventListener("pointerdown", function () {
      if (focusMode) leave();
    }, true);

    observer = new MutationObserver(scheduleRebuild);
    if (document.body) {
      observer.observe(document.body, { childList: true, subtree: true });
    }

    window.addEventListener("gamepadconnected", function () {
      isTV = true;
      document.documentElement.classList.add("tv-ui");
      pollPads();
    });
    window.addEventListener("gamepaddisconnected", function (e) {
      if (e.gamepad) delete padPrev[e.gamepad.index];
    });

    if (navigator.getGamepads) {
      var pads = navigator.getGamepads();
      for (var i = 0; i < pads.length; i++) {
        if (pads[i]) {
          pollPads();
          break;
        }
      }
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

  window.SakuraTV = {
    isTV: function () { return isTV; },
    enable: function () { isTV = true; document.documentElement.classList.add("tv-ui"); enter(); },
    disable: function () { leave(); },
    focusFirst: enter
  };
})();
