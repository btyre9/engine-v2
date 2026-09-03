/**
 * tabs component — browser side.
 * Numbered pill tabs + "visited" checkmark + lock-until-all-visited gating,
 * ported from engine/scripts/templates/tab-panel.html. Tab bar is locked
 * (dimmed, inert) until entry narration ends.
 *
 * Narration (modality principle): Voiceover-TAB-<Label> / Voiceover-CLICK-<Label>
 * clips arrive as data.audio (built by compile.js). Each tab's clip plays on
 * its first visit. Tab 1 is on screen from the start, so its clip plays when
 * the entry narration ends. The clip that completes the set holds Next until
 * it finishes (COURSE-RULES I7).
 */
window.ComponentRegistry = window.ComponentRegistry || {};
window.ComponentRegistry['tabs'] = {
  mount: function (container, data, api) {
    var ITEMS = data.items || [];
    var AUDIO = Object.assign({}, (data.audio && data.audio.tab) || {}, (data.audio && data.audio.click) || {});
    var tabsEl = container.querySelector('#tb-tabs');
    var stageEl = container.querySelector('#tb-stage');
    var visited = {};
    var visitedCount = 0;

    ITEMS.forEach(function (item, i) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'tb-tab' + (i === 0 ? ' is-active' : '');
      btn.setAttribute('data-id', item.id);
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', i === 0 ? 'true' : 'false');
      btn.innerHTML =
        '<span class="tb-tab-number">' + (i + 1) + '</span>' +
        '<span class="tb-tab-label">' + item.title + '</span>' +
        '<span class="tb-tab-check" aria-hidden="true">' +
        '<svg viewBox="0 0 16 16" fill="none"><path d="M3 8.5L6.2 11.8L13 4.5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
        '</span>';
      tabsEl.appendChild(btn);

      var panel = document.createElement('div');
      panel.className = 'tb-panel' + (i === 0 ? ' is-active' : '');
      panel.setAttribute('data-id', item.id);
      panel.setAttribute('role', 'tabpanel');
      panel.innerHTML = item.body;
      stageEl.appendChild(panel);
    });

    var tabButtons = tabsEl.querySelectorAll('.tb-tab');
    var panels = stageEl.querySelectorAll('.tb-panel');

    function narrate(id) {
      var src = AUDIO[id];
      if (!src) return;
      var completes = visitedCount >= ITEMS.length;
      api.playInteraction(src, id, { pauseNarration: true, resumeNarration: false, lockNext: completes });
    }

    function markVisited(id, playClip) {
      if (visited[id]) return;
      visited[id] = true;
      visitedCount++;
      var tabBtn = tabsEl.querySelector('.tb-tab[data-id="' + id + '"]');
      if (tabBtn) tabBtn.classList.add('visited');
      if (playClip) narrate(id);
      api.markInteraction(id);
    }

    function selectTab(id) {
      for (var i = 0; i < tabButtons.length; i++) {
        var on = tabButtons[i].getAttribute('data-id') === id;
        tabButtons[i].classList.toggle('is-active', on);
        tabButtons[i].setAttribute('aria-selected', on ? 'true' : 'false');
      }
      for (var j = 0; j < panels.length; j++) {
        panels[j].classList.toggle('is-active', panels[j].getAttribute('data-id') === id);
      }
      markVisited(id, true);
    }

    tabsEl.addEventListener('click', function (e) {
      if (tabsEl.classList.contains('is-locked')) return;
      var btn = e.target.closest('.tb-tab');
      if (!btn) return;
      selectTab(btn.getAttribute('data-id'));
    });

    tabsEl.addEventListener('keydown', function (e) {
      if (tabsEl.classList.contains('is-locked')) return;
      var btn = e.target.closest('.tb-tab');
      if (!btn) return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        selectTab(btn.getAttribute('data-id'));
        return;
      }
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      e.preventDefault();
      var list = Array.prototype.slice.call(tabButtons);
      var idx = list.indexOf(btn);
      var next = (e.key === 'ArrowRight')
        ? (idx + 1) % list.length
        : (idx - 1 + list.length) % list.length;
      list[next].focus();
    });

    api.configureInteractions(ITEMS.map(function (it) { return it.id; }), { lockNextUntilComplete: true });

    // Tab 1's content is visible from the start (no click needed to see it),
    // so it counts as visited immediately — otherwise the learner could never
    // "open" it and Next would never unlock. Its clip waits for narration end.
    if (ITEMS.length) markVisited(ITEMS[0].id, false);

    api.onNarrationEnded(function () {
      tabsEl.classList.remove('is-locked');
      if (ITEMS.length) narrate(ITEMS[0].id);
    });
  }
};
