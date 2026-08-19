/**
 * stepper component — browser side.
 * Required-sequence interaction: gates Next until every step has been
 * viewed at least once (not necessarily in order — the learner may jump
 * around via the dot rail or the Previous/Next in-panel nav).
 */
window.ComponentRegistry = window.ComponentRegistry || {};
window.ComponentRegistry['stepper'] = {
  mount: function (container, data, api) {
    var STEPS = data.steps || [];
    var TOTAL = STEPS.length;

    var rail = container.querySelector('#stp-rail');
    var panelNum = container.querySelector('#stp-panel-num');
    var panelTitle = container.querySelector('#stp-panel-title');
    var bulletList = container.querySelector('#stp-bullet-list');
    var prevBtn = container.querySelector('#stp-prev-btn');
    var nextBtn = container.querySelector('#stp-next-btn');

    var visited = {};
    var currentIndex = 0;

    function stepById(id) {
      for (var i = 0; i < STEPS.length; i++) {
        if (STEPS[i].id === id) return STEPS[i];
      }
      return null;
    }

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

    function visit(index) {
      var step = STEPS[index];
      if (!step) return;
      renderDetail(index);
      if (!visited[step.id]) {
        visited[step.id] = true;
        api.markInteraction(step.id);
      }
    }

    if (rail) {
      rail.addEventListener('click', function (e) {
        var dot = e.target.closest('.stp-dot');
        if (!dot) return;
        var n = parseInt(dot.getAttribute('data-step'), 10);
        var idx = STEPS.findIndex ? STEPS.findIndex(function (s) { return s.n === n; })
          : (function () { for (var i = 0; i < STEPS.length; i++) if (STEPS[i].n === n) return i; return -1; }());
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
      visited[STEPS[0].id] = true;
      api.configureInteractions(STEPS.map(function (s) { return s.id; }), { lockNextUntilComplete: true });
      api.markInteraction(STEPS[0].id);
    }
  }
};
