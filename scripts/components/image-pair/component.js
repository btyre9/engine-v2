/**
 * image-pair component — browser side.
 * Two figure panels side by side. Selecting a panel highlights it, marks it
 * visited and plays its Voiceover-CLICK-<Label> clip the first time
 * (data.audio.click, built by compile.js); the clip that completes the pair
 * holds Next until it finishes (COURSE-RULES I7). Panels are locked until the
 * entry narration ends (api.onNarrationEnded). With no clips at all the pair
 * is browse-only and never gates Next — same rule as accordion / cards.
 */
window.ComponentRegistry = window.ComponentRegistry || {};
window.ComponentRegistry['image-pair'] = {
  mount: function (container, data, api) {
    var LABELS = data.labels || [];
    var AUDIO = (data.audio && data.audio.click) || {};
    var root = container.querySelector('.cmp-image-pair');
    if (!root) return;
    var panels = root.querySelectorAll('.ip-panel');
    var narrated = LABELS.some(function (l) { return !!AUDIO[l]; });
    var visited = {};
    var visitedCount = 0;
    var unlocked = false;

    function select(panel) {
      if (!unlocked) return;
      var key = panel.getAttribute('data-ip');
      var wasActive = panel.classList.contains('is-active');
      panels.forEach(function (p) {
        var on = p === panel && !wasActive;
        p.classList.toggle('is-active', on);
        p.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      if (wasActive || visited[key]) return;
      visited[key] = true;
      visitedCount++;
      panel.classList.add('visited');
      var src = AUDIO[key];
      var completes = visitedCount >= LABELS.length;
      if (src) api.playInteraction(src, key, { pauseNarration: true, resumeNarration: false, lockNext: completes });
      if (narrated) api.markInteraction(key);
    }

    panels.forEach(function (p) {
      p.addEventListener('click', function () { select(p); });
      p.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select(p); }
      });
    });

    api.onNarrationEnded(function () {
      if (unlocked) return;
      unlocked = true;
      root.classList.remove('is-locked');
    });
    if (narrated) api.configureInteractions(LABELS, { lockNextUntilComplete: true });
  }
};
