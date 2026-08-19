/**
 * cards component — browser side.
 * Ported from engine/scripts/templates/card-explore.html's click-to-expand
 * interaction. Deliberately non-blocking here: the original template locked
 * Next until every card was visited (intro-VO gated), but per engine-v2 spec
 * this component is purely click-to-explore chrome — it never calls
 * api.lockNext()/api.configureInteractions(). Entrance animation also has no
 * intro-VO lock step to wait on, so tiles animate in on mount.
 */
window.ComponentRegistry = window.ComponentRegistry || {};
window.ComponentRegistry['cards'] = {
  mount: function (container, data, api) {
    var tiles = container.querySelectorAll('.cc-tile');

    function onTileClick(tile) {
      var isActive = tile.classList.contains('is-active');
      tiles.forEach(function (t) {
        t.classList.remove('is-active');
        t.setAttribute('aria-expanded', 'false');
      });
      if (!isActive) {
        tile.classList.add('is-active');
        tile.classList.add('visited');
        tile.setAttribute('aria-expanded', 'true');
      }
    }

    tiles.forEach(function (tile, idx) {
      tile.addEventListener('click', function () { onTileClick(tile); });
      tile.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onTileClick(tile);
        }
      });
      setTimeout(function () { tile.classList.add('is-visible'); }, 120 + idx * 110);
    });
  }
};
