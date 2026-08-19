/**
 * carousel component — browser side.
 * Native CSS scroll-snap track (no JS carousel library). Arrow buttons
 * scrollBy() one card-step; dots reflect the nearest-snapped card via a
 * scroll listener that rounds scrollLeft / cardStep. Non-blocking — no
 * Next-gating.
 */
window.ComponentRegistry = window.ComponentRegistry || {};
window.ComponentRegistry['carousel'] = {
  mount: function (container, data) {
    var ITEMS = data.items || [];
    var track = container.querySelector('#cr-track');
    var dotsEl = container.querySelector('#cr-dots');
    var prevBtn = container.querySelector('#cr-prev');
    var nextBtn = container.querySelector('#cr-next');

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

    var scrollTimer = null;
    track.addEventListener('scroll', function () {
      if (scrollTimer) window.clearTimeout(scrollTimer);
      scrollTimer = window.setTimeout(function () { setActiveDot(nearestIndex()); }, 60);
    });

    dotsEl.addEventListener('click', function (e) {
      var dot = e.target.closest('.cr-dot');
      if (!dot) return;
      var idx = parseInt(dot.getAttribute('data-index'), 10);
      track.scrollTo({ left: idx * cardStep(), behavior: 'smooth' });
    });

    if (prevBtn) prevBtn.addEventListener('click', function () {
      track.scrollBy({ left: -cardStep(), behavior: 'smooth' });
    });
    if (nextBtn) nextBtn.addEventListener('click', function () {
      track.scrollBy({ left: cardStep(), behavior: 'smooth' });
    });
  }
};
