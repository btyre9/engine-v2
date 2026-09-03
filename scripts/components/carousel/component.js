/**
 * carousel component — browser side.
 * Native CSS scroll-snap track (no JS carousel library). Arrow buttons
 * scrollBy() one card-step; dots reflect the nearest-snapped card via a
 * scroll listener that rounds scrollLeft / cardStep.
 *
 * Narration (modality principle): Voiceover-CLICK-<Label> / Voiceover-TAB-<Label>
 * clips arrive as data.audio (built by compile.js). When any card has a clip
 * the carousel gates Next on every card having been shown, plays a card's clip
 * the first time it snaps into view (card 1 when entry narration ends), and
 * the clip that completes the set holds Next until it finishes (I7). With no
 * clips it stays non-gating.
 */
window.ComponentRegistry = window.ComponentRegistry || {};
window.ComponentRegistry['carousel'] = {
  mount: function (container, data, api) {
    var ITEMS = data.items || [];
    var AUDIO = Object.assign({}, (data.audio && data.audio.tab) || {}, (data.audio && data.audio.click) || {});
    var narrated = !!api && ITEMS.some(function (it) { return !!AUDIO[it.id]; });
    var track = container.querySelector('#cr-track');
    var dotsEl = container.querySelector('#cr-dots');
    var prevBtn = container.querySelector('#cr-prev');
    var nextBtn = container.querySelector('#cr-next');
    var visited = {};
    var visitedCount = 0;
    var unlocked = !narrated;

    ITEMS.forEach(function (item, i) {
      var card = document.createElement('div');
      card.className = 'cr-card';
      card.setAttribute('data-index', i);
      card.innerHTML =
        '<h3 class="cr-card-title">' + item.title + '</h3>' +
        '<div class="cr-card-body">' + item.body + '</div>';
      track.appendChild(card);

      var dot = document.createElement('button');
      dot.type = 'button';
      dot.className = 'cr-dot' + (i === 0 ? ' is-active' : '');
      dot.setAttribute('data-index', i);
      dot.setAttribute('aria-label', 'Go to card ' + (i + 1));
      dotsEl.appendChild(dot);
    });

    var cards = track.querySelectorAll('.cr-card');
    var dots = dotsEl.querySelectorAll('.cr-dot');

    function cardStep() {
      if (!cards.length) return 0;
      var style = window.getComputedStyle(track);
      var gap = parseFloat(style.columnGap || style.gap || '0') || 0;
      return cards[0].getBoundingClientRect().width + gap;
    }

    function nearestIndex() {
      var step = cardStep() || 1;
      var idx = Math.round(track.scrollLeft / step);
      return Math.max(0, Math.min(cards.length - 1, idx));
    }

    function setActiveDot(idx) {
      for (var i = 0; i < dots.length; i++) dots[i].classList.toggle('is-active', i === idx);
    }

    function firstVisit(idx) {
      var item = ITEMS[idx];
      if (!item || visited[item.id] || !unlocked) return;
      visited[item.id] = true;
      visitedCount++;
      if (!narrated) return;
      var src = AUDIO[item.id];
      var completes = visitedCount >= ITEMS.length;
      if (src) api.playInteraction(src, item.id, { pauseNarration: true, resumeNarration: false, lockNext: completes });
      api.markInteraction(item.id);
    }

    var scrollTimer = null;
    track.addEventListener('scroll', function () {
      if (scrollTimer) window.clearTimeout(scrollTimer);
      scrollTimer = window.setTimeout(function () {
        var idx = nearestIndex();
        setActiveDot(idx);
        firstVisit(idx);
      }, 60);
    });

    dotsEl.addEventListener('click', function (e) {
      if (!unlocked) return;
      var dot = e.target.closest('.cr-dot');
      if (!dot) return;
      var idx = parseInt(dot.getAttribute('data-index'), 10);
      track.scrollTo({ left: idx * cardStep(), behavior: 'smooth' });
    });

    if (prevBtn) prevBtn.addEventListener('click', function () {
      if (!unlocked) return;
      track.scrollBy({ left: -cardStep(), behavior: 'smooth' });
    });
    if (nextBtn) nextBtn.addEventListener('click', function () {
      if (!unlocked) return;
      track.scrollBy({ left: cardStep(), behavior: 'smooth' });
    });

    if (narrated) {
      container.classList.add('is-locked');
      api.configureInteractions(ITEMS.map(function (it) { return it.id; }), { lockNextUntilComplete: true });
      api.onNarrationEnded(function () {
        unlocked = true;
        container.classList.remove('is-locked');
        firstVisit(0); // card 1 is already on screen
      });
    }
  }
};
