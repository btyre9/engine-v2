#!/usr/bin/env node
/**
 * hub-server.js — WBT Hub: the double-click start page for the whole workspace.
 *
 * Serves a launcher UI (course/hub.html) at http://localhost:8084/ that:
 *   - shows recent modules and a Course → Modules tree (flat folders on disk,
 *     grouped by courses.json in the projects root)
 *   - creates new courses (registry entry) and new modules (via new-module.js)
 *   - accepts drag-and-drop learning materials into course/assets/materials/
 *   - launches each module's dashboard-server.js on its own port
 *   - keeps child servers running until Quit is pressed
 *
 * Zero dependencies. Run from the engine folder:  node scripts/hub-server.js
 * State files (projects root): courses.json, .wbt-hub-state.json
 */

'use strict';

const fs = require('fs');
const path = require('path');
const http = require('http');
const net = require('net');
const { spawn, execFileSync } = require('child_process');

const ENGINE = path.resolve(__dirname, '..');
const PROJECTS_DIR = path.resolve(ENGINE, '..');
const PORT = process.env.PORT || 8084;
const COURSES_FILE = path.join(PROJECTS_DIR, 'courses.json');
const STATE_FILE = path.join(PROJECTS_DIR, '.wbt-hub-state.json');
const HUB_HTML = path.join(ENGINE, 'course', 'hub.html');

// folder name → { port, proc } of running dashboard servers
const running = new Map();

// ── helpers ──────────────────────────────────────────────────────────────────
function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { return fallback; }
}
/**
 * Write a small state/registry file, reporting failure instead of dying.
 *
 * WHY: this used to be a bare writeFileSync, and every /api/open calls it via
 * touchRecent(). On Windows, writeFileSync on an EXISTING HIDDEN file fails
 * with EPERM — and dotfiles pick up the Hidden attribute routinely when the
 * workspace lives on an exFAT drive that has also been mounted on a Mac (the
 * ._* AppleDouble sidecars next to it are the tell). The throw landed in an
 * async callback, so it was uncaught and killed the whole hub: every module
 * launch took the server down with it.
 *
 * Losing the recents list is a cosmetic problem; losing the hub is not. So we
 * retry once while preserving the hidden flag, then give up loudly.
 * @returns {boolean} whether the write succeeded
 */
function writeJson(file, obj) {
  const body = JSON.stringify(obj, null, 2);
  try {
    fs.writeFileSync(file, body);
    return true;
  } catch (e) {
    // EPERM on a hidden file: reopen with the attribute declared so the write
    // is allowed, rather than asking the user to unhide the file by hand.
    if (e && e.code === 'EPERM') {
      let fd;
      try {
        fd = fs.openSync(file, 'r+');
        fs.ftruncateSync(fd, 0);
        fs.writeSync(fd, body, 0, 'utf8');
        return true;
      } catch (e2) {
        console.error(`[hub] could not write ${path.basename(file)}: ${e2.code || e2.message} — continuing`);
        return false;
      } finally {
        if (fd !== undefined) { try { fs.closeSync(fd); } catch (_) {} }
      }
    }
    console.error(`[hub] could not write ${path.basename(file)}: ${e.code || e.message} — continuing`);
    return false;
  }
}

function listModuleFolders() {
  return fs.readdirSync(PROJECTS_DIR, { withFileTypes: true })
    .filter(d => d.isDirectory() && /^porsche-wbt-(?!template)/i.test(d.name))
    .filter(d => fs.existsSync(path.join(PROJECTS_DIR, d.name, 'storyboard')))
    .map(d => d.name)
    .sort();
}

function moduleInfo(folder) {
  const root = path.join(PROJECTS_DIR, folder);
  let title = '';
  try {
    const data = readJson(path.join(root, 'course', 'data', 'course.data.json'), {});
    title = (data.meta && data.meta.title) || '';
  } catch (e) { /* ignore */ }
  const code = (folder.match(/porsche-wbt-(.+)/i) || [])[1] || folder;
  const run = running.get(folder);
  return { folder, code: code.toUpperCase(), title, running: !!run, port: run ? run.port : null };
}

function getState() { return readJson(STATE_FILE, { recents: [] }); }
function touchRecent(folder) {
  const st = getState();
  st.recents = [{ folder, at: new Date().toISOString() },
    ...st.recents.filter(r => r.folder !== folder)].slice(0, 10);
  writeJson(STATE_FILE, st);
}

function getCourses() { return readJson(COURSES_FILE, { courses: [] }); }

function findFreePort(start, cb) {
  // skip ports we've already handed to running dashboards
  const taken = new Set([...running.values()].map(r => r.port));
  if (taken.has(start)) return findFreePort(start + 1, cb);
  const srv = net.createServer();
  srv.once('error', () => findFreePort(start + 1, cb));
  srv.once('listening', () => srv.close(() => cb(start)));
  // bind WITHOUT a host (all interfaces) — on macOS a 127.0.0.1 test succeeds
  // even when another server holds *:port, which made busy ports look free
  srv.listen(start);
}

function json(res, status, obj) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(obj));
}
function readBody(req, cb, limitMb = 200, res = null) {
  let chunks = [], size = 0, tooBig = false;
  req.on('data', c => {
    if (tooBig) return;
    size += c.length;
    if (size > limitMb * 1024 * 1024) {
      tooBig = true; chunks = [];
      // answer properly so the browser's fetch resolves instead of hanging
      if (res) { try { json(res, 413, { error: `File too large (over ${limitMb} MB)` }); } catch (_) {} }
      req.resume(); // drain the rest
      return;
    }
    chunks.push(c);
  });
  req.on('end', () => { if (!tooBig) cb(Buffer.concat(chunks)); });
  req.on('error', () => { if (res) { try { json(res, 400, { error: 'upload interrupted' }); } catch (_) {} } });
}

// ── server ───────────────────────────────────────────────────────────────────
const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  const p = url.pathname;

  if (p === '/' || p === '/hub.html') {
    // no-store: the hub UI evolves; a cached copy hides new buttons/features
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    return res.end(fs.readFileSync(HUB_HTML));
  }

  // Full workspace state for the UI
  if (p === '/api/state' && req.method === 'GET') {
    const folders = listModuleFolders();
    const modules = folders.map(moduleInfo);
    const byFolder = Object.fromEntries(modules.map(m => [m.folder, m]));
    const reg = getCourses();
    const claimed = new Set();
    const courses = reg.courses.map(c => ({
      name: c.name,
      modules: (c.modules || []).filter(f => byFolder[f]).map(f => { claimed.add(f); return byFolder[f]; }),
    }));
    const unassigned = modules.filter(m => !claimed.has(m.folder));
    const recents = getState().recents
      .filter(r => byFolder[r.folder])
      .map(r => Object.assign({ at: r.at }, byFolder[r.folder]));
    return json(res, 200, { courses, unassigned, recents, projectsDir: PROJECTS_DIR });
  }

  // Create a course (registry entry only; folders stay flat)
  if (p === '/api/course' && req.method === 'POST') {
    return readBody(req, body => {
      let payload; try { payload = JSON.parse(body); } catch (e) { return json(res, 400, { error: 'bad json' }); }
      const name = String(payload.name || '').trim();
      if (!name) return json(res, 400, { error: 'Course name required' });
      const reg = getCourses();
      if (reg.courses.some(c => c.name.toLowerCase() === name.toLowerCase()))
        return json(res, 409, { error: 'Course already exists' });
      reg.courses.push({ name, created: new Date().toISOString(), modules: [] });
      writeJson(COURSES_FILE, reg);
      return json(res, 200, { ok: true });
    });
  }

  // Create a module inside a course (uses engine's new-module.js scaffolder)
  if (p === '/api/module' && req.method === 'POST') {
    return readBody(req, body => {
      let payload; try { payload = JSON.parse(body); } catch (e) { return json(res, 400, { error: 'bad json' }); }
      const { course, code, title, playerTitle } = payload;
      if (!code || !title) return json(res, 400, { error: 'code and title required' });
      const folder = `Porsche-WBT-${String(code).toUpperCase()}`;
      if (fs.existsSync(path.join(PROJECTS_DIR, folder)))
        return json(res, 409, { error: `${folder} already exists` });
      try {
        const args = [path.join(ENGINE, 'scripts', 'new-module.js'), '--code', code, '--title', title];
        if (playerTitle) args.push('--player-title', playerTitle);
        execFileSync(process.execPath, args, { cwd: ENGINE, stdio: 'pipe', encoding: 'utf8' });
      } catch (e) {
        return json(res, 500, { error: 'Scaffold failed: ' + (e.stderr || e.message) });
      }
      if (course) {
        const reg = getCourses();
        const c = reg.courses.find(x => x.name === course);
        if (c && !c.modules.includes(folder)) { c.modules.push(folder); writeJson(COURSES_FILE, reg); }
      }
      touchRecent(folder);
      return json(res, 200, { ok: true, folder });
    });
  }

  // Upload learning materials: /api/materials?folder=Porsche-WBT-CC10&name=file.pdf (raw body)
  if (p === '/api/materials' && req.method === 'POST') {
    const folder = url.searchParams.get('folder');
    const name = path.basename(url.searchParams.get('name') || '');
    if (!folder || !name || !fs.existsSync(path.join(PROJECTS_DIR, folder)))
      return json(res, 400, { error: 'folder and name required' });
    const dir = path.join(PROJECTS_DIR, folder, 'course', 'assets', 'materials');
    fs.mkdirSync(dir, { recursive: true });
    return readBody(req, body => {
      try {
        fs.writeFileSync(path.join(dir, name), body);
        return json(res, 200, { ok: true, saved: name, to: path.relative(PROJECTS_DIR, dir) });
      } catch (e) { return json(res, 500, { error: 'save failed: ' + e.message }); }
    }, 200, res);
  }

  // Launch (or focus) a module's dashboard
  if (p === '/api/open' && req.method === 'POST') {
    return readBody(req, body => {
      let payload; try { payload = JSON.parse(body); } catch (e) { return json(res, 400, { error: 'bad json' }); }
      const folder = payload.folder;
      const root = path.join(PROJECTS_DIR, folder || '');
      if (!folder || !fs.existsSync(path.join(root, 'scripts', 'dashboard-server.js')))
        return json(res, 400, { error: 'No dashboard-server.js in ' + folder + ' — sync it from the engine first.' });
      if (running.has(folder)) {
        touchRecent(folder);
        return json(res, 200, { url: `http://localhost:${running.get(folder).port}/dashboard.html` });
      }
      findFreePort(8085, port => {
        const proc = spawn(process.execPath, ['scripts/dashboard-server.js'], {
          cwd: root, env: Object.assign({}, process.env, { PORT: String(port) }), stdio: 'ignore',
        });
        proc.on('exit', () => running.delete(folder));
        running.set(folder, { port, proc });
        touchRecent(folder);
        setTimeout(() => json(res, 200, { url: `http://localhost:${port}/dashboard.html` }), 600);
      });
    });
  }


  // ── Module assembly pipeline ────────────────────────────────────────────────
  // POST /api/pipeline { folder, step, scope? } — runs one pipeline step inside
  // the module folder and streams output. Steps:
  //   storyboard    → proxies the module dashboard's Generate Storyboard flow
  //                   (writes prompt_instruction.json and WAITS for the external
  //                   Claude agent to rewrite course.md)
  //   lint          → storyboard rule check (S12/S11/image reuse)
  //   compile       → clean + generate slides
  //   image-prompts → compose prompts for images the agent couldn't reuse
  //   vo            → import storyboard + WellSaid narration
  //   vtt           → whisper captions
  //   cues          → extract VO cue times + re-bake slides
  //   audit         → full module audit
  if (p === '/api/pipeline' && req.method === 'POST') {
    return readBody(req, body => {
      let payload; try { payload = JSON.parse(body); } catch (e) { return json(res, 400, { error: 'bad json' }); }
      const { folder, step, scope } = payload;
      const root = path.join(PROJECTS_DIR, folder || '');
      if (!folder || !fs.existsSync(path.join(root, 'scripts'))) return json(res, 400, { error: 'unknown module folder' });
      const N = JSON.stringify(process.execPath); // absolute node — Finder/Explorer launches have no PATH
      const CMDS = {
        'lint':          `${N} scripts/lint-storyboard.js`,
        'compile':       `${N} scripts/clean-generated.js && ${N} scripts/generate-slides.js --force`,
        'image-prompts': `${N} scripts/generate-image-prompts.js`,
        'vo':            `${N} scripts/import-storyboard.js --md storyboard/course.md && ${N} scripts/generate-vo.js`,
        'vtt':           `${N} scripts/generate-vtt.js`,
        'cues':          `${N} scripts/extract-vo-cues.js && ${N} scripts/generate-slides.js --force`,
        'audit':         `${N} scripts/audit-module.js`,
      };
      if (step === 'storyboard') {
        // Ensure the module's dashboard is running, then proxy its
        // generate-storyboard endpoint (it owns the prompt_instruction flow,
        // ID-skill directives, mimic mode, and the wait-for-agent logic).
        const ensure = (cb) => {
          if (running.has(folder)) return cb(running.get(folder).port);
          findFreePort(8085, port => {
            const proc = spawn(process.execPath, ['scripts/dashboard-server.js'], {
              cwd: root, env: Object.assign({}, process.env, { PORT: String(port) }), stdio: 'ignore',
            });
            proc.on('exit', () => running.delete(folder));
            running.set(folder, { port, proc });
            setTimeout(() => cb(port), 900);
          });
        };
        ensure(port => {
          const preq = http.request({ host: '127.0.0.1', port, path: '/api/generate-storyboard', method: 'POST',
            headers: { 'Content-Type': 'application/json' } }, pres => {
            res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Transfer-Encoding': 'chunked', 'Cache-Control': 'no-cache' });
            pres.on('data', d => res.write(d));
            pres.on('end', () => res.end());
          });
          preq.on('error', e => json(res, 500, { error: 'dashboard proxy failed: ' + e.message }));
          preq.end(JSON.stringify({ scope: scope || '' }));
        });
        return;
      }
      if (!CMDS[step]) return json(res, 400, { error: 'unknown step: ' + step });
      res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Transfer-Encoding': 'chunked', 'Cache-Control': 'no-cache' });
      res.write(`>>> [${folder}] ${step}\n\n`);
      const proc = require('child_process').exec(CMDS[step], { cwd: root, maxBuffer: 64 * 1024 * 1024,
        env: Object.assign({}, process.env, { PATH: path.dirname(process.execPath) + path.delimiter + (process.env.PATH || '') }) });
      proc.stdout.on('data', d => res.write(d));
      proc.stderr.on('data', d => res.write('[ERR] ' + d));
      proc.on('close', code => { res.write(`\n>>> ${step} finished (exit ${code})\n`); res.end(); });
    });
  }

  // Quit everything
  if (p === '/api/quit' && req.method === 'POST') {
    json(res, 200, { ok: true });
    for (const [, r] of running) { try { r.proc.kill(); } catch (e) {} }
    setTimeout(() => process.exit(0), 300);
    return;
  }

  res.writeHead(404); res.end('not found');
});

server.on('error', (e) => {
  if (e.code === 'EADDRINUSE') { console.log('WBT Hub is already running — exiting.'); process.exit(0); }
  throw e;
});
server.listen(PORT, () => {
  console.log(`WBT Hub running at http://localhost:${PORT}/`);
  console.log(`Projects root: ${PROJECTS_DIR}`);
});
