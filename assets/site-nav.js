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
