/* Sakura’s Hub — shared behaviour for the universal top bar and back-to-top. */
(function () {
  "use strict";

  var reduce = false;
  try {
    reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch (e) {}

  /* ---------- theme switch (one owner, so pages don't double-toggle) ---------- */
  function paintThemeButton(btn) {
    if (!btn) return;
    var dark = document.documentElement.getAttribute("data-theme") !== "light";
    var icon = btn.querySelector("#themeIcon") || btn.querySelector("span");
    if (icon) icon.textContent = dark ? "🌙" : "☀️";
    var label = dark ? "Switch to light theme" : "Switch to dark theme";
    btn.setAttribute("aria-label", label);
    btn.setAttribute("title", label);
  }

  function setTheme(next) {
    document.documentElement.setAttribute("data-theme", next);
    document.documentElement.style.colorScheme = next;
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", next === "light" ? "#f7f5fb" : "#06060d");
    try {
      localStorage.setItem("sakura-theme", next);
    } catch (e) {}
    document.querySelectorAll("#themeBtn").forEach(paintThemeButton);
    document.dispatchEvent(
      new CustomEvent("sakura:themechange", { detail: { theme: next } }),
    );
  }

  document.addEventListener(
    "click",
    function (event) {
      var btn = event.target.closest && event.target.closest("#themeBtn");
      if (!btn) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      setTheme(
        document.documentElement.getAttribute("data-theme") === "light"
          ? "dark"
          : "light",
      );
    },
    true,
  );

  /* ---------- back to top ---------- */
  var toTop = document.createElement("button");
  toTop.type = "button";
  toTop.className = "to-top";
  toTop.id = "toTop";
  toTop.setAttribute("aria-label", "Back to top");
  toTop.setAttribute("title", "Back to top");
  toTop.textContent = "↑";
  document.body.appendChild(toTop);

  function updateToTop() {
    var y = window.pageYOffset || document.documentElement.scrollTop || 0;
    toTop.classList.toggle("is-visible", y > 420);
  }

  window.addEventListener("scroll", updateToTop, { passive: true });
  updateToTop();

  toTop.addEventListener("click", function () {
    // Keep any app-view hash: Directory/Products drive their views from it.
    window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
  });

  /* ---------- smooth in-page jumps, without hijacking app-style nav ---------- */
  document.addEventListener("click", function (event) {
    var a = event.target.closest && event.target.closest('a[href^="#"]');
    if (!a || a.hasAttribute("data-view") || a.hasAttribute("data-scroll")) return;
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey) return;
    var hash = a.getAttribute("href");
    if (!hash || hash === "#" || /^#(reload)?$/.test(hash)) return;
    var id;
    try {
      id = decodeURIComponent(hash.slice(1));
    } catch (e) {
      id = hash.slice(1);
    }
    var target = document.getElementById(id);
    if (!target) return;
    event.preventDefault();
    target.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    try {
      history.replaceState(null, "", hash);
    } catch (e) {
      window.location.hash = hash;
    }
  });

  /* ---------- sakura path background (own file, loaded next to this one) ---------- */
  (function () {
    var me = document.querySelector("script[data-site-nav]");
    var src = me && me.getAttribute("src");
    if (!src || document.querySelector("script[data-sakura-path]")) return;
    var el = document.createElement("script");
    el.src = src.replace(/site-nav\.js(\?.*)?$/, "sakura-path.js$1");
    el.setAttribute("data-sakura-path", "");
    el.defer = true;
    var isHomePage = /\/(index(\.html)?)?$/.test(location.pathname);
    var start = function () { if (!document.head.contains(el)) document.head.appendChild(el); };
    if (isHomePage) { start(); return; }
    /* other pages: let the content draw first, then start the animated background when the browser is idle */
    var later = function () { if (window.requestIdleCallback) requestIdleCallback(start, { timeout: 2500 }); else setTimeout(start, 400); };
    if (document.readyState === "complete") later(); else window.addEventListener("load", later);
  })();

  /* Keep the theme button correct when the bootstrap already stored a choice. */
  paintThemeButton(document.getElementById("themeBtn"));

  /* On narrow screens the active page should be visible without swiping. */
  var active = document.querySelector('.site-nav-links a[aria-current="page"]');
  if (active && active.scrollIntoView) {
    try {
      active.scrollIntoView({ block: "nearest", inline: "center" });
    } catch (e) {}
  }
})();

/* Phone menu button, and a "More" menu for the less-used Directory buttons. */
(function () {
  "use strict";
  var nav = document.querySelector(".site-nav");
  var links = nav && nav.querySelector(".site-nav-links");
  if (links) {
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "nav-menu-btn";
    btn.textContent = "☰ Menu";
    btn.setAttribute("aria-expanded", "false");
    links.parentNode.appendChild(btn);
    nav.classList.add("has-menu");
    var setOpen = function (open) {
      nav.classList.toggle("menu-open", open);
      btn.setAttribute("aria-expanded", String(open));
    };
    btn.addEventListener("click", function () { setOpen(!nav.classList.contains("menu-open")); });
    document.addEventListener("click", function (e) {
      if (!btn.contains(e.target)) setOpen(false);
    }, true);
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && nav.classList.contains("menu-open")) { setOpen(false); btn.focus(); }
    });
  }

  function addMore() {
    var bar = document.getElementById("filterBar");
    if (!bar || bar.querySelector(".more-menu")) return;
    var items = ["favExport", "favImport", "shareViewBtn"]
      .map(function (id) { return document.getElementById(id); })
      .filter(Boolean);
    if (!items.length) return;
    var more = document.createElement("details");
    more.className = "more-menu";
    var summary = document.createElement("summary");
    summary.className = "fl-toggle";
    summary.textContent = "More ▾";
    var list = document.createElement("div");
    list.className = "more-list";
    items.forEach(function (item) { list.appendChild(item); });
    more.appendChild(summary);
    more.appendChild(list);
    bar.insertBefore(more, document.getElementById("sortSelect"));
    document.addEventListener("click", function (e) { if (!more.contains(e.target)) more.open = false; });
  }
  if (document.readyState === "complete") addMore();
  else window.addEventListener("load", addMore);
})();
