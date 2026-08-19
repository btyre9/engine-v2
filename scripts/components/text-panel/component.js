/**
 * text-panel component — browser side.
 * Purely static rich-text content (paragraphs, bullets, optional callout).
 * No gating — the slide's Next unlocks on narration ending, handled by the
 * player. mount() has nothing to wire up, but still follows the standard
 * ComponentRegistry contract so the compiler's generic mount-call generation
 * works unchanged.
 */
window.ComponentRegistry = window.ComponentRegistry || {};
window.ComponentRegistry['text-panel'] = {
  mount: function (container, data, api) {
    // No client-side behavior needed — content is fully rendered server-side
    // by build.js. Intentionally a no-op.
  }
};
