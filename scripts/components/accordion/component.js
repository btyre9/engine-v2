/**
 * accordion component — browser side.
 * Single-open accordion: clicking a closed header opens it and closes any
 * other open item; clicking the open header collapses it. Non-blocking —
 * browse-at-your-own-pace, no Next-gating (no api.configureInteractions /
 * api.markInteraction calls at all).
 */
window.ComponentRegistry = window.ComponentRegistry || {};
window.ComponentRegistry['accordion'] = {
  mount: function (container, data) {
    var ITEMS = data.items || [];
    var listEl = container.querySelector('#ac-list');

    ITEMS.forEach(function (item, i) {
      var panel = document.createElement('div');
      panel.className = 'ac-item' + (i === 0 ? ' is-open' : '');
      panel.setAttribute('data-id', item.id);

      var header = document.createElement('button');
      header.type = 'button';
      header.className = 'ac-header';
      header.setAttribute('aria-expanded', i === 0 ? 'true' : 'false');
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

    listEl.addEventListener('click', function (e) {
      var header = e.target.closest('.ac-header');
      if (!header) return;
      var panel = header.closest('.ac-item');
      var willOpen = !panel.classList.contains('is-open');
      for (var j = 0; j < panels.length; j++) {
        if (panels[j] !== panel) setOpen(panels[j], false);
      }
      setOpen(panel, willOpen);
    });

    listEl.addEventListener('keydown', function (e) {
      var header = e.target.closest('.ac-header');
      if (!header) return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        header.click();
      }
    });
  }
};
