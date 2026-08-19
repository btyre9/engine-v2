'use strict';

const fs = require('fs');
const path = require('path');

// Scans scripts/components/*/manifest.json once and returns
// { [componentId]: { manifest, dir, buildJsPath, componentJsPath, componentCssPath } }.
function loadComponentRegistry(componentsDir) {
  componentsDir = componentsDir || path.join('scripts', 'components');
  const registry = {};
  if (!fs.existsSync(componentsDir)) return registry;
  for (const entry of fs.readdirSync(componentsDir)) {
    const dir = path.join(componentsDir, entry);
    const manifestPath = path.join(dir, 'manifest.json');
    if (!fs.statSync(dir).isDirectory() || !fs.existsSync(manifestPath)) continue;
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    registry[manifest.id] = {
      manifest,
      dir,
      buildJsPath: path.join(dir, 'build.js'),
      componentJsPath: path.join(dir, 'component.js'),
      componentCssPath: path.join(dir, 'component.css'),
    };
  }
  return registry;
}

module.exports = { loadComponentRegistry };
