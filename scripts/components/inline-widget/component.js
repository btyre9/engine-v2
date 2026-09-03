/**
 * inline-widget — browser side.
 * The fragment animates itself through CSS; this wires the player and fits
 * the stage:
 *   - stage locked (label clicks swallowed) until entry narration ends,
 *   - api.configureInteractions(gate) on mount,
 *   - api.markInteraction(id) the first time each gated radio is selected,
 *   - the *-stage element is positioned in the right-hand region of the
 *     figure at the SVG's own aspect ratio, so the fragment's absolutely
 *     positioned overlays (screen-flash layers) keep lining up with the art.
 * A gated radio that is already checked when the stage unlocks is credited
 * then — its state is on screen, and no change event will ever fire for it.
 *
 * Narration (modality principle): Option-Labels maps radio ids to storyboard
 * labels (shp-hf=HandToFoot); Voiceover-CLICK-<Label> clips arrive as
 * data.audio.click. An option's clip plays the first time it is selected; the
 * clip that completes the gate holds Next until it finishes (I7).
 */
window.ComponentRegistry = window.ComponentRegistry || {};
window.ComponentRegistry['inline-widget'] = {
  mount: function (container, data, api) {
    var root = container.querySelector('.cmp-widget');
    if (!root) return;
    var GATE = data.gate || [];
    var OPTION_LABELS = data.optionLabels || {};
    var AUDIO = (data.audio && data.audio.click) || {};
    var seen = {};
    var seenCount = 0;
    var unlocked = false;

    // ── stage fit ────────────────────────────────────────────────────────
    var fig = root.querySelector('figure');
    var stage = null;
    if (fig) {
      Array.prototype.forEach.call(fig.children, function (c) {
        if (!stage && /(^|\s)[\w-]+-stage(\s|$)/.test(c.className || '')) stage = c;
      });
    }
    function fitStage() {
      if (!fig || !stage) return;
      var svg = stage.querySelector('svg');
      var vb = svg && svg.viewBox && svg.viewBox.baseVal;
      if (!vb || !vb.width || !vb.height) return;
      var ratio = vb.width / vb.height;
      var W = fig.clientWidth, H = fig.clientHeight;
      if (!W || !H) return;
      var leftFrac = parseFloat(getComputedStyle(root).getPropertyValue('--widget-left')) || 36;
      var rx = Math.round(W * leftFrac / 100) + 40, rw = W - rx, rh = H, pad = 32;
      var w = Math.min(rw, (rh - pad) * ratio + pad);
      var h = (w - pad) / ratio + pad;
      stage.style.position = 'absolute';
      stage.style.left = Math.round(rx + (rw - w) / 2) + 'px';
      stage.style.top = Math.round((rh - h) / 2) + 'px';
      stage.style.right = 'auto'; stage.style.bottom = 'auto';
      stage.style.width = Math.round(w) + 'px';
      stage.style.height = Math.round(h) + 'px';
    }
    fitStage();
    window.addEventListener('resize', fitStage);
    requestAnimationFrame(function () { requestAnimationFrame(fitStage); });

    // ── gating + narration ───────────────────────────────────────────────
    function credit(id) {
      if (seen[id] || GATE.indexOf(id) === -1) return;
      seen[id] = true;
      seenCount++;
      var lab = root.querySelector('label[for="' + id + '"]');
      if (lab) lab.classList.add('visited');
      var label = OPTION_LABELS[id] || id;
      var src = AUDIO[label];
      var completes = seenCount >= GATE.length;
      if (src) api.playInteraction(src, label, { pauseNarration: true, resumeNarration: false, lockNext: completes });
      api.markInteraction(id);
    }

    root.addEventListener('change', function (e) {
      var t = e.target;
      if (!t || t.type !== 'radio' || !unlocked) return;
      credit(t.id);
    });

    // While locked, swallow label clicks so the CSS state cannot change
    // before the narration has set the scene (COURSE-RULES I1).
    root.addEventListener('click', function (e) {
      if (!unlocked && e.target.closest('label')) { e.preventDefault(); e.stopPropagation(); }
    }, true);

    function unlock() {
      if (unlocked) return;
      unlocked = true;
      root.classList.remove('is-widget-locked');
      GATE.forEach(function (id) {
        var r = root.querySelector('#' + id);
        if (r && r.checked) credit(id);
      });
    }

    api.onNarrationEnded(unlock);
    api.configureInteractions(GATE, { lockNextUntilComplete: true });
  }
};
