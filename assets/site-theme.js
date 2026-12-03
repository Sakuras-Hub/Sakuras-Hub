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
})();
