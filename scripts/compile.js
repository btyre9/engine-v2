#!/usr/bin/env node
/**
 * compile.js — engine-v2's fork of scripts/generate-slides.js.
 *
 * Reads storyboard/course.md (same line-based `Key: Value` DSL, parser
 * unchanged) and compiles each slide from a Layout-ID + one or more
 * Slot-N-Component declarations, instead of a single monolithic Template-ID.
 *
 * Usage:
 *   node scripts/compile.js [--storyboard storyboard/course.md] [--force] [--slide ID] [--unlock]
 */

'use strict';

const fs = require('fs');
const path = require('path');
const { loadComponentRegistry } = require('./lib/component-registry');
const { buildFixedSlideTokens, makeFqBgPicker } = require('./lib/fixed-slide-tokens');
const { figureFit, figureOpts, isFigureLayout } = require('./lib/figure-fit');
const { imageDims } = require('./lib/image-dims');

// ---------------------------------------------------------------------------
// Argument parsing — same shape as generate-slides.js
// ---------------------------------------------------------------------------

function parseArgs(argv) {
  const args = {
    storyboard: path.join('storyboard', 'course.md'),
    slidesDir: path.join('course', 'slides'),
    dataDir: path.join('course', 'data'),
    layoutsDir: path.join('scripts', 'layouts'),
    fixedSlidesDir: path.join('scripts', 'fixed-slides'),
    componentsDir: path.join('scripts', 'components'),
    componentsAssetsDir: path.join('course', 'assets', 'components'),
    imagesDir: path.join('course', 'assets', 'images'),
    slide: null,
    force: false,
    unlock: false,
  };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--storyboard') args.storyboard = argv[++i];
    if (argv[i] === '--slide') args.slide = argv[++i];
    if (argv[i] === '--force') args.force = true;
    if (argv[i] === '--unlock') args.unlock = true;
  }
  return args;
}

// ---------------------------------------------------------------------------
// Parse storyboard/course.md — identical to generate-slides.js's
// parseCourseMd(), except the default Layout-ID (there is no equivalent
// "content-split" universal fallback yet in engine-v2 — Phase 1 adds one).
// ---------------------------------------------------------------------------

function parseCourseMd(mdPath) {
  const text = fs.readFileSync(mdPath, 'utf8');
  const lines = text.split('\n');

  let courseTitle = 'Untitled Course';
  const slides = [];
  let current = null;

  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line === '---') continue;

    const courseTitleMatch = line.match(/^#\s+Course:\s*(.+)$/i);
    if (courseTitleMatch) { courseTitle = courseTitleMatch[1].trim(); continue; }

    if (line.startsWith('## ')) {
      if (current) slides.push(current);
      current = { _heading: line.slice(3).trim() };
      continue;
    }

    if (!current) continue;
    if (line.startsWith('>>')) continue;

    const colon = line.indexOf(':');
    if (colon > 0) {
      const key = line.slice(0, colon).trim();
      const value = line.slice(colon + 1).trim();
      if (current[key] !== undefined) current[key] += ' ' + value;
      else current[key] = value;
    }
  }
  if (current) slides.push(current);

  slides.forEach((slide, idx) => {
    slide['Slide-ID'] = slide['Slide-ID'] || `slide_${String(idx + 1).padStart(2, '0')}`;
    slide['Slide-Title'] = slide['Slide-Title'] || slide._heading || `Slide ${idx + 1}`;
    // No default: a slide must declare exactly one of Template-ID (routes to
    // the 5 fixed, ported-as-is slide types — hero-title, learning-objectives,
    // knowledge-check, final-quiz, quiz-score) or Layout-ID (routes to the 8
    // new layout+component slides). Neither present is a real authoring error,
    // surfaced explicitly in main() rather than silently guessed at.
  });

  return { courseTitle, slides };
}

// ---------------------------------------------------------------------------
// Audio path resolution — identical to generate-slides.js
// ---------------------------------------------------------------------------

function resolveAudioPaths(slideId) {
  const sep = slideId.includes('_') ? '_' : '-';
  const fileName = slideId + sep + 'INTRO.mp3';
  return {
    slidePath: '../assets/audio/vo/' + fileName,
    playerPath: 'assets/audio/vo/' + fileName,
  };
}

// Per-item narration — the modality principle made mechanical. Every
// Voiceover-CLICK-<Label>, Voiceover-TAB-<Label> and Voiceover-STEP-<N> field
// on a slide resolves to a clip the VO pipeline already generates
// (<SlideID>-<TRIGGER>-<Label>.mp3, see import-storyboard.js). The map is
// handed to every component on the slide as data.audio so it can play the
// item's clip on first open (api.playInteraction) and hold Next for the last
// one (COURSE-RULES I7).
function resolveItemAudio(slide, slideId) {
  const sep = slideId.includes('_') ? '_' : '-';
  const audio = { click: {}, tab: {}, step: {} };
  for (const key of Object.keys(slide)) {
    const m = key.match(/^Voiceover-(CLICK|TAB|STEP)-(.+)$/i);
    if (!m || !String(slide[key]).trim()) continue;
    const trigger = m[1].toUpperCase();
    const label = m[2].trim();
    audio[trigger.toLowerCase()][label] = `../assets/audio/vo/${slideId}${sep}${trigger}-${label}.mp3`;
  }
  return audio;
}

function escHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// ---------------------------------------------------------------------------
// Slot extraction — pulls Slot-N-<Field> keys off a slide, stripped of their
// prefix, so a component's build.js sees the same field names its
// hand-written predecessor in generate-slides.js expected.
// ---------------------------------------------------------------------------

function extractSlotFields(slide, n) {
  const prefix = `Slot-${n}-`;
  const fields = {};
  for (const key of Object.keys(slide)) {
    if (key === `Slot-${n}-Component`) continue;
    if (key.startsWith(prefix)) fields[key.slice(prefix.length)] = slide[key];
  }
  return fields;
}

function findSlots(slide) {
  const slots = [];
  for (let n = 1; n <= 6; n++) {
    const component = slide[`Slot-${n}-Component`];
    if (component) slots.push({ n, component, fields: extractSlotFields(slide, n) });
  }
  return slots;
}

// ---------------------------------------------------------------------------
// Copy a component's browser assets into course/assets/components/<type>/
// once per build (mirrors how vendor/ assets are already shipped statically).
// ---------------------------------------------------------------------------

function ensureComponentAssetsCopied(componentDef, componentsAssetsDir) {
  const destDir = path.join(componentsAssetsDir, componentDef.manifest.id);
  fs.mkdirSync(destDir, { recursive: true });
  for (const file of ['component.js', 'component.css']) {
    const src = path.join(componentDef.dir, file);
    if (fs.existsSync(src)) fs.copyFileSync(src, path.join(destDir, file));
  }
}

function renderTemplate(html, tokens) {
  return html.replace(/\{\{([A-Z0-9_]+)\}\}/g, (match, key) =>
    Object.prototype.hasOwnProperty.call(tokens, key) ? tokens[key] : match);
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main() {
  const args = parseArgs(process.argv.slice(2));

  {
    const lock = path.join(path.dirname(args.storyboard), '.no-regen');
    if (fs.existsSync(lock) && !args.unlock) {
      console.error(`\nREFUSING to compile — ${lock} is present. Pass --unlock if you are certain.\n`);
      process.exit(1);
    }
  }

  const sbPath = path.resolve(args.storyboard);
  if (!fs.existsSync(sbPath)) {
    console.error(`Error: storyboard not found — ${sbPath}`);
    process.exit(1);
  }

  console.log(`\nCompiling slides from: ${path.basename(sbPath)}`);
  console.log('─'.repeat(60));

  const { courseTitle, slides } = parseCourseMd(sbPath);
  console.log(`Course: ${courseTitle}  |  Slides: ${slides.length}\n`);

  const registry = loadComponentRegistry(args.componentsDir);
  console.log(`Component registry: ${Object.keys(registry).join(', ') || '(none)'}\n`);

  // Refresh every component's browser assets up front, not only for slides
  // that get written: otherwise a CSS/JS-only component edit is invisible on
  // an existing slide until --force.
  for (const def of Object.values(registry)) ensureComponentAssetsCopied(def, args.componentsAssetsDir);

  fs.mkdirSync(path.resolve(args.slidesDir), { recursive: true });
  fs.mkdirSync(path.resolve(args.dataDir), { recursive: true });

  const fqBgPicker = makeFqBgPicker();

  let written = 0, skipped = 0, errors = 0;
  // Slides that failed to compile. They are excluded from course.data.json
  // below — an entry there with no matching course/slides/<id>.html gives the
  // player a nav stop it cannot load.
  const failedIds = new Set();

  for (const slide of slides) {
    const slideId = slide['Slide-ID'];
    const layoutId = slide['Layout-ID'];
    const templateId = slide['Template-ID'];
    const outPath = path.resolve(args.slidesDir, slideId + '.html');

    if (args.slide && slideId !== args.slide) continue;

    if (!args.force && fs.existsSync(outPath)) {
      console.log(`  SKIP   ${slideId}.html  (exists — use --force to overwrite)`);
      skipped++;
      continue;
    }

    // ── Fixed slide path (Template-ID): hero-title, learning-objectives,
    // knowledge-check, final-quiz, quiz-score — ported as-is from engine/,
    // rendered through the small token subset in lib/fixed-slide-tokens.js.
    if (templateId) {
      const fixedPath = path.resolve(args.fixedSlidesDir, templateId + '.html');
      if (!fs.existsSync(fixedPath)) {
        console.error(`  ERROR  ${slideId} — fixed slide type not found: ${templateId}.html`);
        errors++;
        failedIds.add(slideId);
        continue;
      }
      const fixedHtml = fs.readFileSync(fixedPath, 'utf8');
      const tokens = buildFixedSlideTokens(slide, slides, fqBgPicker);
      const rendered = renderTemplate(fixedHtml, tokens);
      const leftover = rendered.match(/\{\{[A-Z0-9_]+\}\}/g);
      if (leftover) {
        const unique = Array.from(new Set(leftover)).join(', ');
        console.error(`  ERROR  ${slideId} — unfilled fixed-slide placeholder(s): ${unique}`);
        errors++;
        failedIds.add(slideId);
        continue;
      }
      fs.writeFileSync(outPath, rendered, 'utf8');
      console.log(`  WRITE  ${templateId.padEnd(18)}  →  ${slideId}.html  (fixed)`);
      written++;
      continue;
    }

    if (!layoutId) {
      console.error(`  ERROR  ${slideId} — neither Template-ID nor Layout-ID set`);
      errors++;
      failedIds.add(slideId);
      continue;
    }

    const layoutPath = path.resolve(args.layoutsDir, layoutId + '.html');
    if (!fs.existsSync(layoutPath)) {
      console.error(`  ERROR  ${slideId} — layout not found: ${layoutId}.html`);
      errors++;
      failedIds.add(slideId);
      continue;
    }
    const layoutHtml = fs.readFileSync(layoutPath, 'utf8');

    let hadError = false;
    const slots = findSlots(slide);
    const headLinks = new Set();
    const bodyScripts = new Set();
    const mountCalls = [];
    const tokens = {
      SLIDE_ID: slideId,
      SLIDE_TITLE: escHtml(slide['Slide-Title'] || slideId),
      ON_SCREEN_TEXT: escHtml(slide['On-Screen-Text'] || ''),
      HEADER_EMPTY_CLASS: slide['On-Screen-Text'] ? '' : ' is-empty',
      // Every one of the 8 new layouts has a mandatory, fixed-aspect-ratio
      // image region as layout chrome (not a component choice) — resolved
      // directly here, same convention as the fixed-slide path, no
      // image-catalog auto-pick (engine-v2 doesn't have that system).
      IMAGE_PATH: slide['Image-File'] ? `../assets/images/${slide['Image-File']}` : '',
      IMG_POS: String(slide['Image-Position'] || 'center').replace(/[";{}<>]/g, '').trim(),
      IMG_SCALE: String(slide['Image-Scale'] || '1').replace(/[^0-9.]/g, '') || '1',
      // figure-* layouts: the image is shown whole at the largest size the
      // canvas allows, so its box comes from the file's own pixel dimensions
      // (lib/figure-fit.js — the same arithmetic lint-storyboard uses).
      FIG_W: '', FIG_H: '', FIG_COL: '',
    };
    if (isFigureLayout(layoutId)) {
      const imgFile = slide['Image-File'] ? path.resolve(args.imagesDir, slide['Image-File']) : null;
      const dims = imageDims(imgFile);
      if (slide['Image-File'] && !dims) console.warn(`  WARN   ${slideId} — cannot read image dimensions for ${slide['Image-File']}; figure box falls back to 4:3`);
      // Figure-Width: optional author cap (px) for icons/symbols; the figure is
      // never shown larger than its own pixels either way.
      const fit = figureFit(layoutId, dims, figureOpts(slide));
      tokens.FIG_W = String(fit.fig.w);
      tokens.FIG_H = String(fit.fig.h);
      tokens.FIG_COL = String(fit.col || fit.fig.w);
    }
    if (slots.length && !layoutHtml.includes('{{SLOT_1_HTML}}')) {
      console.error(`  ERROR  ${slideId} — layout "${layoutId}" has no component slot, but the slide declares Slot-1-Component "${slots[0].component}". Use figure-media-left/right, or move the component to its own canvas-full slide.`);
      errors++;
      failedIds.add(slideId);
      continue;
    }
    // Default every SLOT_N_* token a layout might reference to empty, so a
    // layout with an OPTIONAL slot never trips the unfilled-placeholder
    // safety net just because a given slide doesn't declare a
    // Slot-N-Component for it.
    for (let n = 1; n <= 6; n++) {
      tokens[`SLOT_${n}_COMPONENT`] = '';
      tokens[`SLOT_${n}_HTML`] = '';
    }

    for (const slot of slots) {
      const def = registry[slot.component];
      if (!def) {
        console.error(`  ERROR  ${slideId} — Slot-${slot.n}-Component "${slot.component}" not in component registry`);
        hadError = true;
        continue;
      }
      const build = require(path.resolve(def.buildJsPath)).build;
      let result;
      try {
        result = build(slot.fields, { slotContainerId: `slot-${slot.n}`, slideId });
      } catch (err) {
        console.error(`  ERROR  ${slideId} — Slot-${slot.n} (${slot.component}) build failed: ${err.message}`);
        hadError = true;
        continue;
      }

      ensureComponentAssetsCopied(def, args.componentsAssetsDir);
      headLinks.add(`  <link rel="stylesheet" href="../assets/components/${slot.component}/component.css">`);
      (def.manifest.vendorScripts || []).forEach((s) => bodyScripts.add(`<script src="${s}"></script>`));
      bodyScripts.add(`<script src="../assets/components/${slot.component}/component.js"></script>`);

      tokens[`SLOT_${slot.n}_COMPONENT`] = slot.component;
      tokens[`SLOT_${slot.n}_HTML`] = result.html || '';
      const slotData = Object.assign({}, result.data || {}, { audio: resolveItemAudio(slide, slideId) });
      const dataJson = JSON.stringify(slotData).replace(/</g, '\\u003c');
      mountCalls.push(
        `  ComponentRegistry['${slot.component}'].mount(` +
        `document.querySelector('[data-slot="${slot.n}"]'), ${dataJson}, SandboxAPI);`
      );
    }

    if (hadError) { errors++; failedIds.add(slideId); continue; }

    tokens.HEAD_LINKS = Array.from(headLinks).join('\n');
    tokens.BODY_SCRIPTS = Array.from(bodyScripts).join('\n');
    tokens.BOOTSTRAP_JS = mountCalls.join('\n');

    let rendered = renderTemplate(layoutHtml, tokens);

    const leftover = rendered.match(/\{\{[A-Z0-9_]+\}\}/g);
    if (leftover) {
      const unique = Array.from(new Set(leftover)).join(', ');
      console.error(`  ERROR  ${slideId} — unfilled layout placeholder(s): ${unique}`);
      errors++;
      failedIds.add(slideId);
      continue;
    }

    fs.writeFileSync(outPath, rendered, 'utf8');
    console.log(`  WRITE  ${layoutId.padEnd(18)}  →  ${slideId}.html`);
    written++;
  }

  // ── course.data.json — same shape generate-slides.js writes ──────────────
  const dataPath = path.resolve(args.dataDir, 'course.data.json');
  let existing = { meta: {}, slides: [] };
  if (fs.existsSync(dataPath)) {
    try { existing = JSON.parse(fs.readFileSync(dataPath, 'utf8')); } catch (_) {}
  }
  if (!existing.meta) existing.meta = {};
  existing.meta.title = courseTitle;

  existing.slides = slides
    .filter((slide) => !failedIds.has(slide['Slide-ID']))
    .map((slide) => {
      const slideId = slide['Slide-ID'];
      const entry = { id: slideId, title: slide['Slide-Title'] || slideId };
      if (slide['Voiceover-INTRO']) entry.audio_vo = resolveAudioPaths(slideId).playerPath;
      return entry;
    });
  existing.quiz = existing.quiz || { final_quiz: { passing_score: 80, questions: [] } };

  fs.writeFileSync(dataPath, JSON.stringify(existing, null, 2) + '\n', 'utf8');

  // ── kc-review.json — KC slide ID → [Review-Slide], same shape as
  // generate-slides.js writes. The knowledge-check "Back to Review" button and
  // audit-module's KC check both read this file; without it every KC audits as
  // "no Review-Slide authored" even when the storyboard has one.
  const kcReviewMap = {};
  for (const slide of slides) {
    const id = slide['Slide-ID'] || '';
    if (failedIds.has(id)) continue;
    if ((/^KC[_-]/i.test(id) || /^2KC\d{2}$/i.test(id)) && slide['Review-Slide']) {
      kcReviewMap[id] = [String(slide['Review-Slide']).trim()];
    }
  }
  const kcPath = path.resolve(args.dataDir, 'kc-review.json');
  fs.writeFileSync(kcPath, JSON.stringify(kcReviewMap, null, 2) + '\n', 'utf8');
  console.log(`\n✓ kc-review.json    (${Object.keys(kcReviewMap).length} KC slides)`);
  console.log(`
✓ course.data.json  (${existing.slides.length} slides`
    + (failedIds.size ? `, ${failedIds.size} omitted: ${Array.from(failedIds).join(', ')}` : '')
    + ')');

  console.log('\n' + '─'.repeat(60));
  console.log(`Written: ${written}  |  Skipped: ${skipped}  |  Errors: ${errors}`);
  if (errors > 0) process.exit(1);
}

main().catch((err) => { console.error(err.stack || err.message); process.exit(1); });
