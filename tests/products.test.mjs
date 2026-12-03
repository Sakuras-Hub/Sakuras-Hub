// The Products page reads products.json. Checks rendering, saved copy, errors and safety.
// Needs:  npm install --no-save jsdom@24
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const { JSDOM, VirtualConsole } = require('jsdom');
const root = fileURLToPath(new URL('..', import.meta.url));
const html = fs.readFileSync(root + 'products.html', 'utf8');
const real = fs.readFileSync(root + 'data/products.json', 'utf8');
let failed = 0; const ok = (c, m) => { console.log(c ? '  ✓' : '  ✗ FAIL:', m); if (!c) failed++; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function open({ fetchImpl, cache, settle = 500 }) {
  const errors = []; const vc = new VirtualConsole(); vc.on('jsdomError', (e) => errors.push(String((e.detail && e.detail.message) || e.message)));
  const dom = new JSDOM(html, { url: 'https://example.test/products', runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: vc,
    beforeParse(w) {
      w.HTMLCanvasElement.prototype.getContext = function () { return new Proxy({ createImageData: (a, b) => ({ data: new Uint8ClampedArray(Math.max(1, a * b * 4)) }) }, { get: (t, k) => (k in t ? t[k] : () => {}) }); };
      w.requestAnimationFrame = () => 0; w.scrollTo = () => {};
      w.matchMedia = w.matchMedia || (() => ({ matches: false, addEventListener() {}, addListener() {} }));
      if (cache) w.localStorage.setItem('sakura-products-v1', typeof cache === 'string' ? cache : JSON.stringify(cache));
      w.fetch = (u, o) => fetchImpl(String(u), o);
    } });
  await wait(settle);
  return { w: dom.window, d: dom.window.document, errors, close: () => dom.window.close() };
}
const serve = (body, status = 200) => (u) => (/products\.json$/.test(u) ? Promise.resolve({ ok: status === 200, status, json: () => Promise.resolve(typeof body === 'string' ? JSON.parse(body) : body) }) : Promise.resolve({ ok: false, status: 503, json: () => Promise.resolve({}) }));
const apps = (d, plat) => [...d.getElementById('plat-panel-' + plat).querySelectorAll('article.app')];

console.log('1. the real products.json');
{ const p = await open({ fetchImpl: serve(real) }); const d = p.d;
  const win = apps(d, 'windows'); const names = win.map((c) => c.querySelector('h3').textContent);
  ok(win.length === 2 && names.includes('Sakura Launcher') && names.includes('Sakura Onion'), 'Windows tab lists ' + names.join(', '));
  const want = { 'Sakura Launcher': 'https://github.com/Sakuras-Hub/Products/releases/download/v1/SakruasLauncher.exe', 'Sakura Onion': 'https://github.com/Sakuras-Hub/Products/releases/download/v1.0/SakuraOnion.exe' };
  for (const c of win) { const n = c.querySelector('h3').textContent; const b = c.querySelector('a.btn');
    ok(b.href === want[n] && b.getAttribute('download') !== null && !b.target, n + ': Download is the direct .exe link, opens no blank tab');
    ok(c.querySelectorAll('details.app-more h4').length >= 6 && c.querySelector('details.app-more').open === false, n + ': collapsed "All features" with sections');
    const rel = [...c.querySelectorAll('.app-note a')]; ok(rel.length === 1 && /releases\/tag\//.test(rel[0].href) && rel[0].target === '_blank' && /noopener/.test(rel[0].rel), n + ': Release page link opens safely'); }
  const lin = apps(d, 'linux'); ok(lin.length === 1 && lin[0].querySelector('a.btn').href.endsWith('Sakura-Onion-2.3.run'), 'Linux tab lists Sakura Onion with the .run link');
  ok(d.getElementById('plat-tab-windows').querySelector('.n').textContent === '2' && d.getElementById('plat-tab-linux').querySelector('.n').textContent === '1', 'tab counts 2 and 1');
  ok(!!d.getElementById('plat-panel-android').querySelector('.void'), 'empty platforms show the "coming" message');
  ok(!!d.querySelector('#roadGrid .road-void'), 'empty roadmap shows "Nothing announced yet"');
  ok(JSON.parse(p.w.localStorage.getItem('sakura-products-v1')).apps.windows.length === 2, 'a copy is saved for the next visit');
  ok(p.errors.length === 0, 'no script errors'); p.close(); }

console.log('2. repeat visit: the saved copy shows instantly, even if the file never answers');
{ const p = await open({ fetchImpl: () => new Promise(() => {}), cache: real, settle: 400 });
  ok(apps(p.d, 'windows').length === 2, 'apps rendered from the saved copy'); p.close(); }

console.log('3. fresh file replaces an old saved copy');
{ const old = { apps: { windows: [{ name: 'Old App' }] }, upcoming: [] };
  const p = await open({ fetchImpl: serve(real), cache: old }); ok(apps(p.d, 'windows').length === 2 && !p.d.body.textContent.includes('Old App'), 'new list shown, old one gone');
  ok(!JSON.parse(p.w.localStorage.getItem('sakura-products-v1')).apps.windows.some((a) => a.name === 'Old App'), 'saved copy updated'); p.close(); }

console.log('4. file unreachable');
{ const p = await open({ fetchImpl: serve({}, 503) }); const msg = p.d.getElementById('platPanels');
  ok(/Could not load/.test(msg.textContent) && !!msg.querySelector('button'), 'no saved copy: friendly message with "Try again"');
  let up = false; p.w.fetch = serve(real); msg.querySelector('button').click(); await wait(400);
  ok(apps(p.d, 'windows').length === 2, '"Try again" loads the apps'); p.close();
  const q = await open({ fetchImpl: serve({}, 503), cache: real }); ok(apps(q.d, 'windows').length === 2 && !/Could not load/.test(q.d.getElementById('platPanels').textContent), 'with a saved copy: still shows the apps, no error'); q.close();
  const r = await open({ fetchImpl: (u) => Promise.resolve({ ok: true, json: () => Promise.resolve({ nonsense: true }) }) }); ok(/Could not load/.test(r.d.getElementById('platPanels').textContent), 'a file with the wrong shape is rejected, not half-rendered'); r.close(); }

console.log('5. safety: bad data cannot break or hijack the page');
{ const evil = { apps: { windows: [
    { name: '<img src=x onerror=window.__pwned=1>Evil', desc: '<script>window.__pwned=1</script>', href: 'javascript:window.__pwned=1', more: 'javascript:alert(1)', tags: ['<b>x</b>', 5, null], status: 'weird', features: [{ h: '<i>H</i>', items: ['<u>item</u>', 7] }, 'junk', { h: '', items: ['x'] }] },
    null, 'text', { name: '' }, { name: 'x'.repeat(500), desc: 'y'.repeat(5000) } ],
  hologram: [{ name: 'Ghost platform' }] }, upcoming: 'not a list' };
  const p = await open({ fetchImpl: serve(evil) }); const cards = apps(p.d, 'windows');
  ok(cards.length === 2, 'junk entries skipped, 2 valid cards remain');
  ok(!p.w.__pwned && !p.d.querySelector('#plat-panel-windows img, #plat-panel-windows script'), 'HTML in the data is shown as text, never run');
  const b = cards[0].querySelector('a.btn'); ok(b.getAttribute('aria-disabled') === 'true' && !b.getAttribute('href') && b.textContent === 'Coming soon', 'javascript: link refused (button becomes "Coming soon")');
  ok(cards[0].querySelectorAll('.app-note a').length === 0, 'javascript: release link refused');
  ok(!p.d.body.textContent.includes('Ghost platform'), 'unknown platforms ignored');
  ok(cards[1].querySelector('h3').textContent.length === 80 && cards[1].querySelector('p').textContent.length === 700, 'very long text is cut to a sane length');
  ok(!!p.d.querySelector('#roadGrid .road-void'), 'bad roadmap value ignored'); ok(p.errors.length === 0, 'no script errors'); p.close(); }

console.log('6. roadmap');
{ const data = { apps: {}, upcoming: [{ name: 'Sakura’s Stream', icon: '📺', desc: 'A streaming app.', platforms: ['Android', 'Windows'], eta: 'Winter 2026', status: 'soon' }, { name: 'No date', status: 'beta' }] };
  const p = await open({ fetchImpl: serve(data) }); const cards = [...p.d.querySelectorAll('#roadGrid article.road-card')];
  ok(cards.length === 2, '2 roadmap cards'); ok(cards[0].textContent.includes('Winter 2026') && cards[0].textContent.includes('Android') && cards[0].querySelector('.status.soon'), 'name, platforms, date and status shown');
  ok(cards[1].textContent.includes('Date to be announced') && cards[1].querySelector('.status.beta'), 'missing date -> "Date to be announced"');
  ok(p.d.getElementById('plat-tab-windows').querySelector('.n').textContent === '0', 'no apps -> counts are 0'); p.close(); }

console.log(failed ? `\n${failed} FAILED` : '\nall passed'); process.exit(failed ? 1 : 0);
