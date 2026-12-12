/* Dark by default; a stored light choice is the only thing that overrides it.
   Loaded synchronously in <head> so the first paint never flashes light. */
(function () {
  "use strict";
  var theme = "dark";
  try {
    // Pin the default so a later OS theme change can't silently flip the site.
    if (!localStorage.getItem("sakura-theme")) localStorage.setItem("sakura-theme", "dark");
    if (localStorage.getItem("sakura-theme") === "light") theme = "light";
  } catch (e) {}
  document.documentElement.setAttribute("data-theme", theme);
  document.documentElement.style.colorScheme = theme;
  var meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", theme === "light" ? "#f7f5fb" : "#06060d");
  // Background choice: "path" (ASCII sakura path, default) or "classic" (the old petals).
  var bg = "path";
  try { if (localStorage.getItem("sakura-bg") === "classic") bg = "classic"; } catch (e) {}
  document.documentElement.setAttribute("data-bg", bg);
  // Arriving through a gate: start on the theme's colour and let the path fade in (see site-nav.css).
  try {
    var w = sessionStorage.getItem("sakura-walk");
    if (w && Date.now() - +w < 12000 && bg === "path" &&
        !(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches)) {
      document.documentElement.setAttribute("data-arrive", "");
      // never get stuck dark if the background script can't load
      setTimeout(function () { document.documentElement.removeAttribute("data-arrive"); }, 3000);
    }
  } catch (e) {}
})();
