/**
 * sandbox-api.js
 * Shared postMessage shim every compiled engine-v2 slide loads once. Wraps the
 * existing sandbox-* protocol runtime.js already understands (see
 * engine/course/runtime.js:2198-2358 — unchanged, generic, keyed only on
 * message type, never on slide/template identity). Components call these
 * methods instead of posting raw messages by hand.
 *
 * Correction vs. the old inline template shims: some pre-existing templates
 * (e.g. scripts/templates/drag-match.html) listen for a "player-intro-state"
 * message that runtime.js never actually sends — dead code, papered over by a
 * polling fallback. The real reply to "sandbox-request-narration" is
 * "player-play-state" ({playing, state, ended}). onNarrationEnded() below
 * uses the real message.
 */
(function (global) {
  'use strict';

  function post(msg) {
    try { window.parent.postMessage(msg, '*'); } catch (_) { /* no parent (opened standalone) */ }
  }

  var narrationEndedCallbacks = [];
  var narrationIsDone = false;

  window.addEventListener('message', function (e) {
    if (!e.data || typeof e.data.type !== 'string') return;
    if (e.data.type === 'player-play-state' && e.data.ended) {
      narrationIsDone = true;
      var cbs = narrationEndedCallbacks;
      narrationEndedCallbacks = [];
      cbs.forEach(function (cb) { try { cb(); } catch (_) {} });
    }
  });

  var SandboxAPI = {
    lockNext: function () {
      post({ type: 'sandbox-lock-next' });
    },
    unlockNext: function () {
      post({ type: 'sandbox-unlock-next' });
    },
    // ids: array of interaction ids that must each be markInteraction()'d
    // before Next unlocks. opts.lockNextUntilComplete defaults true.
    configureInteractions: function (ids, opts) {
      opts = opts || {};
      post({
        type: 'sandbox-configure-interactions',
        requiredIds: ids || [],
        lockNextUntilComplete: opts.lockNextUntilComplete !== false,
      });
    },
    markInteraction: function (id) {
      post({ type: 'sandbox-mark-interaction', id: id });
    },
    // Routes a clip through the player's shared interaction-audio channel.
    // opts: { start, end, pauseNarration, resumeNarration, lockNext, volume,
    // playbackRate, onEnded }. onEnded fires on the matching
    // "player-interaction-ended" reply (matched by id).
    playInteraction: function (src, id, opts) {
      opts = opts || {};
      if (opts.onEnded) {
        var handler = function (e) {
          if (e.data && e.data.type === 'player-interaction-ended' && e.data.id === id) {
            window.removeEventListener('message', handler);
            opts.onEnded();
          }
        };
        window.addEventListener('message', handler);
      }
      post({
        type: 'sandbox-play-interaction',
        src: src, id: id,
        start: opts.start, end: opts.end,
        pauseNarration: opts.pauseNarration, resumeNarration: opts.resumeNarration,
        lockNext: opts.lockNext, volume: opts.volume, playbackRate: opts.playbackRate,
      });
    },
    swapAudio: function (src) {
      post({ type: 'sandbox-swap-audio', src: src });
    },
    stopNarration: function () {
      post({ type: 'sandbox-stop-narration' });
    },
    // Final-quiz only — { correct: boolean }.
    next: function (correct) {
      post({ type: 'sandbox-next', correct: !!correct });
    },
    goto: function (slideId) {
      post({ type: 'sandbox-goto', slideId: slideId });
    },
    // cb() fires once, either immediately (narration already ended or absent)
    // or on the next "player-play-state" reply with ended:true.
    onNarrationEnded: function (cb) {
      if (narrationIsDone) { cb(); return; }
      narrationEndedCallbacks.push(cb);
    },
    // Ask the player whether narration is still pending. Safe to call
    // multiple times; the player always replies fresh.
    requestNarrationState: function () {
      post({ type: 'sandbox-request-narration' });
    },
  };

  global.SandboxAPI = SandboxAPI;
  // Kick off a narration-state check immediately so onNarrationEnded()
  // resolves correctly even for a slide with no narration at all (the
  // player replies ended:true right away when state.audio is absent).
  SandboxAPI.requestNarrationState();
}(window));
