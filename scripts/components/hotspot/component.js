/**
 * hotspot component — browser side.
 * Ported from engine/scripts/templates/hotspot.html's marker/popover
 * interaction and animated callout connector. Gating follows drag-match's
 * sibling pattern — api.configureInteractions() on mount with all labels,
 * api.markInteraction(label) the first time a hotspot is opened, and the
 * stage stays visually locked (pulses off, pointer-events off) until
 * api.onNarrationEnded() fires. Any hotspot is reachable once unlocked.
 *
 * Narration (modality principle): Voiceover-CLICK-<Label> clips arrive as
 * data.audio.click (built by compile.js). A marker's clip plays the first
 * time it is opened; the clip that completes the set holds Next until it
 * finishes (COURSE-RULES I7).
 */
window.ComponentRegistry = window.ComponentRegistry || {};
window.ComponentRegistry['hotspot'] = {
  mount: function (container, data, api) {
    var LABELS = data.labels || [];
    var AUDIO = (data.audio && data.audio.click) || {};
    var stage = container.querySelector('.cmp-hotspot');
    if (!stage) return;

    var hotspots = stage.querySelectorAll('.hs-hotspot');
    var popovers = stage.querySelectorAll('.hs-popover');
    var svgLine = stage.querySelector('#hs-line');
    var svgEnd = stage.querySelector('#hs-line-end');

    var visited = {};
    var visitedCount = 0;
    var unlocked = false;

    function clearConnector() {
      if (svgLine) svgLine.classList.remove('is-drawn');
      if (svgEnd) svgEnd.classList.remove('is-drawn');
    }

    // Draws a red line from the active marker's centre to its popover's near
    // edge, using offset* geometry (stage layout px) so it stays correct
    // under the slide's transform: scale().
    function drawConnector(key) {
      if (!svgLine || !svgEnd) return;
      var marker = stage.querySelector('.hs-hotspot[data-hs="' + key + '"]');
      var popover = stage.querySelector('.hs-popover[data-popover="' + key + '"]');
      if (!marker || !popover) return;
      requestAnimationFrame(function () {
        var mx = marker.offsetLeft, my = marker.offsetTop;
        var side = popover.getAttribute('data-side');
        var px = (side === 'left') ? (popover.offsetLeft + popover.offsetWidth) : popover.offsetLeft;
        var py = popover.offsetTop;
        var len = Math.hypot(px - mx, py - my);
        svgLine.setAttribute('x1', mx); svgLine.setAttribute('y1', my);
        svgLine.setAttribute('x2', px); svgLine.setAttribute('y2', py);
        svgLine.style.setProperty('--len', len);
        svgEnd.setAttribute('cx', px); svgEnd.setAttribute('cy', py);
        clearConnector();
        void svgLine.getBoundingClientRect();
        svgLine.classList.add('is-drawn');
        svgEnd.classList.add('is-drawn');
      });
    }

    function clearActive() {
      hotspots.forEach(function (h) { h.classList.remove('is-active'); });
      popovers.forEach(function (p) {
        p.classList.remove('is-active');
        p.setAttribute('hidden', '');
      });
      clearConnector();
    }

    function setActive(key) {
      hotspots.forEach(function (h) {
        h.classList.toggle('is-active', h.getAttribute('data-hs') === key);
      });
      popovers.forEach(function (p) {
        var on = p.getAttribute('data-popover') === key;
        p.classList.toggle('is-active', on);
        if (on) p.removeAttribute('hidden'); else p.setAttribute('hidden', '');
      });
      drawConnector(key);

      if (!visited[key]) {
        visited[key] = true;
        visitedCount++;
        var marker = stage.querySelector('.hs-hotspot[data-hs="' + key + '"]');
        if (marker) marker.classList.add('visited');
        var src = AUDIO[key];
        var completes = visitedCount >= LABELS.length;
        if (src) api.playInteraction(src, key, { pauseNarration: true, resumeNarration: false, lockNext: completes });
        api.markInteraction(key);
      }
    }

    hotspots.forEach(function (h) {
      h.addEventListener('click', function () {
        if (!unlocked) return;
        var key = h.getAttribute('data-hs');
        if (h.classList.contains('is-active')) clearActive();
        else setActive(key);
      });
    });

    popovers.forEach(function (p) {
      var close = p.querySelector('.hs-popover-close');
      if (close) close.addEventListener('click', function (e) {
        e.stopPropagation();
        clearActive();
      });
    });

    stage.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && unlocked) clearActive();
    });

    // Size the stage to the background image's own aspect ratio, as large as
    // the slot allows, so the figure is shown whole and marker percentages
    // map onto the image rather than onto a cropped fill.
    var bg = stage.querySelector('.hs-bg');
    function fitStage() {
      if (!bg || !bg.naturalWidth || !bg.naturalHeight || bg.style.display === 'none') return;
      var box = container.getBoundingClientRect();
      var scale = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--scale')) || 1;
      var availW = box.width / scale, availH = box.height / scale;
      if (!availW || !availH) return;
      var r = bg.naturalWidth / bg.naturalHeight;
      var w = Math.min(availW, availH * r), h = w / r;
      stage.style.width = Math.round(w) + 'px';
      stage.style.height = Math.round(h) + 'px';
      var active = stage.querySelector('.hs-hotspot.is-active');
      if (active) drawConnector(active.getAttribute('data-hs'));
    }
    if (bg) {
      if (bg.complete && bg.naturalWidth) fitStage(); else bg.addEventListener('load', fitStage);
    }

    window.addEventListener('resize', function () {
      fitStage();
      var active = stage.querySelector('.hs-hotspot.is-active');
      if (active) drawConnector(active.getAttribute('data-hs'));
    });

    function unlockStage() {
      if (unlocked) return;
      unlocked = true;
      stage.classList.remove('is-locked');
    }

    api.onNarrationEnded(unlockStage);
    api.configureInteractions(LABELS, { lockNextUntilComplete: true });
  }
};
