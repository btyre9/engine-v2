#!/usr/bin/env node
/**
 * check-overflow.js — render every compiled slide in headless Chrome and
 * report what does not fit.
 *
 * Lint predicts fit from the storyboard (item counts, text length); this
 * measures it. For each course/slides/<id>.html it loads the slide in a
 * 1920×920 iframe (scale 1) and records:
 *
 *   OVERFLOW  an element whose content is taller than its clipped box
 *             (scrollHeight > clientHeight with overflow hidden/auto/scroll),
 *             or any box that extends past the 1920×920 canvas. Measured in
 *             the initial state and again after opening every item in the
 *             slot (accordion rows, tabs, steps, cards, hotspots, widget
 *             options) — the report says which state a finding came from.
 *   TYPE      visible text rendered below the 16 px label floor
 *             (design rule: text size is fixed, content flexes).
 *   SLOT      the measured slot box (width × height) — the numbers
 *             lib/layout-capabilities.js records per layout.
 *
 * Usage:
 *   node scripts/check-overflow.js                 # human report
 *   node scripts/check-overflow.js --json          # machine output (audit-module --render)
 *   node scripts/check-overflow.js --slide 1S04    # one slide
 *   node scripts/check-overflow.js --measure       # slot size per layout only
 *   node scripts/check-overflow.js --shots         # also save review/shots/<id>.png
 *   CHROME_PATH=... overrides Chrome discovery.
 *
 * Needs Chrome. Serves course/ on a random localhost port for the duration
 * (file:// blocks iframe DOM access).
 */
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const { execFile } = require('child_process');

const ROOT = process.cwd();
const COURSE = path.join(ROOT, 'course');
const SLIDES_DIR = path.join(COURSE, 'slides');
const TYPE_FLOOR_PX = 16;

const args = process.argv.slice(2);
const flag = (n) => args.includes(n);
const opt = (n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : null; };
const asJson = flag('--json');
const onlySlide = opt('--slide');
const measureOnly = flag('--measure');
const shots = flag('--shots');

function findChrome() {
  if (process.env.CHROME_PATH && fs.existsSync(process.env.CHROME_PATH)) return process.env.CHROME_PATH;
  const candidates = process.platform === 'win32'
    ? ['C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
       'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
       path.join(process.env.LOCALAPPDATA || '', 'Google\\Chrome\\Application\\chrome.exe')]
    : process.platform === 'darwin'
      ? ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome']
      : ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'];
  return candidates.find(p => p && fs.existsSync(p)) || null;
}

// The probe page: same-origin iframe of the slide, then inspect its DOM and
// write the result into document.title (the one thing --dump-dom gives us).
const PROBE_HTML = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>probe</title></head>
<body style="margin:0;background:#000">
<script>
(function(){
  var id = new URLSearchParams(location.search).get('slide');
  var f = document.createElement('iframe');
  f.style.cssText = 'width:1920px;height:920px;border:0;display:block';
  f.src = '/slides/' + id + '.html';
  document.body.appendChild(f);
  function cls(e){ var c = e.className; if (c && c.baseVal !== undefined) c = c.baseVal; return String(c || '').slice(0, 70); }
  function rect(e){ var b = e.getBoundingClientRect(); return { x: Math.round(b.left), y: Math.round(b.top), w: Math.round(b.width), h: Math.round(b.height) }; }
  function txt(e, n){ return ((e.getAttribute && e.getAttribute('aria-label')) || e.textContent || '').trim().replace(/\s+/g, ' ').slice(0, n); }
  f.addEventListener('load', function () {
    var d = f.contentDocument, w = f.contentWindow;
    var out = { slide: id, layout: null, slot: null, issues: [], small: [], states: 0 };
    var seen = {};
    var slide = null, slot = null;
    // Invisible by design: display:none / visibility:hidden / opacity:0 on the
    // element OR any ancestor up to .slide (a collapsed accordion body or card
    // bullet list has opacity 0 on the <ul>, while its <li> children report 1).
    function hidden(e) {
      for (var n = e; n && n !== slide && n.nodeType === 1; n = n.parentNode) {
        var cs = w.getComputedStyle(n);
        if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) return true;
      }
      return false;
    }
    function measure(state) {
      var all = d.querySelectorAll('.slide *');
      for (var i = 0; i < all.length; i++) {
        var e = all[i];
        if (e.closest('svg')) continue;
        // Background/media layers are oversized by design (cover images, blur
        // frost, KC backdrops) and are clipped by their parent on purpose.
        if (/(^|\s)(slide__bg|hero-img-frost|kc-bg-image|[a-z]+-media|stage-scrim)(\s|$)/.test(cls(e)) || e.tagName === 'IMG') continue;
        var cs = w.getComputedStyle(e);
        if (hidden(e)) continue;
        var b = e.getBoundingClientRect();
        if (!b.width || !b.height) continue;
        var ov = cs.overflowY;
        var clips = ov === 'hidden' || ov === 'auto' || ov === 'scroll' || ov === 'clip';
        var clipped = clips && e.clientHeight > 0 && e.scrollHeight > e.clientHeight + 10; // <10px is bleed, not clipping
        var oob = b.right > 1922 || b.bottom > 922;
        if (clipped || oob) {
          var key = e.tagName + '|' + cls(e) + '|' + txt(e, 60) + '|' + (clipped ? 'c' : '') + (oob ? 'o' : '');
          if (!seen[key]) { seen[key] = 1; out.issues.push({ tag: e.tagName.toLowerCase(), cls: cls(e), clipped: clipped, oob: oob, scrollH: e.scrollHeight, clientH: e.clientHeight, rect: rect(e), text: txt(e, 60), state: state }); }
        }
        var hasText = false;
        for (var k = 0; k < e.childNodes.length; k++) { var n = e.childNodes[k]; if (n.nodeType === 3 && n.textContent.trim()) { hasText = true; break; } }
        if (hasText && slot && slot.contains(e)) {
          var px = parseFloat(cs.fontSize);
          var skey = 't|' + e.tagName + '|' + cls(e) + '|' + txt(e, 40);
          if (px < ${TYPE_FLOOR_PX} && !seen[skey]) { seen[skey] = 1; out.small.push({ px: Math.round(px * 10) / 10, tag: e.tagName.toLowerCase(), cls: cls(e), text: txt(e, 40), state: state }); }
        }
      }
    }
    function finish() {
      out.issues = out.issues.slice(0, 25); out.small = out.small.slice(0, 25);
      document.title = JSON.stringify(out);
    }
    setTimeout(function () {
      try {
        slide = d.querySelector('.slide');
        out.layout = slide ? (slide.getAttribute('data-layout-id') || slide.getAttribute('data-template-id') || null) : null;
        slot = d.querySelector('.slot[data-slot="1"]');
        if (slot) out.slot = rect(slot);
        // figure-* layouts: report how large the whole figure is shown against
        // its own pixels, so a legibility problem is a number, not a feeling.
        var fig = d.querySelector('img.figure-img');
        if (fig && fig.naturalWidth) {
          var fb = fig.getBoundingClientRect();
          out.media = { natural: { w: fig.naturalWidth, h: fig.naturalHeight }, shown: { w: Math.round(fb.width), h: Math.round(fb.height) }, pct: Math.round(100 * fb.width / fig.naturalWidth) };
        }
        measure('initial');
        // State sweep: open every item the learner can open (accordion rows,
        // tabs, stepper dots, cards, hotspots, widget radio labels) and measure
        // again after each, so a bullet list that only appears on click is
        // checked in the state where it can overflow. Components are released
        // by sandbox-api ~1.5 s in when no player answers, before this runs.
        var clickables = slot ? Array.prototype.slice.call(slot.querySelectorAll('button:not([disabled]), [role="tab"], [role="button"], label[for]')).slice(0, 40) : [];
        var i = 0;
        (function next() {
          if (i >= clickables.length) return finish();
          var el = clickables[i++];
          var label = txt(el, 40) || ('<' + el.tagName.toLowerCase() + ' ' + cls(el) + '>');
          try { el.click(); } catch (_) {}
          out.states++;
          setTimeout(function () { try { measure(label); } catch (err) { out.error = String(err && err.message || err); } next(); }, 800);
        })();
      } catch (err) { out.error = String(err && err.message || err); finish(); }
    }, 2200);
  });
})();
</script></body></html>`;

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml',
  '.mp3': 'audio/mpeg', '.mp4': 'video/mp4', '.vtt': 'text/vtt', '.woff2': 'font/woff2', '.woff': 'font/woff' };

function serve() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const url = new URL(req.url, 'http://localhost');
      if (url.pathname === '/__probe.html') { res.writeHead(200, { 'Content-Type': 'text/html' }); return res.end(PROBE_HTML); }
      const file = path.join(COURSE, decodeURIComponent(url.pathname));
      if (!file.startsWith(COURSE) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream' });
      fs.createReadStream(file).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }));
  });
}

function decodeEntities(s) {
  return s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
}

function probe(chrome, port, slideId, i) {
  // Profiles live under review/ (always writable), not os.tmpdir(): on locked-down
  // Windows laptops Chrome cannot write inside %TEMP% and silently hangs.
  const profRoot = path.join(ROOT, 'review', '.chrome-profiles');
  fs.mkdirSync(profRoot, { recursive: true });
  const profile = fs.mkdtempSync(path.join(profRoot, `ovf-${process.pid}-${i}-`));
  // Async on purpose: the static server lives in this same process, so a
  // blocking execFileSync would starve it and Chrome would wait forever.
  return new Promise((resolve) => {
    execFile(chrome, [
      '--headless=new', '--disable-gpu', '--no-first-run', '--mute-audio',
      `--user-data-dir=${profile}`, '--virtual-time-budget=40000', '--window-size=1920,1000',
      '--dump-dom', `http://127.0.0.1:${port}/__probe.html?slide=${encodeURIComponent(slideId)}`,
    ], { encoding: 'utf8', timeout: 60000, maxBuffer: 64 * 1024 * 1024 }, (err, dom) => {
      try { fs.rmSync(profile, { recursive: true, force: true }); } catch (_) {}
      if (err && !dom) return resolve({ slide: slideId, error: 'chrome failed: ' + String(err.message || err).split('\n')[0] });
      const m = String(dom || '').match(/<title>([\s\S]*?)<\/title>/);
      if (!m || m[1] === 'probe') return resolve({ slide: slideId, error: 'probe did not complete' });
      try { resolve(JSON.parse(decodeEntities(m[1]))); } catch (_) { resolve({ slide: slideId, error: 'bad probe output' }); }
    });
  });
}

// Screenshot of the slide itself (not the probe) at canvas size — a second
// Chrome run because --screenshot and --dump-dom are exclusive.
function shoot(chrome, port, slideId, i) {
  const dir = path.join(ROOT, 'review', 'shots');
  fs.mkdirSync(dir, { recursive: true });
  const profRoot = path.join(ROOT, 'review', '.chrome-profiles');
  fs.mkdirSync(profRoot, { recursive: true });
  const profile = fs.mkdtempSync(path.join(profRoot, `shot-${process.pid}-${i}-`));
  const file = path.join(dir, `${slideId}.png`);
  return new Promise((resolve) => {
    execFile(chrome, [
      '--headless=new', '--disable-gpu', '--no-first-run', '--mute-audio', '--hide-scrollbars',
      `--user-data-dir=${profile}`, '--virtual-time-budget=6000', '--window-size=1920,920',
      `--screenshot=${file}`, `http://127.0.0.1:${port}/slides/${encodeURIComponent(slideId)}.html`,
    ], { encoding: 'utf8', timeout: 60000 }, () => {
      try { fs.rmSync(profile, { recursive: true, force: true }); } catch (_) {}
      resolve(fs.existsSync(file) ? file : null);
    });
  });
}

(async function main() {
  const chrome = findChrome();
  if (!chrome) { console.error('check-overflow: Chrome not found. Set CHROME_PATH.'); process.exit(2); }
  if (!fs.existsSync(SLIDES_DIR)) { console.error('check-overflow: no course/slides — run compile first.'); process.exit(2); }
  let ids = fs.readdirSync(SLIDES_DIR).filter(f => /\.html$/i.test(f) && !f.startsWith('_')).map(f => f.replace(/\.html$/i, ''));
  if (onlySlide) ids = ids.filter(id => id === onlySlide);
  const { server, port } = await serve();
  const results = [];
  try {
    for (let i = 0; i < ids.length; i++) {
      const r = await probe(chrome, port, ids[i], i);
      if (shots) r.shot = await shoot(chrome, port, ids[i], i);
      results.push(r);
    }
  } finally { server.close(); }

  const reviewDir = path.join(ROOT, 'review');
  fs.mkdirSync(reviewDir, { recursive: true });
  fs.writeFileSync(path.join(reviewDir, 'overflow-report.json'), JSON.stringify({ generated: new Date().toISOString(), results }, null, 2) + '\n');

  if (asJson) { process.stdout.write(JSON.stringify(results)); return; }

  if (measureOnly) {
    const byLayout = {};
    for (const r of results) if (r.layout && r.slot) (byLayout[r.layout] = byLayout[r.layout] || []).push(r.slot);
    console.log('Slot box per layout (measured at 1920×920):');
    for (const [lay, boxes] of Object.entries(byLayout)) {
      const w = Math.min(...boxes.map(b => b.w)), h = Math.min(...boxes.map(b => b.h));
      console.log(`  ${lay.padEnd(20)} ${w} × ${h}   (${boxes.length} slide${boxes.length > 1 ? 's' : ''})`);
    }
    return;
  }

  let bad = 0;
  for (const r of results) {
    const slotTxt = r.slot ? `${r.slot.w}×${r.slot.h}` : '—';
    const n = (r.issues || []).length, s = (r.small || []).length;
    const mark = r.error ? '✖' : (n || s) ? '⚠' : '✓';
    const mediaTxt = r.media ? `  figure ${r.media.natural.w}×${r.media.natural.h} shown ${r.media.shown.w}×${r.media.shown.h} (${r.media.pct}%)` : '';
    console.log(`${mark} ${r.slide.padEnd(10)} ${String(r.layout || '').padEnd(20)} slot ${slotTxt}${mediaTxt}` + (r.error ? `  ${r.error}` : ''));
    for (const i of r.issues || []) {
      bad++;
      console.log(`     OVERFLOW ${i.clipped ? `content ${i.scrollH}px in ${i.clientH}px box` : ''}${i.oob ? ' extends past the canvas' : ''} — <${i.tag} class="${i.cls}"> "${i.text}"${i.state && i.state !== 'initial' ? `  [after opening "${i.state}"]` : ''}`);
    }
    for (const t of r.small || []) {
      bad++;
      console.log(`     TYPE     ${t.px}px text (floor ${TYPE_FLOOR_PX}px) — <${t.tag} class="${t.cls}"> "${t.text}"${t.state && t.state !== 'initial' ? `  [after opening "${t.state}"]` : ''}`);
    }
  }
  const statesN = results.reduce((a, r) => a + (r.states || 0), 0);
  console.log(`\n${results.length} slide(s) rendered, ${statesN} item state(s) opened, ${bad} finding(s). Report: review/overflow-report.json${shots ? ', screenshots: review/shots/' : ''}`);
  if (bad && flag('--strict')) process.exit(1);
})();
