/**
 * stepper component — browser side.
 * Required-sequence interaction: gates Next until every step has been
 * viewed at least once (not necessarily in order — the learner may jump
 * around via the dot rail or the Previous/Next in-panel nav).
 *
 * Narration (modality principle): Voiceover-STEP-<N> clips arrive as
 * data.audio.step (built by compile.js). A step's clip plays the first time
 * it is shown; step 1 is on screen from the start, so its clip plays when the
 * entry narration ends. The clip that completes the set holds Next until it
 * finishes (COURSE-RULES I7).
 */
window.ComponentRegistry = window.ComponentRegistry || {};
window.ComponentRegistry['stepper'] = {
  mount: function (container, data, api) {
    var STEPS = data.steps || [];
    var TOTAL = STEPS.length;
    var AUDIO = (data.audio && data.audio.step) || {};

    var rail = container.querySelector('#stp-rail');
    var panelNum = container.querySelector('#stp-panel-num');
    var panelTitle = container.querySelector('#stp-panel-title');
    var bulletList = container.querySelector('#stp-bullet-list');
    var prevBtn = container.querySelector('#stp-prev-btn');
    var nextBtn = container.querySelector('#stp-next-btn');

    var visited = {};
    var visitedCount = 0;
    var currentIndex = 0;

    function renderDetail(index) {
      var step = STEPS[index];
      if (!step) return;
      currentIndex = index;
      if (panelNum) panelNum.textContent = 'STEP ' + (step.n < 10 ? '0' + step.n : step.n);
      if (panelTitle) panelTitle.textContent = step.title;
      if (bulletList) {
        bulletList.innerHTML = '';
        step.bullets.forEach(function (b) {
          var li = document.createElement('li');
          li.innerHTML = '<span class="stp-bullet-dot" aria-hidden="true"></span><span>' +
            b.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;') + '</span>';
          bulletList.appendChild(li);
        });
      }
      container.querySelectorAll('.stp-dot').forEach(function (dot) {
        var n = parseInt(dot.getAttribute('data-step'), 10);
        dot.classList.toggle('is-current', n === step.n);
        dot.classList.toggle('is-visited', !!visited['step-' + n]);
        dot.setAttribute('aria-selected', n === step.n ? 'true' : 'false');
      });
      if (prevBtn) prevBtn.disabled = index === 0;
      if (nextBtn) nextBtn.disabled = index === STEPS.length - 1;
    }

    function narrate(step) {
      var src = AUDIO[String(step.n)];
      if (!src) return;
      var completes = visitedCount >= TOTAL;
      api.playInteraction(src, step.id, { pauseNarration: true, resumeNarration: false, lockNext: completes });
    }

    function markVisited(step, playClip) {
      if (visited[step.id]) return;
      visited[step.id] = true;
      visitedCount++;
      if (playClip) narrate(step);
      api.markInteraction(step.id);
    }

    function visit(index) {
      var step = STEPS[index];
      if (!step) return;
      renderDetail(index);
      markVisited(step, true);
    }

    if (rail) {
      rail.addEventListener('click', function (e) {
        var dot = e.target.closest('.stp-dot');
        if (!dot) return;
        var n = parseInt(dot.getAttribute('data-step'), 10);
        var idx = -1;
        for (var i = 0; i < STEPS.length; i++) if (STEPS[i].n === n) { idx = i; break; }
        if (idx >= 0) visit(idx);
      });
    }

    if (prevBtn) {
      prevBtn.addEventListener('click', function () {
        if (currentIndex > 0) visit(currentIndex - 1);
      });
    }
    if (nextBtn) {
      nextBtn.addEventListener('click', function () {
        if (currentIndex < STEPS.length - 1) visit(currentIndex + 1);
      });
    }

    if (TOTAL) {
      renderDetail(0);
      api.configureInteractions(STEPS.map(function (s) { return s.id; }), { lockNextUntilComplete: true });
      markVisited(STEPS[0], false);          // step 1 is on screen already
      api.onNarrationEnded(function () { narrate(STEPS[0]); });
    }
  }
};
