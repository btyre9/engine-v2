/**
 * figure-gallery component — browser side.
 * A grid of figure tiles and an in-slot viewer. Opening a tile (or stepping
 * to it with Previous / Next) shows the figure large with its caption, marks
 * it visited and plays its Voiceover-CLICK-<Label> clip the first time
 * (data.audio.click, built by compile.js). Every figure must be opened before
 * Next unlocks (checklist gating, like hotspot); the clip that completes the
 * set holds Next until it finishes (COURSE-RULES I7). Tiles are locked until
 * the entry narration ends.
 */
window.ComponentRegistry = window.ComponentRegistry || {};
window.ComponentRegistry['figure-gallery'] = {
  mount: function (container, data, api) {
    var LABELS = data.labels || [];
    var ITEMS = data.items || [];
    var AUDIO = (data.audio && data.audio.click) || {};
    var root = container.querySelector('.cmp-figure-gallery');
    if (!root) return;
    var tiles = root.querySelectorAll('.fg-tile');
    var viewer = root.querySelector('.fg-viewer');
    var vImg = root.querySelector('.fg-viewer-img');
    var vEyebrow = root.querySelector('.fg-viewer-eyebrow');
    var vTitle = root.querySelector('.fg-viewer-title');
    var vBody = root.querySelector('.fg-viewer-body');
    var visited = {};
    var visitedCount = 0;
    var current = -1;
    var unlocked = false;

    function show(index) {
      if (!unlocked || !ITEMS.length) return;
      current = (index + ITEMS.length) % ITEMS.length;
      var it = ITEMS[current];
      vImg.src = it.src;
      vImg.alt = it.title;
      vEyebrow.textContent = it.num + ' · ' + String(ITEMS.length).padStart(2, '0');
      vTitle.textContent = it.title;
      vBody.innerHTML = it.body || '';
      viewer.removeAttribute('hidden');
      root.classList.add('is-viewing');
      tiles.forEach(function (t, i) { t.classList.toggle('is-active', i === current); });

      if (!visited[it.label]) {
        visited[it.label] = true;
        visitedCount++;
        if (tiles[current]) tiles[current].classList.add('visited');
        var src = AUDIO[it.label];
        var completes = visitedCount >= LABELS.length;
        if (src) api.playInteraction(src, it.label, { pauseNarration: true, resumeNarration: false, lockNext: completes });
        api.markInteraction(it.label);
      }
    }

    function close() {
      viewer.setAttribute('hidden', '');
      root.classList.remove('is-viewing');
      tiles.forEach(function (t) { t.classList.remove('is-active'); });
      if (current >= 0 && tiles[current]) tiles[current].focus();
    }

    tiles.forEach(function (t, i) {
      t.addEventListener('click', function () { show(i); });
    });
    root.querySelectorAll('[data-fg-nav]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var dir = btn.getAttribute('data-fg-nav');
        if (dir === 'close') close();
        else show(current + (dir === 'next' ? 1 : -1));
      });
    });
    root.addEventListener('keydown', function (e) {
      if (viewer.hasAttribute('hidden')) return;
      if (e.key === 'Escape') close();
      else if (e.key === 'ArrowRight') show(current + 1);
      else if (e.key === 'ArrowLeft') show(current - 1);
    });

    api.onNarrationEnded(function () {
      if (unlocked) return;
      unlocked = true;
      root.classList.remove('is-locked');
    });
    api.configureInteractions(LABELS, { lockNextUntilComplete: true });
  }
};
