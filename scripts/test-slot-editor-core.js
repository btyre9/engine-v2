#!/usr/bin/env node
'use strict';
// Round-trip test for course/assets/js/slot-editor-core.js against a real
// storyboard: for every layout slide, read the slot-1 state, write it back,
// and check the set of Slot-1-* + per-item Voiceover-* lines is unchanged.
//   node scripts/test-slot-editor-core.js [storyboard/course.md]
const fs = require('fs');
const path = require('path');
const core = require('../course/assets/js/slot-editor-core.js');
const { loadComponentRegistry } = require('./lib/component-registry');

const file = process.argv[2] || 'storyboard/course.md';
const text = fs.readFileSync(file, 'utf8');
const registry = loadComponentRegistry(path.join('scripts', 'components'));
const ids = Array.from(text.matchAll(/^Slide-ID:\s*(\S+)/gm)).map(m => m[1]);
let fail = 0, checked = 0;

for (const id of ids) {
  const fields = core.slideFields(text, id);
  const comp = fields['Slot-1-Component'];
  if (!comp || !registry[comp]) continue;
  const model = core.componentModel(registry[comp].manifest);
  const state = core.readState(fields, model, 1);
  const entries = core.writeState(state, model, 1);
  const before = Object.keys(fields).filter(k => /^Slot-1-(?!Component)|^Voiceover-(CLICK|TAB|STEP)-/.test(k))
    .map(k => `${k}: ${fields[k]}`).sort();
  const after = entries.map(([k, v]) => `${k}: ${v}`).sort();
  checked++;
  // TAB clips are read back as CLICK (the runtime treats them alike) — normalise.
  const norm = a => a.map(s => s.replace(/^Voiceover-TAB-/, 'Voiceover-CLICK-'));
  const b = norm(before), a = norm(after);
  if (JSON.stringify(a) !== JSON.stringify(b)) {
    fail++;
    console.log(`✖ ${id} (${comp})`);
    b.filter(x => !a.includes(x)).forEach(x => console.log('   lost:  ' + x.slice(0, 100)));
    a.filter(x => !b.includes(x)).forEach(x => console.log('   added: ' + x.slice(0, 100)));
  } else {
    // and the rewritten text must still read back to the same state
    const text2 = core.replaceSlotLines(text, id, 1, entries);
    const fields2 = core.slideFields(text2, id);
    const same = JSON.stringify(core.readState(fields2, model, 1)) === JSON.stringify(state);
    const otherKept = Object.keys(fields).filter(k => !/^Slot-1-|^Voiceover-(CLICK|TAB|STEP)-/.test(k)).every(k => fields2[k] === fields[k]);
    if (!same || !otherKept) { fail++; console.log(`✖ ${id} (${comp}) replaceSlotLines changed the block`); }
    else console.log(`✓ ${id.padEnd(6)} ${comp.padEnd(15)} ${state.items.length} item(s), ${Object.values(state.numbered).reduce((a, r) => a + r.length, 0)} row(s), ${entries.length} line(s)`);
  }
}
console.log(`\n${checked} slide(s) checked, ${fail} failure(s)`);
process.exit(fail ? 1 : 0);
