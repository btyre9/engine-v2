/**
 * tabs component — browser side.
 * Visual/gating pattern ported from engine/scripts/templates/tab-panel.html's
 * numbered pill tabs + "visited" checkmark + lock-until-all-visited gating,
 * minus the per-tab audio-clip mechanism (tab-panel.html plays a VO clip per
 * tab via sandbox-play-interaction; there's no equivalent per-item audio
 * field convention in engine-v2 yet, so this just gates on "opened").
 * Tab bar is locked (dimmed, inert) until narration ends, same as
 * tab-panel.html's is-locked class + INTRO-VO-ended unlock.
 */
window.ComponentRegistry = window.ComponentRegistry || {};
window.ComponentRegistry['tabs'] = {
  mount: function (container, data, api) {
    var ITEMS = data.items || [];
    var tabsEl = container.querySelector('#tb-tabs');
    var stageEl = container.querySelector('#tb-stage');
    var visited = {};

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

    function selectTab(id) {
      for (var i = 0; i < tabButtons.length; i++) {
        var on = tabButtons[i].getAttribute('data-id') === id;
        tabButtons[i].classList.toggle('is-active', on);
        tabButtons[i].setAttribute('aria-selected', on ? 'true' : 'false');
      }
      for (var j = 0; j < panels.length; j++) {
        panels[j].classList.toggle('is-active', panels[j].getAttribute('data-id') === id);
      }
      if (!visited[id]) {
        visited[id] = true;
        var tabBtn = tabsEl.querySelector('.tb-tab[data-id="' + id + '"]');
        if (tabBtn) tabBtn.classList.add('visited');
        api.markInteraction(id);
      }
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

    function unlockTabs() {
      tabsEl.classList.remove('is-locked');
    }

    api.configureInteractions(ITEMS.map(function (it) { return it.id; }), { lockNextUntilComplete: true });

    // First tab's content is visible by default (no click needed to see it),
    // so count it as visited immediately — otherwise the learner could never
    // "open" tab 1 (clicking it again is a no-op) and Next would never unlock.
    if (ITEMS.length) {
      visited[ITEMS[0].id] = true;
      var firstBtn = tabsEl.querySelector('.tb-tab[data-id="' + ITEMS[0].id + '"]');
      if (firstBtn) firstBtn.classList.add('visited');
      api.markInteraction(ITEMS[0].id);
    }

    api.onNarrationEnded(unlockTabs);
  }
};
