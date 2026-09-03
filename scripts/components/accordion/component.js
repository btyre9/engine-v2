/**
 * accordion component — browser side.
 * Single-open accordion: clicking a closed header opens it and closes any
 * other open item; clicking the open header collapses it.
 *
 * Narration (modality principle): when the slide carries
 * Voiceover-TAB-<Label> / Voiceover-CLICK-<Label> clips (data.audio, built by
 * compile.js), the accordion becomes a narrated explore: headers are locked
 * until entry narration ends, every item must be opened once before Next
 * unlocks, each item's clip plays on its first open, and the clip that
 * completes the set holds Next until it finishes (COURSE-RULES I7). With no
 * clips it stays the original browse-at-your-own-pace, non-gating accordion.
 */
window.ComponentRegistry = window.ComponentRegistry || {};
window.ComponentRegistry['accordion'] = {
  mount: function (container, data, api) {
    var ITEMS = data.items || [];
    var AUDIO = Object.assign({}, (data.audio && data.audio.tab) || {}, (data.audio && data.audio.click) || {});
    var narrated = !!api && ITEMS.some(function (it) { return !!AUDIO[it.id]; });
    var listEl = container.querySelector('#ac-list');
    var visited = {};
    var visitedCount = 0;

    ITEMS.forEach(function (item, i) {
      var openByDefault = !narrated && i === 0;
      var panel = document.createElement('div');
      panel.className = 'ac-item' + (openByDefault ? ' is-open' : '');
      panel.setAttribute('data-id', item.id);

      var header = document.createElement('button');
      header.type = 'button';
      header.className = 'ac-header';
      header.setAttribute('aria-expanded', openByDefault ? 'true' : 'false');
      header.innerHTML =
        '<span class="ac-number">' + (i + 1) + '</span>' +
        '<span class="ac-label">' + item.title + '</span>' +
        '<span class="ac-chevron" aria-hidden="true">' +
        '<svg viewBox="0 0 16 16" fill="none"><path d="M4 6L8 10L12 6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
        '</span>';

      var bodyWrap = document.createElement('div');
      bodyWrap.className = 'ac-body-wrap';
      var body = document.createElement('div');
      body.className = 'ac-body';
      body.innerHTML = item.body;
      bodyWrap.appendChild(body);

      panel.appendChild(header);
      panel.appendChild(bodyWrap);
      listEl.appendChild(panel);
    });

    var panels = listEl.querySelectorAll('.ac-item');

    function setOpen(panel, open) {
      panel.classList.toggle('is-open', open);
      var header = panel.querySelector('.ac-header');
      var wrap = panel.querySelector('.ac-body-wrap');
      header.setAttribute('aria-expanded', open ? 'true' : 'false');
      wrap.style.maxHeight = open ? wrap.scrollHeight + 'px' : '0px';
    }

    // Initialize max-height for the default-open item once laid out.
    for (var i = 0; i < panels.length; i++) {
      var wrap = panels[i].querySelector('.ac-body-wrap');
      wrap.style.maxHeight = panels[i].classList.contains('is-open') ? wrap.scrollHeight + 'px' : '0px';
    }

    function firstVisit(id) {
      if (visited[id]) return;
      visited[id] = true;
      visitedCount++;
      var panel = listEl.querySelector('.ac-item[data-id="' + id + '"]');
      if (panel) panel.classList.add('visited');
      if (!narrated) return;
      var src = AUDIO[id];
      var completes = visitedCount >= ITEMS.length;
      // Play first so the audio lock is in place before the interaction lock lifts.
      if (src) api.playInteraction(src, id, { pauseNarration: true, resumeNarration: false, lockNext: completes });
      api.markInteraction(id);
    }

    listEl.addEventListener('click', function (e) {
      if (listEl.classList.contains('is-locked')) return;
      var header = e.target.closest('.ac-header');
      if (!header) return;
      var panel = header.closest('.ac-item');
      var willOpen = !panel.classList.contains('is-open');
      for (var j = 0; j < panels.length; j++) {
        if (panels[j] !== panel) setOpen(panels[j], false);
      }
      setOpen(panel, willOpen);
      if (willOpen) firstVisit(panel.getAttribute('data-id'));
    });

    listEl.addEventListener('keydown', function (e) {
      var header = e.target.closest('.ac-header');
      if (!header) return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        header.click();
      }
    });

    if (narrated) {
      listEl.classList.add('is-locked');
      api.configureInteractions(ITEMS.map(function (it) { return it.id; }), { lockNextUntilComplete: true });
      api.onNarrationEnded(function () { listEl.classList.remove('is-locked'); });
    }
  }
};
