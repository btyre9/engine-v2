/**
 * drag-match component — browser side.
 * Ported from engine/scripts/templates/drag-match.html's interaction logic.
 * Behavior change vs. the original: narration-gating uses
 * SandboxAPI.onNarrationEnded() (the real "player-play-state" reply) instead
 * of the dead "player-intro-state" listener + CourseRuntime polling fallback
 * the original template carried.
 */
window.ComponentRegistry = window.ComponentRegistry || {};
window.ComponentRegistry['drag-match'] = {
  mount: function (container, data, api) {
    var MATCH_DATA = data.pairs || [];
    var TOTAL_PAIRS = MATCH_DATA.length;

    var pool = container.querySelector('#dm-items-pool');
    var tgtList = container.querySelector('#dm-targets-list');
    var zone = container.querySelector('#dm-zone');
    var fill = container.querySelector('#dm-progress-fill');
    var label = container.querySelector('#dm-progress-label');

    function shuffle(arr) {
      var a = arr.slice();
      for (var i = a.length - 1; i > 0; i--) {
        var j = Math.floor(Math.random() * (i + 1));
        var t = a[i]; a[i] = a[j]; a[j] = t;
      }
      return a;
    }

    shuffle(MATCH_DATA).forEach(function (pair) {
      var el = document.createElement('div');
      el.className = 'dm-item';
      el.setAttribute('draggable', 'true');
      el.setAttribute('data-id', pair.id);
      el.setAttribute('role', 'listitem');
      el.setAttribute('tabindex', '0');
      el.setAttribute('aria-label', pair.item + ' — drag to match');
      el.innerHTML =
        '<div class="dm-handle" aria-hidden="true"><span></span><span></span><span></span></div>' +
        '<span class="dm-item-label">' + pair.item + '</span>';
      pool.appendChild(el);
    });

    MATCH_DATA.forEach(function (pair) {
      var el = document.createElement('div');
      el.className = 'dm-target';
      el.setAttribute('data-id', pair.id);
      el.setAttribute('role', 'listitem');
      el.setAttribute('aria-label', 'Drop target: ' + pair.target);
      el.innerHTML =
        '<div class="dm-drop-slot"><span class="dm-drop-hint">Drop here</span>' +
        '<div class="dm-answer-chip"><span class="dm-check-mark">✓</span><span class="dm-answer-text"></span></div></div>' +
        '<p class="dm-target-definition">' + pair.target + '</p>';
      tgtList.appendChild(el);
    });

    var matchedCount = 0;
    var dragId = null;
    var matchLocked = true;

    function updateProgress() {
      var pct = TOTAL_PAIRS ? (matchedCount / TOTAL_PAIRS) * 100 : 0;
      if (fill) {
        fill.style.width = pct + '%';
        if (matchedCount === TOTAL_PAIRS) fill.classList.add('is-complete');
      }
      if (label) label.textContent = matchedCount + ' of ' + TOTAL_PAIRS + ' matched';
    }

    function handleCorrect(droppedId, tgt) {
      var pair = MATCH_DATA.filter(function (p) { return p.id === droppedId; })[0];
      var chipText = tgt.querySelector('.dm-answer-text');
      if (chipText && pair) chipText.textContent = pair.item;
      tgt.classList.add('is-correct');
      var srcItem = pool.querySelector('[data-id="' + droppedId + '"]');
      if (srcItem) srcItem.classList.add('is-placed');
      matchedCount++;
      updateProgress();
      api.markInteraction(droppedId);
    }

    function handleWrong(tgt) {
      tgt.classList.add('is-wrong');
      setTimeout(function () { tgt.classList.remove('is-wrong'); }, 420);
    }

    pool.addEventListener('dragstart', function (e) {
      if (matchLocked) { e.preventDefault(); return; }
      var item = e.target.closest('.dm-item');
      if (!item) return;
      dragId = item.getAttribute('data-id');
      item.classList.add('is-dragging');
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', dragId);
    });
    pool.addEventListener('dragend', function (e) {
      var item = e.target.closest('.dm-item');
      if (item) item.classList.remove('is-dragging');
      dragId = null;
    });
    tgtList.addEventListener('dragover', function (e) {
      if (matchLocked) return;
      e.preventDefault();
      var tgt = e.target.closest('.dm-target');
      if (tgt && !tgt.classList.contains('is-correct')) tgt.classList.add('is-over');
    });
    tgtList.addEventListener('dragleave', function (e) {
      var tgt = e.target.closest('.dm-target');
      if (tgt) tgt.classList.remove('is-over');
    });
    tgtList.addEventListener('drop', function (e) {
      if (matchLocked) { e.preventDefault(); return; }
      e.preventDefault();
      var tgt = e.target.closest('.dm-target');
      if (!tgt || tgt.classList.contains('is-correct')) return;
      tgt.classList.remove('is-over');
      var droppedId = e.dataTransfer.getData('text/plain') || dragId;
      var targetId = tgt.getAttribute('data-id');
      if (droppedId === targetId) handleCorrect(droppedId, tgt);
      else handleWrong(tgt);
    });

    var selectedItemId = null;
    pool.addEventListener('keydown', function (e) {
      if (matchLocked) return;
      var item = e.target.closest('.dm-item');
      if (!item || item.classList.contains('is-placed')) return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        var already = item.classList.contains('kb-selected');
        container.querySelectorAll('.dm-item.kb-selected').forEach(function (el) {
          el.classList.remove('kb-selected'); el.style.outline = '';
        });
        if (!already) {
          selectedItemId = item.getAttribute('data-id');
          item.classList.add('kb-selected');
          item.style.outline = '2px solid var(--pds-accent)';
          item.style.outlineOffset = '2px';
        } else selectedItemId = null;
      }
    });
    tgtList.addEventListener('keydown', function (e) {
      if (matchLocked || !selectedItemId) return;
      var tgt = e.target.closest('.dm-target');
      if (!tgt || tgt.classList.contains('is-correct')) return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        var targetId = tgt.getAttribute('data-id');
        var srcItem = pool.querySelector('[data-id="' + selectedItemId + '"]');
        if (selectedItemId === targetId) handleCorrect(selectedItemId, tgt);
        else handleWrong(tgt);
        if (srcItem) { srcItem.classList.remove('kb-selected'); srcItem.style.outline = ''; }
        selectedItemId = null;
      }
    });

    function unlockZone() {
      if (!zone) return;
      matchLocked = false;
      zone.classList.remove('is-locked');
      container.querySelectorAll('.dm-item').forEach(function (el, i) {
        el.style.transform = 'translateX(-18px)';
        el.style.transition = 'transform 0.4s ease, border-color 0.2s, background 0.2s, box-shadow 0.2s';
        setTimeout(function () { el.style.transform = ''; }, i * 70);
      });
      container.querySelectorAll('.dm-target').forEach(function (el, i) {
        el.style.transform = 'translateX(18px)';
        el.style.transition = 'transform 0.4s ease, border-color 0.18s, background 0.18s, box-shadow 0.18s';
        setTimeout(function () { el.style.transform = ''; }, i * 70);
      });
    }

    updateProgress();
    api.onNarrationEnded(unlockZone);
    api.configureInteractions(MATCH_DATA.map(function (p) { return p.id; }), { lockNextUntilComplete: true });
  }
};
