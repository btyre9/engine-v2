'use strict';

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

// .h5p files are zip archives; h5p-standalone needs them pre-extracted into a
// folder (it doesn't read the zip itself). Extracts once, idempotently, into
// a sibling folder named after the zip (minus extension). Mirrors the
// python3/python zipfile extraction pattern already used by
// dashboard-server.js's PALMS-import simulation, for the same reason: no new
// dependency, and it has to work on both the Mac and Windows setups this
// pipeline is used from (see HANDOFF-2026-07-28.md).
function extractH5P(zipPath, destDir) {
  if (fs.existsSync(destDir) && fs.existsSync(path.join(destDir, 'h5p.json'))) {
    return; // already extracted
  }
  fs.mkdirSync(destDir, { recursive: true });
  const pyCmd = ['python3', 'python'].find((c) => {
    try { execFileSync(c, ['--version'], { stdio: 'ignore' }); return true; }
    catch (_) { return false; }
  });
  if (!pyCmd) {
    throw new Error('no python interpreter found (tried python3, python) — needed to extract .h5p packages');
  }
  const script = 'import zipfile, sys; zipfile.ZipFile(sys.argv[1]).extractall(sys.argv[2])';
  execFileSync(pyCmd, ['-c', script, zipPath, destDir]);
}

// (fields, ctx) -> { html, data }
// ctx.slotContainerId: the DOM id the compiler assigned this slot's wrapper
// (e.g. "slot-1") — the h5p container needs its own nested id so multiple
// H5P instances can coexist on one slide without id collisions.
function build(fields, ctx) {
  const packageFile = fields['H5P-Package'];
  if (!packageFile) {
    throw new Error('h5p component requires an H5P-Package field (filename in course/assets/h5p/)');
  }
  const h5pDir = path.resolve('course', 'assets', 'h5p');
  const zipPath = path.join(h5pDir, packageFile);
  if (!fs.existsSync(zipPath)) {
    throw new Error(`H5P package not found: ${zipPath}`);
  }
  const slug = packageFile.replace(/\.h5p$/i, '');
  const destDir = path.join(h5pDir, slug);
  extractH5P(zipPath, destDir);

  const containerId = `h5p-container-${ctx.slotContainerId}`;
  const html = `    <div class="cmp-h5p" data-cmp="h5p"><div id="${containerId}"></div></div>`;

  const data = {
    containerId,
    h5pJsonPath: `../assets/h5p/${slug}`,
    frameJs: '../assets/vendor/h5p-standalone/main.bundle.js'.replace('main.bundle.js', 'frame.bundle.js'),
    frameCss: '../assets/vendor/h5p-standalone/styles/h5p.css',
  };

  return { html, data };
}

module.exports = { build };
