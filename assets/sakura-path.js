/* Sakura's Hub: the ASCII sakura path background.
 *
 *  - Home: a blossom field with one road that forks into a path per page (each with its own gate).
 *    Clicking a page link turns the camera onto that path and walks down the middle of it.
 *  - Every other page: the same lane, dimmed behind the content, tinted with that page's colours.
 *  - A lantern button in the top bar switches to the old petal background (remembered per visitor).
 *  - Dark theme is a moonlit night, light theme is a spring day (see NIGHT and DAY below).
 *  - Page changes fade through the theme's background colour.
 *
 * Edit the colours of a page's path in THEMES below. Pages not listed get a colour from SECTION_COLORS.
 */
(function () {
  "use strict";
  if (window.__sakuraPath) return;
  window.__sakuraPath = 1;

  var doc = document, root = doc.documentElement;
  var REDUCE = false;
  try { REDUCE = matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) {}

  /* ---------------- per-page colours ---------------- */
  // g: gate, l: lantern glow, h: horizon haze, m: moon tint
  var THEMES = {
    index:      { g: [196, 38, 40],   l: [255, 150, 60],  h: [150, 70, 130], label: "Home" },
    directory:  { g: [206, 44, 48],   l: [255, 140, 50],  h: [160, 66, 110], label: "Directory" },
    products:   { g: [222, 164, 44],  l: [255, 200, 90],  h: [160, 110, 70], label: "Products" },
    about:      { g: [150, 96, 226],  l: [200, 160, 255], h: [112, 74, 160], label: "About" },
    faq:        { g: [40, 176, 176],  l: [120, 240, 230], h: [60, 120, 140], label: "FAQ" },
    donate:     { g: [236, 92, 144],  l: [255, 160, 190], h: [170, 66, 120], label: "Support" },
    disclaimer: { g: [168, 174, 192], l: [220, 226, 245], h: [110, 100, 140], label: "Disclaimer" }
  };
  var HOME_PATHS = ["directory", "products", "about", "faq", "donate", "disclaimer"];
  var SECTION_COLORS = [
    [206, 44, 48], [222, 164, 44], [150, 96, 226], [40, 176, 176],
    [236, 92, 144], [96, 160, 236], [120, 200, 96], [232, 120, 60]
  ];

  function hashStr(s) { var h = 7; for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; }
  function themeFor(key) {
    if (THEMES[key]) return THEMES[key];
    var g = SECTION_COLORS[hashStr(key) % SECTION_COLORS.length];
    return { g: g, l: [Math.min(255, g[0] + 60), Math.min(255, g[1] + 60), Math.min(255, g[2] + 60)], h: [g[0] * .55 + 40, g[1] * .4 + 30, g[2] * .55 + 60], label: key };
  }

  /* ---------------- night (dark theme) + day (light theme) ---------------- */
  var NIGHT = {
    day: false, paper: [6, 6, 13], fog: [50, 24, 70],
    sky: ["#05050c", "#1a0b2b"], ground: ["#5a2c66", "#34194a", "#0d0716"], stone: [128, 98, 164], lane: ["#54406e", "#2a1d3e"], seam: "rgba(8,4,18,.6)",
    pinks: [[255, 183, 197], [255, 158, 196], [255, 95, 175], [255, 209, 220], [214, 80, 150]],
    blooms: [[170, 134, 144], [164, 120, 136], [160, 104, 132], [176, 150, 160], [160, 62, 112]],
    petalSite: [[255, 209, 220], [255, 183, 197], [255, 158, 196], [255, 95, 175]], eyeSite: [185, 140, 255],
    bloomShade: [28, 6, 28], bloomEye: [52, 10, 40], canopy: [92, 34, 92], trunk: [48, 20, 36], twig: [34, 14, 28],
    falling: ["#ffd0e2", "#fff0f6"]
  };
  var DAY = {
    day: true, paper: [241, 236, 246], fog: [226, 214, 238],
    sky: ["#a9c2ee", "#d9d0f0"], ground: ["#c3a6cf", "#dccbe2", "#f1ecf6"], stone: [146, 116, 172], lane: ["#bba3cd", "#977eb2"], seam: "rgba(84,56,112,.55)",
    pinks: [[240, 140, 182], [224, 80, 143], [208, 31, 122], [250, 180, 210], [168, 17, 95]],
    blooms: [[255, 186, 216], [240, 120, 170], [224, 80, 143], [255, 214, 232], [208, 31, 122]],
    petalSite: [[255, 170, 205], [240, 120, 170], [224, 80, 143], [208, 31, 122]], eyeSite: [155, 63, 208],
    bloomShade: [190, 84, 136], bloomEye: [146, 32, 92], canopy: [192, 84, 142], trunk: [96, 56, 70], twig: [110, 70, 90],
    falling: ["#e0679c", "#cc3f80"]
  };

  /* ---------------- page keys + paths ---------------- */
  function keyOf(pathname) {
    var p = pathname.replace(/\/+$/, "");
    if (pathname.slice(-1) === "/" || p === "") return "index";
    var parts = p.split("/"), last = parts[parts.length - 1];
    if (/\.[a-z0-9]+$/i.test(last) && !/\.html?$/i.test(last)) return null;
    last = last.replace(/\.html?$/i, "");
    if (last === "index") return "index";
    if (parts.length > 1 && parts[parts.length - 2] === "sections") return "sections/" + last;
    return last;
  }
  // Weak phones / saver mode get fewer extra trees so the walk stays smooth. (Check once at load.)
  var LITE = false;
  try {
    var nav = navigator, con = nav.connection || {};
    LITE = !!(con.saveData || (nav.deviceMemory && nav.deviceMemory <= 4) || (nav.hardwareConcurrency && nav.hardwareConcurrency <= 4));
  } catch (e) {}
  var curKey = keyOf(location.pathname) || "index";
  var isHome = curKey === "index";

  function bgPref() { try { return localStorage.getItem("sakura-bg") === "classic" ? "classic" : "path"; } catch (e) { return "path"; } }
  function isDark() { return root.getAttribute("data-theme") !== "light"; }
  function active() { return bgPref() === "path"; }

  /* ---------------- math helpers ---------------- */
  var hash = function (i, k) { var s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s); };
  var mod = function (a, n) { return ((a % n) + n) % n; };
  var clamp = function (v, a, b) { return Math.min(b, Math.max(a, v)); };
  var smooth = function (x) { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
  var lerp = function (a, b, k) { return a + (b - a) * k; };
  var lerpA = function (a, b, k) { return [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)]; };
  var PI2 = 6.283185;

  /* ---------------- engine ---------------- */
  var engine = null, walking = null, arrive = false;

  function boot() {
    if (engine) return engine;

    var wrap = doc.createElement("div");
    wrap.className = "sp-wrap" + (isHome ? " sp-home" : "");
    wrap.setAttribute("aria-hidden", "true");
    var cv = doc.createElement("canvas");
    wrap.appendChild(cv);
    doc.body.insertBefore(wrap, doc.body.firstChild);
    var ctx = cv.getContext("2d");
    var glcv = doc.createElement("canvas");
    var gl = null;
    try { gl = glcv.getContext("webgl", { antialias: false, alpha: false, powerPreference: "high-performance" }); } catch (e) {}
    var off = doc.createElement("canvas");
    var octx = off.getContext("2d", gl ? { alpha: false } : { willReadFrequently: true });

    var RAMP = " .,:;+*oxO%#&";
    var C = isDark() ? NIGHT : DAY;
    var CELL_PX = 4, MAX_CELLS = 180000;
    var W, H, dpr, cw, ch, cols, rows, VH, S, cx, cy, noise, SS = 1;
    var quality = 1, running = false, GL = null;
    var OX = 0, SCL = 1, camX = 0, camY = 0;
    var cpx = 0, cpz = 0, yaw = 0, trav = 0;       // camera position / heading / distance travelled
    var th = themeFor(curKey);                      // this page's colours
    var hv = [0, 0, 0, 0, 0, 0], hvT = [0, 0, 0, 0, 0, 0];
    var dts = 1, lastNow = 0;

    var FK = 1;
    var mix = function (c, z) {
      var k = Math.pow(clamp(z * FK / 30, 0, 1), .85);
      return "rgb(" + (c[0] + (C.fog[0] - c[0]) * k | 0) + "," + (c[1] + (C.fog[1] - c[1]) * k | 0) + "," + (c[2] + (C.fog[2] - c[2]) * k | 0) + ")";
    };

    /* --- detailed blossom sprites for the falling blossoms (rebuilt when the theme changes) --- */
    var BLOSSOMS = null, BLOSSOMS_DAY = null;
    function blossomSprites() {
      if (BLOSSOMS && BLOSSOMS_DAY === C.day) return BLOSSOMS;
      var DK = C.day ? 1 : .62;   // the night glyph shader brightens x1.7; pre-dim so the site pinks survive instead of clipping to white
      var rgb = function (c, k) { return "rgb(" + (c[0] * k * DK | 0) + "," + (c[1] * k * DK | 0) + "," + (c[2] * k * DK | 0) + ")"; };
      var PS = C.petalSite, out = [], N = 96;
      for (var v = 0; v < 8; v++) {
        var cv2 = doc.createElement("canvas"); cv2.width = cv2.height = N;
        var g = cv2.getContext("2d"); g.translate(N / 2, N / 2); g.rotate(v * .37);
        var flower = v % 4 !== 3, R = N * (flower ? .47 : .3);
        var base = PS[v % PS.length], tipc = PS[(v + 2) % PS.length];
        var n = flower ? 5 : 1, len = R, wide = len * (flower ? .62 : .5);
        if (!flower) g.translate(0, len * .5);
        for (var k = 0; k < n; k++) {
          g.beginPath(); g.moveTo(0, 0);
          g.bezierCurveTo(-wide * 1.05, -len * .22, -wide * 1.1, -len * .8, -wide * .3, -len);
          g.lineTo(0, -len * .84); g.lineTo(wide * .3, -len);
          g.bezierCurveTo(wide * 1.1, -len * .8, wide * 1.05, -len * .22, 0, 0);
          var gr = g.createRadialGradient(0, -len * .05, 0, 0, -len * .55, len * .75);
          gr.addColorStop(0, rgb(base, .5)); gr.addColorStop(.3, rgb(base, 1)); gr.addColorStop(1, rgb(tipc, 1));
          g.fillStyle = gr; g.fill();
          g.lineWidth = 1.4; g.strokeStyle = rgb(base, C.day ? .6 : .75); g.stroke();
          g.lineWidth = 1.1; g.strokeStyle = rgb(base, .5); g.globalAlpha = .65;
          g.beginPath(); g.moveTo(0, -len * .1); g.lineTo(0, -len * .72);
          g.moveTo(0, -len * .15); g.quadraticCurveTo(-wide * .45, -len * .4, -wide * .5, -len * .7);
          g.moveTo(0, -len * .15); g.quadraticCurveTo(wide * .45, -len * .4, wide * .5, -len * .7); g.stroke();
          g.globalAlpha = 1;
          if (flower) g.rotate(PI2 / 5);
        }
        if (flower) {
          g.fillStyle = rgb(base, .4); g.beginPath(); g.arc(0, 0, R * .2, 0, PI2); g.fill();
          g.strokeStyle = g.fillStyle = rgb(C.eyeSite, 1); g.lineWidth = 1.3;
          for (var q = 0; q < 9; q++) {
            var an = q / 9 * PI2 + .2, sr = R * (.32 + hash(q + v, 406) * .14);
            g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(an) * sr, Math.sin(an) * sr); g.stroke();
            g.beginPath(); g.arc(Math.cos(an) * sr, Math.sin(an) * sr, R * .06, 0, PI2); g.fill();
          }
        }
        out.push(cv2);
      }
      BLOSSOMS = out; BLOSSOMS_DAY = C.day;
      return out;
    }
    var P = function (X, Y, z) { return [cx + (OX + X * SCL - camX) * S / z, cy + (1.2 + (Y - 1.2) * SCL - camY) * S / z]; };

    var petals = Array.from({ length: 260 }, function (_, i) { return { x: (hash(i, 1) - .5) * 14, y: -3.8 + hash(i, 2) * 5, z: hash(i, 3) * 26, ph: hash(i, 4) * 6.28, v: .004 + hash(i, 8) * .006 }; });
    var stars = Array.from({ length: 70 }, function (_, i) { return [hash(i, 11), hash(i, 12) * .5, hash(i, 13)]; });
    var gpet = Array.from({ length: 1600 }, function (_, i) { return { x: (hash(i, 21) - .5) * 44, z: hash(i, 22) * 34 - 2, c: hash(i, 23) }; });

    /* --- blossom sprites (pre-rendered five-petal flowers and clumps) --- */
    var NB = 8, NV = 6;
    var SPR, CLUMP;
    var CW = 256, CH = 208, FS = 25;
    function buildSprites() {
    SPR = C.blooms.map(function (c) {
      return Array.from({ length: NB }, function (_, zb) {
        return [0, 1].map(function (v) {
          var s = doc.createElement("canvas"); s.width = s.height = 32;
          var g = s.getContext("2d"); g.translate(16, 16); g.rotate(.3 + v * .63);
          var dz = zb * 3.75 + 1.9;
          g.globalAlpha = .92; g.fillStyle = mix(C.bloomShade, dz);
          g.beginPath(); g.arc(0, 0, 15.2, 0, PI2); g.fill(); g.globalAlpha = 1;
          g.fillStyle = mix(c, dz);
          for (var p = 0; p < 5; p++) { g.rotate(PI2 / 5); g.beginPath(); g.arc(0, -8, 6.8, 0, PI2); g.fill(); }
          g.fillStyle = mix(C.bloomEye, dz);
          g.beginPath(); g.arc(0, 0, 5.6, 0, PI2); g.fill();
          return s;
        });
      });
    });
    CLUMP = Array.from({ length: NV }, function (_, v) {
      return Array.from({ length: NB }, function (_, zb) {
        var s = doc.createElement("canvas"); s.width = CW; s.height = CH;
        var g = s.getContext("2d");
        for (var k = 0; k < 105; k++) {
          var ang = hash(v + 1, k + 100) * PI2, rad = Math.sqrt(hash(v + 1, k + 140));
          var x = CW / 2 + Math.cos(ang) * rad * (CW / 2 - FS / 2), y = CH / 2 + Math.sin(ang) * rad * (CH / 2 - FS / 2);
          if (Math.sin(x * .034 + v) * Math.sin(y * .041 - v * .7) > .45) continue;
          var up = clamp(1 - y / CH, 0, 1), u = hash(v + 1, k + 180) * .5 + up * .5;
          var ci = u < .2 ? 4 : u < .4 ? 2 : u < .65 ? 1 : u < .85 ? 0 : 3;
          g.drawImage(SPR[ci][zb][k & 1], x - FS / 2, y - FS / 2, FS, FS);
        }
        return s;
      });
    });
    }
    buildSprites();
    function flowers(X, Y, r, z, a, seed) {
      var w = 2.1 * r * S / z, h = 1.7 * r * S / z;
      if (w < 3) return;
      var p = P(X, Y, z);
      octx.globalAlpha = a;
      octx.drawImage(CLUMP[seed % NV][Math.min(NB - 1, (z / 3.75) | 0)], p[0] - w / 2, p[1] - h / 2, w, h);
    }

    var pal = [];
    for (var kk = 0; kk < 512; kk++) pal[kk] = "rgb(" + ((kk >> 6) * 36 + 18) + "," + (((kk >> 3) & 7) * 36 + 18) + "," + ((kk & 7) * 36 + 18) + ")";

    /* --- layout --- */
    var F = 3.8, BL = 13;                 // fork distance, branch length (home)
    var ANG = [0, 0, 0, 0, 0, 0];
    var solo = false;                     // phones get one straight path with one gate
    function resize() {
      W = Math.max(1, innerWidth); H = Math.max(1, innerHeight); dpr = Math.min(devicePixelRatio || 1, 3);   // 3x phone screens stay sharp
      cv.width = W * dpr; cv.height = H * dpr;
      cw = clamp(W / 320, 3, CELL_PX) * quality;
      cw = Math.round(cw * dpr) / dpr; ch = Math.round(cw * 1.85 * dpr) / dpr;   // whole screen pixels keep characters crisp
      cols = Math.ceil(W / cw); rows = Math.ceil(H / ch);
      while (cols * rows > MAX_CELLS) { cw += 1 / dpr; ch = Math.round(cw * 1.85 * dpr) / dpr; cols = Math.ceil(W / cw); rows = Math.ceil(H / ch); }
      SS = GL ? 2 : 1; off.width = cols * SS; off.height = rows * SS;
      VH = rows * ch / cw;
      var portrait = W / H < .8;
      S = portrait ? cols * 1.75 : Math.min(VH * .85, cols * 1.35);
      cx = cols / 2; cy = VH * (isHome ? .46 : portrait ? .5 : .52);
      var k = clamp(Math.atan(.56 * cols / S), .12, .85);   // how far the outer paths swing out (bigger = more spread)
      var wasSolo = solo;
      solo = isHome && (W < 700 || (H < 500 && W < 1000));
      ANG = [-1, -.64, -.22, .22, .64, 1].map(function (f) { return solo ? 0 : f * k; });
      HITR.length = 0; HITG.length = 0;
      if (FIELD.length && solo !== wasSolo) buildField();   // phone rotated or window resized
      noise = new Float32Array(cols * rows).map(function (_, i) { return hash(i, 77); });
      if (GL) { GL.size(); GL.atlas(); }
    }

    /* --- drawing primitives --- */
    function poly(pts, col, z, a) {
      octx.globalAlpha = a; octx.fillStyle = Array.isArray(col) ? mix(col, z) : col;
      octx.beginPath();
      for (var i = 0; i < pts.length; i++) i ? octx.lineTo(pts[i][0], pts[i][1]) : octx.moveTo(pts[i][0], pts[i][1]);
      octx.closePath(); octx.fill();
    }
    function rect(x0, y0, x1, y1, col, z, a) { poly([P(x0, y0, z), P(x1, y0, z), P(x1, y1, z), P(x0, y1, z)], col, z, a); }

    function lantern(X, Y, z, a, t, i, lc) {
      lc = lc || [255, 150, 50];
      var p = P(X, Y, z), sx = p[0], sy = p[1], r = .2 * SCL * S / Math.max(z, 2.2), fl = .88 + .12 * Math.sin(t * 1.6 + i * 3);
      octx.globalAlpha = a * .2 * fl; octx.fillStyle = "rgb(" + (lc[0] | 0) + "," + (lc[1] * .9 | 0) + "," + (lc[2] * .5 | 0) + ")";
      octx.beginPath(); octx.arc(sx, sy, r * 2.6, 0, PI2); octx.fill();
      octx.globalAlpha = a * .22 * fl; octx.beginPath(); octx.arc(sx, sy, r * 1.6, 0, PI2); octx.fill();
      octx.globalAlpha = a; octx.fillStyle = mix([70, 25, 20], z * .5);
      octx.fillRect(sx - r * .7, sy - r * 1.15, r * 1.4, r * .25); octx.fillRect(sx - r * .7, sy + r * .9, r * 1.4, r * .25);
      octx.fillStyle = mix(lc, z * .5);
      octx.beginPath(); octx.ellipse(sx, sy, r * .85, r, 0, 0, PI2); octx.fill();
      octx.fillStyle = mix([255, 240, 190], z * .5); octx.globalAlpha = a * fl;
      octx.beginPath(); octx.ellipse(sx, sy, r * .45, r * .65, 0, 0, PI2); octx.fill();
      octx.globalAlpha = a * .7; octx.fillStyle = "rgb(110,40,20)";
      octx.fillRect(sx - r * .06, sy - r, r * .12, r * 2);
    }

    function gate(z, a, t, T, glow) {
      var base = C.day ? T.g.map(function (v) { return v * .78; }) : T.g;
      var red = base.map(function (v) { return Math.min(255, v + 36 * glow); });
      var dk = base.map(function (v) { return v * .6; }), blk = [26, 10, 16];
      var hi = T.g.map(function (v) { return Math.min(255, v * 1.3 + 40); });
      for (var q = 0; q < 2; q++) {
        var s = q ? 1 : -1, px = s * 1.62;
        poly([P(px - .11, -1.25, z), P(px + .11, -1.25, z), P(px + .16, 1.2, z), P(px - .16, 1.2, z)], red, z, a);
        rect(px - .09, -1.25, px - .05, 1.1, hi, z, a * .8);
        rect(px - .17, .85, px + .17, 1.25, blk, z, a);
      }
      rect(-2.15, -1.14, 2.15, -.92, red, z, a);
      rect(-2.15, -.92, 2.15, -.88, dk, z, a);
      rect(-.1, -1.85, .1, -1.14, dk, z, a);
      rect(-.3, -1.62, .3, -1.16, dk, z, a);
      rect(-.26, -1.58, .26, -1.2, [150, 100, 48], z, a * .8);
      rect(-2.6, -2.02, 2.6, -1.78, red, z, a);
      poly([P(-3.15, -2.45, z), P(3.15, -2.45, z), P(2.7, -2.02, z), P(-2.7, -2.02, z)], blk, z, a);
      rect(-2.7, -2.06, 2.7, -2.0, dk, z, a);
      lantern(-1.25, -.7, z, a, t, 1, T.l); lantern(1.25, -.7, z, a, t, 2, T.l);
      if (glow > .05) {   // soft halo when the path is hovered or chosen
        var c = P(0, -.3, z), rr = 3.4 * SCL * S / z;
        var g = octx.createRadialGradient(c[0], c[1], rr * .1, c[0], c[1], rr);
        g.addColorStop(0, "rgba(" + T.l[0] + "," + T.l[1] + "," + T.l[2] + "," + (.28 * glow * a) + ")"); g.addColorStop(1, "rgba(" + T.l[0] + "," + T.l[1] + "," + T.l[2] + ",0)");
        octx.globalAlpha = 1; octx.fillStyle = g; octx.beginPath(); octx.arc(c[0], c[1], rr, 0, PI2); octx.fill();
      }
    }

    function cluster(X, Y, r, z, a, seed, darkness, detail) {
      var p = P(X, Y, z), sx = p[0], sy = p[1], pr = r * S / z;
      if (sx + pr * 1.3 < 0 || sx - pr * 1.3 > cols || sy + pr * 1.3 < 0 || sy - pr * 1.3 > VH) return;
      var dk = [C.canopy[0] - darkness, C.canopy[1], C.canopy[2] - darkness];
      octx.globalAlpha = a * .95; octx.fillStyle = mix(dk, z);
      octx.beginPath(); octx.arc(sx, sy, pr * .8, 0, PI2); octx.fill();
      var n = z > 14 ? 3 : 16;
      for (var k = 0; k < n; k++) {
        var ox = (hash(seed, k + 1) - .5) * r * 2, oy = (hash(seed, k + 9) - .5) * r * 1.7;
        var c = C.pinks[Math.floor(hash(seed, k + 20) * 5)];
        var rr = r * (.13 + hash(seed, k + 30) * .17);
        var q = P(X + ox, Y + oy, z);
        octx.globalAlpha = a * (detail && z < 22 ? .3 : 1); octx.fillStyle = mix(c, z);
        octx.beginPath(); octx.arc(q[0], q[1], rr * S / z, 0, PI2); octx.fill();
      }
      if (detail && z < 22) flowers(X, Y, r, z, a, seed);
    }

    // o.x0: trunk position, o.lane: lane tree (tunnel canopy + lantern), otherwise a free-standing field tree
    function tree(i, s, z, a, t, o) {
      var lane = !!o.lane;
      var X0 = o.x0 != null ? o.x0 : s * (3.3 + hash(i, 7) * 1.6), tr = C.trunk;
      if (lane) for (var c = 0; c < 6; c++) cluster(s * (.9 + hash(i, c + 90) * 2), -2.8 - hash(i, c + 95) * 1, .8 + hash(i, c + 100) * .6, z, a, i * 9 + c, 30, true);
      poly([P(X0 - .14, -1.3, z), P(X0 + .14, -1.3, z), P(X0 + .26, 1.2, z), P(X0 - .26, 1.2, z)], tr, z, a);
      octx.strokeStyle = mix(tr, z); octx.lineCap = "round"; octx.globalAlpha = a;
      for (var b = 0; b < 3; b++) {
        octx.lineWidth = Math.max(.5, (.11 - b * .02) * S / z);
        var ex = X0 - s * (1 + b * .7 + hash(i, b + 3)), ey = -1.9 - b * .65 - hash(i, b + 5) * .5;
        var A = P(X0, -.7 - b * .4, z), B = P(ex, ey, z), Q = P(X0 - s * .3, ey - .3, z);
        octx.beginPath(); octx.moveTo(A[0], A[1]); octx.quadraticCurveTo(Q[0], Q[1], B[0], B[1]); octx.stroke();
      }
      var n = z > 24 ? 5 : lane ? 15 : 17;
      for (var j = 0; j < n; j++) {
        var X = lane ? X0 - s * (hash(i, j + 10) * 2.6 - .5) : X0 + (hash(i, j + 10) - .5) * 3.4;
        var Y = lane ? -1.2 - hash(i, j + 30) * 2.3 : -1.1 - hash(i, j + 30) * 2.6;
        cluster(X, Y, .45 + hash(i, j + 50) * .4, z, a, i * 31 + j, 0, hash(i, j + 120) > .22);
      }
      if (z < 12) {
        octx.strokeStyle = mix(C.twig, z); octx.globalAlpha = a * .85; octx.lineWidth = Math.max(.4, .02 * S / z);
        for (var k = 0; k < 4; k++) {
          var x0 = X0 - s * hash(i, k + 80) * 3, y0 = -1.5 - hash(i, k + 84) * 2.3;
          var p0 = P(x0, y0, z), p1 = P(x0 - s * (.5 + hash(i, k + 88)), y0 - .3 - hash(i, k + 92) * .7, z);
          octx.beginPath(); octx.moveTo(p0[0], p0[1]); octx.lineTo(p1[0], p1[1]); octx.stroke();
        }
      }
      if (lane && hash(i, 50) > .4) lantern(s * 2.3, -.35 - hash(i, 51) * .3, z, a, t, i, th.l);
    }

    /* --- world helpers (home): camera at (cpx,cpz) looking along yaw --- */
    function V(wx, wz) {
      var dx = wx - cpx, dz = wz - cpz, c = Math.cos(yaw), s = Math.sin(yaw);
      return [dx * c - dz * s, dx * s + dz * c];
    }
    function ribbon(ax, az, bx, bz, w, col, al) {
      var va = V(ax, az), vb = V(bx, bz), N = .5, ta = 0, tb = 1;
      if (va[1] < N && vb[1] < N) return;
      var dz = vb[1] - va[1];
      if (va[1] < N) ta = (N - va[1]) / dz;
      if (vb[1] < N) tb = (N - va[1]) / dz;
      var x0 = lerp(ax, bx, ta), z0 = lerp(az, bz, ta), x1 = lerp(ax, bx, tb), z1 = lerp(az, bz, tb);
      var len = Math.hypot(bx - ax, bz - az) || 1, px = -(bz - az) / len * w / 2, pz = (bx - ax) / len * w / 2;
      var c = [V(x0 - px, z0 - pz), V(x0 + px, z0 + pz), V(x1 + px, z1 + pz), V(x1 - px, z1 - pz)];
      var pts = c.map(function (q) { return P(q[0], 1.2, Math.max(.3, q[1])); });
      poly(pts, col, Math.max(.3, Math.min(c[2][1], c[3][1])) * .5, al);
      return pts;
    }

    function ground(t) {
      var g = octx.createLinearGradient(0, cy, 0, VH);
      g.addColorStop(0, C.ground[0]); g.addColorStop(.35, C.ground[1]); g.addColorStop(1, C.ground[2]);
      octx.fillStyle = g; octx.fillRect(0, cy, cols, VH - cy);
    }

    var HITR = [], HITG = [];            // on-screen shapes of each road and gate (cell units), for pointer hits
    var FIELD = [];                      // free-standing blossom trees on the home field
    var BUSHES = [];                     // blossom bushes standing in the home field (world space, like the trees)
    function buildField() {
      FIELD = []; BUSHES = [];
      var edge = Math.max(Math.abs(ANG[0]), Math.abs(ANG[5]), solo ? .2 : 0);
      // free-standing trees well off to the sides of the roads
      for (var n = 0, tries = 0; n < 8 && tries < 600; tries++) {
        var d = 8 + hash(tries, 301) * 16, side = hash(tries, 304) < .5 ? -1 : 1;
        var a = side * (edge + .3 + hash(tries, 302) * .9);
        var wx = Math.sin(a) * d, wz = Math.cos(a) * d + 1;
        if (wz < 6) continue;
        FIELD.push({ x: wx, z: wz, i: 400 + n * 3, s: side });
        n++;
      }
      // big blossom trees framing both sides of the fork
      for (var q = 0; q < 8; q++) {
        var sd = q % 2 ? 1 : -1, row = q >> 1, ang = sd * (edge + .2 + hash(q, 321) * .25), dist = [5.5, 8.5, 12, 16.5][row];
        FIELD.push({ x: Math.sin(ang) * dist, z: F + Math.cos(ang) * dist * .8 - 1, i: 500 + q * 3, s: sd });
      }
      // a treeline behind the gates
      for (var k = 0; k < 14; k++) {
        var aa = (k / 13 - .5) * (edge * 2 + 1.4) + (hash(k, 311) - .5) * .12, dd = F + BL + 4 + hash(k, 312) * 6;
        FIELD.push({ x: Math.sin(aa) * dd, z: F + Math.cos(aa) * dd, i: 600 + k * 3, s: hash(k, 313) < .5 ? -1 : 1 });
      }
      // extra blossom trees lining the roads. Each one is kept a safe distance from every road centre line
      // (so the canopy never covers a path), and well short of the gates (so none stands in front of one).
      var CLEAR = 1.9, extra = 0, EXTRA_MAX = LITE ? 14 : 44;
      function roadDist(x, z) {                       // distance to the nearest road (trunk + all six branches)
        var best = Math.abs(x);           // trunk runs along x = 0 from z = -3 to the fork
        if (z > F) best = Math.hypot(x, z - F);
        for (var r = 0; r < 6; r++) {
          var dx = Math.sin(ANG[r]), dz = Math.cos(ANG[r]), rx = x, rz = z - F;
          var along = clamp(rx * dx + rz * dz, 0, BL);
          best = Math.min(best, Math.hypot(rx - dx * along, rz - dz * along));
        }
        return best;
      }
      function addTree(x, z, seed, side) {
        if (extra >= EXTRA_MAX || roadDist(x, z) < CLEAR) return;
        for (var f = 0; f < FIELD.length; f++) if (Math.hypot(FIELD[f].x - x, FIELD[f].z - z) < 2.2) return;   // not on top of another tree
        FIELD.push({ x: x, z: z, i: 700 + seed * 3, s: side });
        extra++;
      }
      // along the trunk road, either side, ahead of the camera
      for (var tz = 0; tz < 6; tz++) {
        var zt = 2.2 + tz * 1.2, sd2 = tz % 2 ? 1 : -1;
        addTree(sd2 * (3.4 + hash(tz, 331) * .8), zt, tz, sd2);
      }
      // along each branch: rows of trees on the outer side (and in any gap wide enough), in tiers going outward.
      // The clearance test drops every spot that would crowd a road, so the narrow gaps between neighbouring roads stay open.
      for (var tier = 0; tier < 3; tier++) {
        for (var r2 = 0; r2 < 6; r2++) {
          var bx = Math.sin(ANG[r2]), bz = Math.cos(ANG[r2]);
          for (var m = 0; m < 7; m++) {
            var dd2 = 2.2 + m * 1.6 + hash(r2 * 7 + m + tier * 50, 341) * .9;
            if (dd2 > BL - 2.5) continue;                // stay clear of the gate end of the road
            for (var sd3 = -1; sd3 <= 1; sd3 += 2) {
              if (hash(r2 * 11 + m * 2 + (sd3 > 0) + tier * 90, 351) < .25) continue;   // leave natural gaps
              var off = CLEAR + .2 + tier * 2.6 + hash(r2 * 13 + m + tier * 70, 361) * .7;
              addTree(bx * dd2 - bz * sd3 * off, F + bz * dd2 + bx * sd3 * off, 10 + tier * 40 + r2 * 7 + m, sd3);
            }
          }
        }
      }
      // blossom bushes: a pair framing the start of the trunk road (bottom corners at first, then they slide past as you walk),
      // more along the trunk, and low hedges beside each branch
      var bushMax = LITE ? 16 : 34;
      function addBush(x, z, seed, R) { if (BUSHES.length < bushMax && roadDist(x, z) > CLEAR * .62) BUSHES.push({ x: x, z: z, i: 900 + seed * 7, R: R }); }
      for (var bz2 = 0; bz2 < 2; bz2++) for (var bs = -1; bs <= 1; bs += 2) addBush(bs * (3.1 + hash(bz2 * 2 + (bs > 0), 701) * .5), 2.4 + bz2 * 1.5 + (bs > 0 ? .5 : 0), bz2 * 2 + (bs > 0), .7 + hash(bz2 + bs, 702) * .15);
    }

    function bush(i, X, z, a, t, R) {
      var gy = 1.2, c0 = P(X, gy - R * .28, z), rx = R * 1.25 * S / z, ry = R * .8 * S / z;
      var dk = C.day ? .84 : 1.0, lt = C.day ? 1.08 : 1.7;
      var gm = octx.createRadialGradient(c0[0], c0[1] - ry * .35, ry * .1, c0[0], c0[1], Math.max(rx, ry));
      var mc = C.day ? C.blooms[2] : C.canopy;
      gm.addColorStop(0, mix(mc.map(function (v) { return v * (C.day ? 1.0 : lt); }), z));
      gm.addColorStop(.8, mix(mc.map(function (v) { return v * (C.day ? .9 : 1.05); }), z));
      gm.addColorStop(1, mix(mc.map(function (v) { return v * (C.day ? .75 : .6); }), z));
      octx.globalAlpha = a; octx.fillStyle = gm;
      octx.beginPath(); octx.ellipse(c0[0], c0[1], rx, ry, 0, Math.PI, PI2); octx.ellipse(c0[0], c0[1], rx, ry * .18, 0, 0, Math.PI); octx.closePath(); octx.fill();
      var FSP = blossomSprites(), n = z > 22 ? 14 : z > 12 ? 30 : 56;
      octx.globalAlpha = a * (1 - .45 * clamp(z / 30, 0, 1));
      for (var k = 0; k < n; k++) {
        var ang = hash(i + k, 801) * Math.PI, rad = Math.sqrt(hash(i + k, 802)) * R;
        var fp = P(X + Math.cos(ang) * rad * 1.15 + Math.sin(t * .5 + i) * .02, gy - R * .22 - Math.sin(ang) * rad * .78, z);
        var bud = hash(i + k, 803) < .25, dd = clamp((bud ? .2 : .4) * (.8 + hash(i + k, 804) * .6) * S / z, 1.6, 9);
        octx.save(); octx.translate(fp[0], fp[1]); octx.rotate(hash(i + k, 805) * PI2);
        octx.drawImage(FSP[(i + k) % FSP.length], -dd / 2, -dd / 2, dd, dd); octx.restore();
      }
      octx.globalAlpha = 1;
    }

    function scene(t, now) {
      var home = isHome;
      var cam = trav;
      camY += (Math.sin(cam * 4.2) * (walking ? .022 : .004) + Math.sin(now / 1000 * .45) * .02 - camY) * .2;
      octx.setTransform(1, 0, 0, 1, 0, 0); octx.clearRect(0, 0, off.width, off.height);
      octx.setTransform(SS, 0, 0, SS * cw / ch, 0, 0); octx.globalAlpha = 1;

      // sky
      var hz = th.h, g = octx.createLinearGradient(0, 0, 0, cy);
      g.addColorStop(0, C.sky[0]); g.addColorStop(.62, C.sky[1]);
      g.addColorStop(1, C.day ? "rgb(" + (hz[0] * .2 + 205 | 0) + "," + (hz[1] * .2 + 180 | 0) + "," + (hz[2] * .2 + 180 | 0) + ")"
        : "rgb(" + (hz[0] * .55 + 34 | 0) + "," + (hz[1] * .5 + 12 | 0) + "," + (hz[2] * .55 + 30 | 0) + ")");
      octx.fillStyle = g; octx.fillRect(0, 0, cols, VH);
      octx.fillStyle = "#fff";
      for (var q = 0; !C.day && q < stars.length; q++) { var st = stars[q]; octx.globalAlpha = .35 + .5 * st[2] * (.6 + .4 * Math.sin(t * .7 + st[2] * 20)); octx.fillRect(st[0] * cols, st[1] * cy / VH * VH, .8, .6); }
      octx.globalAlpha = 1;

      // moon (stays at its bearing, so it slides across the sky as the camera turns)
      var mxp = cx - Math.tan(clamp(yaw, -1.2, 1.2)) * S * .9 - camX * .12, myp = cy - VH * (home ? .22 : .17), mr = Math.min(VH * .11, cols * .13);
      var halo = C.day ? "255,184,120," : "255,205,232,";
      g = octx.createRadialGradient(mxp, myp, mr * .7, mxp, myp, mr * 3.4);
      g.addColorStop(0, "rgba(" + halo + ".5)"); g.addColorStop(1, "rgba(" + halo + "0)");
      octx.fillStyle = g; octx.beginPath(); octx.arc(mxp, myp, mr * 3.4, 0, PI2); octx.fill();
      octx.fillStyle = C.day ? "#ffb866" : "#fff4fa"; octx.beginPath(); octx.arc(mxp, myp, mr, 0, PI2); octx.fill();
      octx.fillStyle = "rgba(190,160,205,.38)";
      if (!C.day) [[-.3, -.2, .22], [.25, .15, .3], [-.1, .4, .16], [.4, -.35, .13]].forEach(function (m) { octx.beginPath(); octx.arc(mxp + m[0] * mr, myp + m[1] * mr, m[2] * mr, 0, PI2); octx.fill(); });

      // horizon haze (tinted by the page colour)
      g = octx.createLinearGradient(0, cy - VH * .12, 0, cy + VH * .06);
      g.addColorStop(0, "rgba(" + hz[0] + "," + hz[1] + "," + hz[2] + ",0)"); g.addColorStop(.7, "rgba(" + (hz[0] * 1.05 | 0) + "," + (hz[1] * 1.1 | 0) + "," + (hz[2] * 1.05 | 0) + ",.55)"); g.addColorStop(1, C.day ? "rgba(195,166,207,.1)" : "rgba(60,25,80,.1)");
      octx.fillStyle = g; octx.fillRect(0, cy - VH * .12, cols, VH * .18);

      ground(t);

      // moon reflection on the ground
      octx.fillStyle = C.day ? "#fff6e4" : "#ffe6f2";
      var rh = Math.max(.5, VH * .006), reach = VH * .3;
      for (var y = cy + 1; y < cy + reach; y += rh * 1.9) {
        var f = (y - cy) / reach, w = mr * (.25 + f * .55) * (.55 + .45 * Math.sin(y * 1.7 + t * .8));
        octx.globalAlpha = .3 * (1 - f) * (.5 + .5 * Math.sin(y * 2.3 - t * .6));
        octx.fillRect(mxp - w / 2, y, w, rh);
      }
      octx.globalAlpha = 1;

      var items = [];
      if (home) {
        // roads: trunk from the viewer to the fork, then one branch per page
        var sel = walking && walking.i >= 0 ? (solo ? 0 : walking.i) : -1;
        for (var i = 0; i < 6; i++) hv[i] += (hvT[i] - hv[i]) * (1 - Math.pow(.82, dts));
        ribbon(0, -3, 0, F, 2.2, C.stone, 1);
        // plaza at the fork
        var pl = [];
        for (var k = 0; k < 20; k++) { var an = k / 20 * PI2, v = V(Math.cos(an) * 1.35, F + Math.sin(an) * 1.35); pl.push(P(v[0], 1.2, Math.max(.3, v[1]))); }
        poly(pl, C.stone, Math.max(.5, V(0, F)[1]) * .5, 1);
        for (var i2 = 0; i2 < (solo ? 1 : 6); i2++) {
          var T = themeFor(HOME_PATHS[i2]), dx = Math.sin(ANG[i2]), dz = Math.cos(ANG[i2]);
          var lit = Math.max(hv[i2], sel === i2 ? 1 : 0);
          var col = lerpA(C.stone, T.g, .12 + .5 * lit).map(function (c) { return Math.min(255, c + 34 * lit); });
          HITR[i2] = ribbon(dx * .9, F + dz * .9, dx * BL, F + dz * BL, .85 + .35 * lit, col, 1);
          var gp = V(dx * (BL + .4), F + dz * (BL + .4));
          items.push({ z: gp[1], f: "g", i: i2, vx: gp[0], T: T, lit: lit });
        }
        for (var j = 0; j < FIELD.length; j++) {
          var fl = FIELD[j], vf = V(fl.x, fl.z);
          items.push({ z: vf[1], f: "t", vx: vf[0], i: fl.i, s: fl.s, x0: 0 });
        }
        for (var jb = 0; jb < BUSHES.length; jb++) {
          var bb = BUSHES[jb], vb = V(bb.x, bb.z);
          items.push({ z: vb[1], f: "b", vx: vb[0], i: bb.i, R: bb.R });
        }
      } else {
        var pw = 1.4;
        g = octx.createLinearGradient(0, cy, 0, VH);
        g.addColorStop(0, C.lane[0]); g.addColorStop(1, C.lane[1]);
        poly([P(-pw, 1.2, 45), P(pw, 1.2, 45), P(pw, 1.2, .35), P(-pw, 1.2, .35)], g, 0, 1);
        octx.strokeStyle = C.seam; octx.lineWidth = .35;
        for (var k2 = 0; k2 < 34; k2++) {
          var z = mod(k2 * 1.05 - cam, 35.7) + .45, sx = (k2 % 2 ? -.45 : .5);
          var a0 = P(-pw, 1.2, z), a1 = P(pw, 1.2, z), b = P(sx, 1.2, z), c = P(sx, 1.2, z + 1.05);
          octx.globalAlpha = clamp((22 - z) / 10, 0, 1); octx.beginPath(); octx.moveTo(a0[0], a0[1]); octx.lineTo(a1[0], a0[1]); octx.moveTo(b[0], b[1]); octx.lineTo(c[0], c[1]); octx.stroke();
        }
        octx.globalAlpha = 1;
        var gzs = [0, 1, 2].map(function (kk) { return mod(kk * 14 - cam, 42) + .55; });
        for (var i4 = 0; i4 < 9; i4++) for (var s4 = -1; s4 <= 1; s4 += 2) {
          var bzv = mod(i4 * 5.6 + (s4 > 0 ? 2.5 : 0) - cam, 50) + .55;
          var bfade = 1; gzs.forEach(function (gz) { bfade = Math.min(bfade, smooth((Math.abs(bzv - gz) - 3.5) / 3)); });   // fade out near any gate so none is ever covered
          if (bfade < .02) continue;
          items.push({ z: bzv, fade: bfade, f: "b", vx: s4 * (2.1 + hash(i4 * 2 + (s4 > 0), 721) * .7), i: 950 + i4 * 2 + (s4 > 0), R: .8 + hash(i4 + s4, 722) * .25 });
        }
        for (var k3 = 0; k3 < 3; k3++) items.push({ z: mod(k3 * 14 - cam, 42) + .55, f: "g", vx: 0, T: th, lit: .35 });
        for (var i3 = 0; i3 < 16; i3++) for (var s3 = -1; s3 <= 1; s3 += 2) items.push({ z: mod(i3 * 3 - cam + (s3 > 0 ? 1.4 : 0), 48) + .45, f: "l", vx: 0, i: i3 * 2 + (s3 > 0), s: s3 });
      }

      // petals lying on the ground
      if (home) {
        for (var p = 0; p < gpet.length; p++) {
          var gp2 = gpet[p], v2 = V(gp2.x, gp2.z + 1);
          if (v2[1] < .6 || v2[1] > 24) continue;
          var pp = P(v2[0], 1.2, v2[1]);
          octx.globalAlpha = clamp((26 - v2[1]) / 8, 0, 1) * .95; octx.fillStyle = mix(C.pinks[(gp2.c * 5) | 0], v2[1] * .45);
          octx.fillRect(pp[0], pp[1], Math.max(1, .17 * S / v2[1]), Math.max(.6, .085 * S / v2[1]));
        }
      } else {
        for (var p2 = 0; p2 < gpet.length; p2++) {
          var q2 = gpet[p2], zz = mod(q2.z - cam, 28) + .6, xx = (q2.x < 0 ? -1 : 1) * (1.2 + Math.pow(hash(p2, 9), 2) * 5);
          var pq = P(xx, 1.2, zz);
          octx.globalAlpha = clamp((17 - zz) / 8, 0, 1) * .9; octx.fillStyle = mix(C.pinks[(q2.c * 5) | 0], zz * .7);
          octx.fillRect(pq[0], pq[1], Math.max(.8, .11 * S / zz), Math.max(.5, .055 * S / zz));
        }
      }
      octx.globalAlpha = 1;

      // far -> near
      items.sort(function (a, b) { return (solo && a.f === "g") - (solo && b.f === "g") || b.z - a.z; });   // phones: no tree may cover the one gate
      for (var n = 0; n < items.length; n++) {
        var it = items[n];
        if (it.z < .55) continue;
        var isG = it.f === "g";
        var al = clamp((34 - it.z) / 14, 0, 1) * clamp((it.z - (isG ? .7 : 2.2)) / (isG ? .8 : 1.6), 0, 1);
        if (al <= 0) continue;
        OX = it.vx; SCL = 1;
        if (isG) {
          if (home) SCL = solo ? 1.3 : lerp(.6, .95, smooth(it.lit));
          FK = home ? (C.day ? .05 : .1) : (C.day ? .5 : 1);
          if (walking && home && walking.i === it.i) al *= smooth((it.z - 1.1) / 2.6);
          if (al > 0) gate(it.z, al, t, it.T, home ? Math.max(it.lit, .9) : it.lit);

          if (home) { var g0 = P(-3.1, -2.45, it.z), g1 = P(3.1, 1.25, it.z); HITG[it.i] = [g0[0], g0[1], g1[0], g1[1]]; }
          FK = 1;
        } else if (it.f === "b") bush(it.i, 0, it.z, al * clamp((it.z - .9) / 1.4, 0, 1) * (it.fade == null ? 1 : it.fade), t, it.R);
        else if (it.f === "l") tree(it.i, it.s, it.z, al, t, { lane: true });
        else tree(it.i, it.s, it.z, al, t, { x0: 0 });
        OX = 0; SCL = 1;
      }

      // falling cherry blossoms: small detailed flowers and petals through the whole scene (pre-rendered sprites).
      // They fade in at the top, fade out near the ground, fade with distance and up close, and thin out toward the background.
      var FS = blossomSprites();
      for (var pass = 0; pass < 2; pass++) {
        var near = pass === 1;
        for (var r = 0; r < petals.length; r++) {
          var pt = petals[r];
          if (!near) { pt.y += pt.v * dts; pt.x += Math.sin(t * .8 + pt.ph) * .003 * dts; if (pt.y > 1.2) pt.y = -3.8; }
          if (r > 170) continue;
          var zz2 = mod(pt.z - cam, 26) + .5; if ((zz2 < 5) !== near) continue;
          var dens = 1 - .8 * smooth((zz2 - 4) / 16);                                   // far blossoms: fewer
          var al2 = clamp((dens - hash(r, 500)) / .2, 0, 1); if (al2 <= 0) continue;
          al2 *= smooth((pt.y + 3.8) / .7) * smooth((1.2 - pt.y) / .9)                  // fade in at the top, out at the ground
               * smooth((26.5 - zz2) / 7) * smooth((zz2 - .5) / 2.2);                   // fade with distance and when passing the camera
          if (al2 < .02) continue;
          var pl2 = P(pt.x, pt.y, zz2);
          var d = clamp(.3 * S / zz2, 3.4, 9);
          var spr = FS[r % FS.length];
          octx.globalAlpha = al2 * .95;
          octx.save(); octx.translate(pl2[0], pl2[1]); octx.rotate(pt.ph + t * (.3 + (r % 5) * .12) * (r % 2 ? 1 : -1));
          octx.scale(1, .6 + .4 * Math.abs(Math.cos(t * .9 + pt.ph * 3)));
          octx.drawImage(spr, -d / 2, -d / 2, d, d);
          octx.restore();
        }
      }
      octx.globalAlpha = 1;

      octx.globalAlpha = 1;
    }

    /* ---------- GPU pipeline: scene -> temporal blend -> glyph shader (same as the hero) ---------- */
    var NR = RAMP.length;
    if (gl) try {
      var VS = "attribute vec2 a;varying vec2 vUv;void main(){vUv=a*.5+.5;gl_Position=vec4(a,0.,1.);}";
      var PRE = "#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;\n#else\nprecision mediump float;\n#endif\n";
      var sh = function (type, src) { var o = gl.createShader(type); gl.shaderSource(o, src); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw 0; return o; };
      var prog = function (fs) { var q = gl.createProgram(); gl.attachShader(q, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(q, sh(gl.FRAGMENT_SHADER, PRE + fs)); gl.bindAttribLocation(q, 0, "a"); gl.linkProgram(q); if (!gl.getProgramParameter(q, gl.LINK_STATUS)) throw 0; return q; };
      var pBlend = prog("uniform sampler2D uScene,uPrev; uniform float uK; varying vec2 vUv; void main(){ gl_FragColor = mix(texture2D(uPrev,vUv), texture2D(uScene,vUv), uK); }");
      var pGlyph = prog("uniform sampler2D uSrc,uAtlas; uniform vec2 uCells,uCell,uRes; uniform float uN,uDay; uniform vec3 uPaper;\n" +
        "void main(){ vec2 p=vec2(gl_FragCoord.x,uRes.y-gl_FragCoord.y)/uCell, cell=floor(p); vec3 bg=uPaper/255.;\n" +
        " if(cell.x>=uCells.x||cell.y>=uCells.y){gl_FragColor=vec4(bg,1.);return;}\n" +
        " vec3 c=texture2D(uSrc,(cell+.5)/uCells).rgb*255.; float nz=fract(sin(dot(cell,vec2(12.9898,78.233)))*43758.5453);\n" +
        " float lum=.3*c.r+.59*c.g+.11*c.b; float l=mix(lum,max(0.,236.-lum),uDay)*(.9+.2*nz); if(l<12.){gl_FragColor=vec4(mix(bg,c/255.,.76*uDay),1.);return;}\n" +
        " float idx=min(uN-1.,2.+floor(pow(l/256.,.7)*(uN-2.))); vec3 col=mix(min(c*1.7+vec3(10.,6.,10.),255.),c*.74,uDay)/255.; bg=mix(bg,c/255.,.76*uDay);\n" +
        " vec2 f=clamp(fract(p),vec2(.03,.02),vec2(.97,.98)); float a=texture2D(uAtlas,vec2((idx+f.x)/uN,f.y)).a; a=smoothstep(.15,.7,a); gl_FragColor=vec4(mix(bg,col,a),1.); }");
      var buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      var mk = function (f) { var t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, f); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f); return t; };
      var tAtlas = mk(gl.LINEAR), tScene = mk(gl.LINEAR), acc = [mk(gl.NEAREST), mk(gl.NEAREST)], fbo = [gl.createFramebuffer(), gl.createFramebuffer()];
      var uB = { scene: gl.getUniformLocation(pBlend, "uScene"), prev: gl.getUniformLocation(pBlend, "uPrev"), k: gl.getUniformLocation(pBlend, "uK") };
      var uG = { src: gl.getUniformLocation(pGlyph, "uSrc"), atlas: gl.getUniformLocation(pGlyph, "uAtlas"), n: gl.getUniformLocation(pGlyph, "uN"),
        cells: gl.getUniformLocation(pGlyph, "uCells"), cell: gl.getUniformLocation(pGlyph, "uCell"), res: gl.getUniformLocation(pGlyph, "uRes"),
        day: gl.getUniformLocation(pGlyph, "uDay"), paper: gl.getUniformLocation(pGlyph, "uPaper") };
      gl.useProgram(pBlend); gl.uniform1i(uB.scene, 2); gl.uniform1i(uB.prev, 3);
      gl.useProgram(pGlyph); gl.uniform1i(uG.src, 0); gl.uniform1i(uG.atlas, 1); gl.uniform1f(uG.n, NR);
      var cur = 0, fresh = true;
      var buildAtlas = function () {
        var gw = Math.max(4, Math.round(cw * dpr)), gh = Math.max(7, Math.round(ch * dpr));
        var at = doc.createElement("canvas"); at.width = gw * NR; at.height = gh;
        var ac = at.getContext("2d"); ac.fillStyle = "#fff"; ac.textBaseline = "top";
        ac.font = "bold " + (gw / .6) + "px ui-monospace,SFMono-Regular,Menlo,Consolas,monospace";
        for (var i = 0; i < NR; i++) ac.fillText(RAMP[i], i * gw, 0);
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tAtlas);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, at);
      };
      var size = function () {
        for (var i = 0; i < 2; i++) {
          gl.bindTexture(gl.TEXTURE_2D, acc[i]);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, cols, rows, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
          gl.bindFramebuffer(gl.FRAMEBUFFER, fbo[i]);
          gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, acc[i], 0);
        }
        gl.bindFramebuffer(gl.FRAMEBUFFER, null); fresh = true;
      };
      var frame = function (k) {
        var prv = 1 - cur;
        gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, tScene);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, off);
        gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, acc[prv]);
        gl.bindFramebuffer(gl.FRAMEBUFFER, fbo[cur]); gl.viewport(0, 0, cols, rows);
        gl.useProgram(pBlend); gl.uniform1f(uB.k, fresh ? 1 : k); fresh = false;
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        var w = Math.round(W * dpr), h = Math.round(H * dpr);
        if (glcv.width !== w || glcv.height !== h) { glcv.width = w; glcv.height = h; }
        gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, w, h);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, acc[cur]);
        gl.useProgram(pGlyph); gl.uniform2f(uG.cells, cols, rows); gl.uniform2f(uG.cell, cw * dpr, ch * dpr); gl.uniform2f(uG.res, w, h);
        gl.uniform1f(uG.day, C.day ? 1 : 0); gl.uniform3f(uG.paper, C.paper[0], C.paper[1], C.paper[2]);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        cur = prv;
      };
      GL = { atlas: buildAtlas, size: size, frame: frame, clear: function () { fresh = true; } };
      wrap.insertBefore(glcv, cv); cv.style.display = "none";
    } catch (e) { GL = null; }

    var prev = null, buckets = Array.from({ length: 512 }, function () { return []; });
    var STEP = isHome ? 1 : 1;

    /* ---------- camera per frame ---------- */
    var t0 = performance.now(), tA = 0;     // tA: seconds since this page's scene started
    var boost = arrive ? 2.2 : 0;           // arriving through a gate: start fast, settle into a stroll
    if (!isHome) trav = arrive ? -1.7 : 0;

    function goHome(u) {                    // walk down the chosen branch
      var i = walking.i, dx = Math.sin(ANG[i]), dz = Math.cos(ANG[i]);
      var total = F + BL - 1.3, s = total * (.5 - .5 * Math.cos(Math.PI * clamp(u, 0, 1)));
      if (s < F) { cpx = 0; cpz = s; } else { cpx = dx * (s - F); cpz = F + dz * (s - F); }
      yaw = ANG[i] * smooth((s - (F - 3.6)) / 4.6);
      trav = s;
    }

    function draw(now) {
      var dt = lastNow ? clamp((now - lastNow) / 1000, .004, .1) : .033; lastNow = now;
      dts = dt * 30;
      tA = (now - t0) / 1000;
      if (isHome) {
        if (walking && walking.i >= 0) goHome(clamp((now - walking.t0) / walking.dur, 0, 1));
        else { cpx = cpz = 0; yaw += (0 - yaw) * .2; trav = 0; }
      } else {
        var v = (.45 + boost * Math.exp(-tA * 1.9)) * .96;   // 4% slower than before
        if (walking) v += 6 * smooth((now - walking.t0) / walking.dur);
        trav += v * dt;
      }
      camX += (Math.sin(tA * .22) * .15 - camX) * (1 - Math.pow(.97, dts));
      scene(tA, now);
      var k = 1 - Math.pow(.55, dts);
      // The blend above softens the ASCII shimmer while the scene is calm, but it smears everything once the camera
      // moves fast. So while walking down a path (and in the first moments after arriving through a gate) the blend
      // is almost switched off, which keeps every frame crisp.
      var sharp = 0;
      if (walking) sharp = smooth((now - walking.t0) / 220);
      if (boost) sharp = Math.max(sharp, Math.min(1, Math.exp(-tA * 1.3)));
      if (sharp > 0) k = lerp(k, 1 - Math.pow(.02, dts), sharp);
      if (GL) { GL.frame(k); return; }
      var d = octx.getImageData(0, 0, cols, rows).data;
      if (!prev || prev.length !== d.length) prev = Float32Array.from(d);
      for (var q = 0; q < d.length; q++) prev[q] += (d[q] - prev[q]) * k;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = "rgb(" + C.paper + ")"; ctx.fillRect(0, 0, W, H);
      if (C.day) { ctx.globalAlpha = .76; ctx.drawImage(off, 0, 0, cols * cw, rows * ch); ctx.globalAlpha = 1; }
      buckets.forEach(function (b) { b.length = 0; });
      for (var y = 0; y < rows; y++) for (var x = 0; x < cols; x++) {
        var n = y * cols + x, i = n * 4, r = prev[i], g = prev[i + 1], b = prev[i + 2];
        var lum = .3 * r + .59 * g + .11 * b, l = (C.day ? Math.max(0, 236 - lum) : lum) * (.9 + .2 * noise[n]);
        if (l < 12) continue;
        var c = Math.min(RAMP.length - 1, 2 + ((Math.pow(l / 256, .7) * (RAMP.length - 2)) | 0));
        if (C.day) { r *= .74; g *= .74; b *= .74; }
        else { r = Math.min(255, r * 1.4 + 8); g = Math.min(255, g * 1.4 + 4); b = Math.min(255, b * 1.4 + 8); }
        buckets[(r >> 5) << 6 | (g >> 5) << 3 | (b >> 5)].push(c << 20 | y << 10 | x);
      }
      ctx.font = "bold " + (cw / .6) + "px ui-monospace,SFMono-Regular,Menlo,Consolas,monospace";
      ctx.textBaseline = "top";
      for (var kb = 0; kb < 512; kb++) {
        var arr = buckets[kb]; if (!arr.length) continue;
        ctx.fillStyle = pal[kb];
        for (var m = 0; m < arr.length; m++) ctx.fillText(RAMP[arr[m] >> 20], (arr[m] & 1023) * cw, ((arr[m] >> 10) & 1023) * ch);
      }
    }

    var frameMs = GL ? 1000 / 60 : 1000 / 30, last = 0, costSum = 0, gapSum = 0, costN = 0, warm = 30, raf = 0, shown = false;
    function loop(now) {
      raf = 0;
      if (!running) return;
      if (now - last >= frameMs - 3) {
        var gap = now - last; last = now;
        var c0 = performance.now();
        draw(now);
        var cost = performance.now() - c0;
        if (!shown) { shown = true; requestAnimationFrame(function () { root.removeAttribute("data-arrive"); }); }
        if (gap > 120) { warm = 8; costSum = gapSum = costN = 0; }
        else if (warm > 0) warm--;
        else {
          costSum += cost; gapSum += gap;
          if (++costN >= 30) {
            var avg = costSum / costN, avgGap = gapSum / costN; costSum = gapSum = costN = 0;
            var late = avgGap > frameMs * 1.4;
            if ((avg > 12 || late) && frameMs < 30) frameMs = 1000 / 30;
            else if ((avg > 30 || late) && quality < 1.7 && !walking) { quality = Math.min(1.7, quality * 1.1); resize(); warm = 12; }
          }
        }
      }
      raf = requestAnimationFrame(loop);
    }

    var rt = 0;
    addEventListener("resize", function () { clearTimeout(rt); rt = setTimeout(function () { if (!running && !engine.started) return; resize(); if (REDUCE || !running) draw(performance.now()); }, 120); });
    doc.addEventListener("visibilitychange", function () { if (doc.hidden) { running = false; } else if (engine.started && active() && !REDUCE) { engine.start(); } });

    engine = {
      started: false,
      start: function () {
        if (!active()) return;
        this.started = true;
        if (!cols) { resize(); buildField(); }
        if (REDUCE) { trav = isHome ? 0 : 4; draw(performance.now()); root.removeAttribute("data-arrive"); return; }
        if (running) return;
        running = true; lastNow = 0; if (!raf) raf = requestAnimationFrame(loop);
      },
      retheme: function () {
        var next = isDark() ? NIGHT : DAY;
        if (next === C) return;
        C = next; buildSprites(); prev = null;
        if (GL) GL.clear();
        if (this.started && (REDUCE || !running)) draw(performance.now());
      },
      stop: function () { running = false; if (raf) { cancelAnimationFrame(raf); raf = 0; } },
      hover: function (idx, on) { if (idx >= 0) hvT[idx] = on ? 1 : 0; },
      pathAt: function (px, py) {        // which path is under this screen point? -1 for none
        var u = px / cw, v = py / cw, best = -1, bd = 1e9;
        for (var i = 0; i < 6; i++) {
          var g = HITG[i];
          if (g && u > g[0] - 1.2 && u < g[2] + 1.2 && v > g[1] - 1.2 && v < g[3] + 1.2) { var gd = Math.abs(u - (g[0] + g[2]) / 2); if (gd < bd) { bd = gd; best = i; } }
        }
        if (best >= 0) return best;
        for (var j = 0; j < 6; j++) {
          var q = HITR[j]; if (!q) continue;
          var inside = false;
          for (var a = 0, b = 3; a < 4; b = a++) {
            if ((q[a][1] > v) !== (q[b][1] > v) && u < (q[b][0] - q[a][0]) * (v - q[a][1]) / (q[b][1] - q[a][1]) + q[a][0]) inside = !inside;
          }
          if (!inside) continue;
          var mx = (q[0][0] + q[1][0] + q[2][0] + q[3][0]) / 4, d = Math.abs(u - mx);   // overlapping roads near the fork: take the nearest centre
          var cxm = (q[2][0] + q[3][0]) / 2 + ((q[0][0] + q[1][0]) / 2 - (q[2][0] + q[3][0]) / 2) * clamp((v - (q[2][1] + q[3][1]) / 2) / (((q[0][1] + q[1][1]) / 2 - (q[2][1] + q[3][1]) / 2) || 1), 0, 1);
          d = Math.abs(u - cxm);
          if (d < bd) { bd = d; best = j; }
        }
        return best;
      },
      resetHover: function () { for (var i = 0; i < 6; i++) hvT[i] = 0; }
    };
    return engine;
  }

  /* ---------------- walking between pages ---------------- */
  function go(href) {
    try { sessionStorage.setItem("sakura-walk", String(Date.now())); } catch (e) {}
    location.href = href;
  }
  function startWalk(key, href) {
    var idx = isHome ? HOME_PATHS.indexOf(key) : -1;
    var dur = isHome && idx >= 0 ? 3000 : isHome ? 1100 : 1000;
    walking = { i: idx, key: key, href: href, t0: performance.now(), dur: dur };
    var fadeAt = isHome && idx >= 0 ? dur * .66 : dur * .4;   // as in the original: keep the blank moment between pages short
    setTimeout(function () { root.setAttribute("data-leave", ""); }, fadeAt);
    setTimeout(function () { go(href); }, dur + 40);
    // safety net: if the next page never opens (blocked, offline, slow), never leave the visitor on a blank screen
    setTimeout(function () { root.removeAttribute("data-leave"); root.removeAttribute("data-arrive"); walking = null; if (engine) engine.resetHover(); }, dur + 4500);
    if (engine) engine.resetHover();
    if (idx >= 0 && engine) engine.hover(idx, true);
  }

  doc.addEventListener("click", function (e) {
    if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var a = e.target.closest && e.target.closest("a[href]");
    if (!a || (a.target && a.target !== "_self") || a.hasAttribute("download")) return;
    if (!engine || !engine.started || !active() || REDUCE) return;
    var u;
    try { u = new URL(a.href, location.href); } catch (x) { return; }
    if (u.origin !== location.origin || !/^https?:$/.test(u.protocol)) return;
    var key = keyOf(u.pathname);
    if (!key) return;
    if (u.pathname === location.pathname) return;            // same page (hash jumps etc.)
    e.preventDefault();
    if (walking) return;
    startWalk(key, u.href);
  });

  function hoverFrom(e, on) {
    if (!isHome || !engine || walking) return;
    var a = e.target.closest && e.target.closest("a[href]");
    if (!a) return;
    var i = keyOfLink(a);
    if (i >= 0) engine.hover(i, on);
    if (on) showTip(-1);
  }
  doc.addEventListener("mouseover", function (e) { hoverFrom(e, true); });
  doc.addEventListener("mouseout", function (e) { hoverFrom(e, false); });
  doc.addEventListener("focusin", function (e) { hoverFrom(e, true); });
  doc.addEventListener("focusout", function (e) { hoverFrom(e, false); });

  /* ---- hover / click directly on the paths (home) ---- */
  var PAGES = {}, tip = null, fieldIdx = -1;
  function collectPages() {
    HOME_PATHS.forEach(function (k) { PAGES[k] = { href: k + ".html", title: THEMES[k].label, sub: "" }; });
    PAGES.donate.title = "Support Me";
    PAGES.about.title = "About Me";
    PAGES.disclaimer.sub = "Terms and notices";
    var as = doc.querySelectorAll("a[href]");
    for (var i = 0; i < as.length; i++) {
      var a = as[i], k = keyOfLink(a, true);
      if (!k || !PAGES[k]) continue;
      var t = a.querySelector(".t"), sb = a.querySelector(".sub");
      if (a.closest(".links")) { PAGES[k].href = a.getAttribute("href"); if (t) PAGES[k].title = t.textContent; if (sb) PAGES[k].sub = sb.textContent; }
    }
  }
  function keyOfLink(a, asKey) {
    try { var u = new URL(a.href, location.href); if (u.origin !== location.origin) return asKey ? null : -1; var k = keyOf(u.pathname); return asKey ? k : HOME_PATHS.indexOf(k); } catch (e) { return asKey ? null : -1; }
  }
  var BLOCK = "a,button,input,select,textarea,summary,nav,header,footer,.links,.socials,.pill,.pills,.chip";
  function fieldHit(e) {
    if (!isHome || !engine || !engine.started || walking || !active() || e.target.closest && e.target.closest(BLOCK)) return -1;
    return engine.pathAt(e.clientX, e.clientY);
  }
  function showTip(i, e) {
    if (!tip) { tip = doc.createElement("div"); tip.className = "sp-tip"; tip.setAttribute("aria-hidden", "true"); doc.body.appendChild(tip); }
    if (i < 0) { tip.classList.remove("on"); return; }
    var k = HOME_PATHS[i], pg = PAGES[k], c = THEMES[k].g;
    tip.innerHTML = "";
    var h = doc.createElement("strong"); h.textContent = pg.title; tip.appendChild(h);
    if (pg.sub) { var s = doc.createElement("span"); s.textContent = pg.sub; tip.appendChild(s); }
    tip.style.setProperty("--tc", "rgb(" + c[0] + "," + c[1] + "," + c[2] + ")");
    tip.classList.add("on");
    var w = tip.offsetWidth, hh = tip.offsetHeight;
    tip.style.left = clamp(e.clientX + 16, 8, innerWidth - w - 8) + "px";
    tip.style.top = clamp(e.clientY - hh - 14, 66, innerHeight - hh - 8) + "px";
  }
  doc.addEventListener("mousemove", function (e) {
    if (e.pointerType === "touch") return;
    var i = fieldHit(e);
    if (i !== fieldIdx) { if (fieldIdx >= 0) engine.hover(fieldIdx, false); if (i >= 0) engine.hover(i, true); fieldIdx = i; doc.documentElement.classList.toggle("sp-pointer", i >= 0); }
    showTip(i, e);
  });
  doc.documentElement.addEventListener("mouseleave", function () { if (fieldIdx >= 0 && engine) engine.hover(fieldIdx, false); fieldIdx = -1; showTip(-1); doc.documentElement.classList.remove("sp-pointer"); });
  doc.addEventListener("click", function (e) {
    if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var i = fieldHit(e);
    if (i < 0) return;
    e.preventDefault(); showTip(-1);
    startWalk(HOME_PATHS[i], new URL(PAGES[HOME_PATHS[i]].href, location.href).href);
  });

  addEventListener("pageshow", function (e) {
    if (e.persisted) { walking = null; root.removeAttribute("data-leave"); root.removeAttribute("data-arrive"); if (engine) engine.resetHover(); }
  });

  /* ---------------- background toggle ---------------- */
  var btn = null;
  function paintBtn() {
    if (!btn) return;
    var on = active();
    btn.firstChild.textContent = on ? "🏮" : "🌸";
    var label = on ? "Background: sakura path. Switch to the classic petals" : "Background: classic petals. Switch to the sakura path";
    btn.setAttribute("aria-label", label); btn.setAttribute("title", label);
    btn.setAttribute("aria-pressed", on ? "true" : "false");
  }
  function sync() {
    root.setAttribute("data-bg", bgPref());
    if (active()) { boot().retheme(); engine.start(); } else if (engine) { engine.stop(); }
    doc.body.classList.toggle("sp-home-on", isHome && active());
    paintBtn();
  }
  function setBg(v) {
    try { localStorage.setItem("sakura-bg", v); } catch (e) {}
    sync();
  }
  function addButton() {
    var themeBtn = doc.getElementById("themeBtn");
    if (!themeBtn || doc.getElementById("bgBtn")) return;
    btn = doc.createElement("button");
    btn.id = "bgBtn"; btn.type = "button"; btn.className = themeBtn.className + " site-nav-bg";
    var ic = doc.createElement("span"); ic.setAttribute("aria-hidden", "true"); btn.appendChild(ic);
    themeBtn.parentNode.insertBefore(btn, themeBtn);
    btn.addEventListener("click", function () { setBg(bgPref() === "path" ? "classic" : "path"); });
  }

  /* ---------------- start ---------------- */
  try { var f = sessionStorage.getItem("sakura-walk"); if (f && Date.now() - +f < 12000 && !REDUCE) arrive = true; sessionStorage.removeItem("sakura-walk"); } catch (e) {}
  doc.addEventListener("sakura:themechange", sync);
  function init() { addButton(); if (isHome) collectPages(); sync(); }
  if (doc.body) init(); else doc.addEventListener("DOMContentLoaded", init);
})();
