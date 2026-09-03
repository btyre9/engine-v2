/**
 * cards component — browser side.
 * Click-to-expand tiles ported from engine/scripts/templates/card-explore.html.
 *
 * Narration (modality principle): Voiceover-CLICK-<Label> clips arrive as
 * data.audio.click (built by compile.js). When any card has a clip the grid is
 * locked until entry narration ends, every card must be opened once before
 * Next unlocks, each clip plays on the card's first open, and the clip that
 * completes the set holds Next until it finishes (COURSE-RULES I7). With no
 * clips the cards stay pure click-to-explore chrome with no gating.
 */
window.ComponentRegistry = window.ComponentRegistry || {};
window.ComponentRegistry['cards'] = {
  mount: function (container, data, api) {
    var tiles = container.querySelectorAll('.cc-tile');
    var LABELS = data.labels || [];
    var AUDIO = (data.audio && data.audio.click) || {};
    var narrated = !!api && LABELS.some(function (l) { return !!AUDIO[l]; });
    var grid = tiles.length ? tiles[0].parentElement : null;
    var visited = {};
    var visitedCount = 0;

    function firstVisit(label) {
      if (visited[label]) return;
      visited[label] = true;
      visitedCount++;
      if (!narrated) return;
      var src = AUDIO[label];
      var completes = visitedCount >= LABELS.length;
      if (src) api.playInteraction(src, label, { pauseNarration: true, resumeNarration: false, lockNext: completes });
      api.markInteraction(label);
    }

    function onTileClick(tile) {
      if (narrated && grid && grid.classList.contains('is-locked')) return;
      var isActive = tile.classList.contains('is-active');
      tiles.forEach(function (t) {
        t.classList.remove('is-active');
        t.setAttribute('aria-expanded', 'false');
      });
      if (!isActive) {
        tile.classList.add('is-active');
        tile.classList.add('visited');
        tile.setAttribute('aria-expanded', 'true');
        firstVisit(tile.getAttribute('data-card'));
      }
    }

    tiles.forEach(function (tile, idx) {
      tile.addEventListener('click', function () { onTileClick(tile); });
      tile.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onTileClick(tile);
        }
      });
      setTimeout(function () { tile.classList.add('is-visible'); }, 120 + idx * 110);
    });

    if (narrated) {
      if (grid) grid.classList.add('is-locked');
      api.configureInteractions(LABELS, { lockNextUntilComplete: true });
      api.onNarrationEnded(function () { if (grid) grid.classList.remove('is-locked'); });
    }
  }
};
