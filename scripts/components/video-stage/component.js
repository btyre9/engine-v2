/**
 * video-stage component — browser side.
 * Ported from engine/scripts/templates/video-scenario.html's video-area +
 * pause-point MC overlay + start-CTA logic, simplified to a single clip
 * (no dual A/B clips, no numbered multi-clip chain).
 *
 * Plumbing changes vs. the original:
 *  - Intro-narration gate: the original listened for "player-play-state" /
 *    posted "sandbox-request-narration" directly and tracked a `narrating`
 *    flag so the video could yield if narration was replayed mid-slide. Here
 *    we use the simpler, real api.onNarrationEnded(cb) — the CTA starts
 *    locked (matching the static `.is-locked` class build.js emits) and
 *    unlocks once narration finishes (or immediately, if there's none).
 *  - Feedback audio: skipped entirely — no authored feedback-audio field
 *    convention in engine-v2 yet. Only the feedbackCorrect/feedbackIncorrect
 *    TEXT fields are shown.
 *  - Completion/gating: the original called `sandbox-unlock-next`
 *    unconditionally once every question was answered. Here we instead call
 *    api.configureInteractions() on mount with one id per pause question
 *    (empty array if there are none, in which case Next is governed purely by
 *    narration-ending, same as a non-interactive video) and
 *    api.markInteraction(id) the moment a question is SUBMITTED — correct or
 *    incorrect both count as "handled", matching a scenario-reflection
 *    pattern rather than a graded quiz.
 *  - Closed captions: optional via a `Caption-File`-driven <track default>
 *    element build.js already emits; no cc-state postMessage wiring here.
 */
window.ComponentRegistry = window.ComponentRegistry || {};
window.ComponentRegistry['video-stage'] = {
  mount: function (container, data, api) {
    var videoSrc = data.videoSrc || '';
    var questions = data.questions || [];
    var letters = ['A', 'B', 'C', 'D'];

    var videoEl     = container.querySelector('#vs-video');
    var placeholder = container.querySelector('#vs-placeholder');
    var ctaEl       = container.querySelector('#vs-cta');
    var ctaLabelEl  = container.querySelector('#vs-cta-label');
    var overlay     = container.querySelector('#vs-mc-overlay');
    var questionEl  = container.querySelector('#vs-mc-question');
    var choicesEl   = container.querySelector('#vs-mc-choices');
    var feedbackEl  = container.querySelector('#vs-mc-feedback');
    var submitBtn   = container.querySelector('#vs-mc-submit');
    var continueBtn = container.querySelector('#vs-mc-continue');
    var counterEl   = container.querySelector('#vs-mc-counter');
    var playBtn     = container.querySelector('#vs-play-btn');
    var progFill    = container.querySelector('#vs-progress-fill');
    var timeEl      = container.querySelector('#vs-time');

    // ── Video vs. placeholder ────────────────────────────────────────────
    if (videoSrc) {
      videoEl.src = videoSrc;
      videoEl.classList.add('is-active');
      placeholder.classList.add('is-hidden');
      videoEl.load();
      // Nudge past 0 once data arrives so the opening frame actually paints
      // instead of sitting as an empty black panel behind the start CTA.
      videoEl.addEventListener('loadeddata', function onReady() {
        videoEl.removeEventListener('loadeddata', onReady);
        if (videoEl.paused && videoEl.currentTime === 0) {
          try { videoEl.currentTime = 0.05; } catch (err) {}
        }
      });
    }

    // ── Start CTA ─────────────────────────────────────────────────────────
    // Visible only when the learner actually needs to act: a loaded, paused
    // video with no question on screen. Never shown at all when there's no
    // video file yet.
    function setCtaVisible(show) {
      if (ctaEl) ctaEl.classList.toggle('is-hidden', !show || !videoSrc);
    }
    if (!videoSrc) setCtaVisible(false);

    function startPlayback() {
      if (!introDone) return; // narration still running
      if (videoEl.src) videoEl.play().catch(function () {});
    }

    if (ctaEl) {
      ctaEl.addEventListener('click', function () { startPlayback(); });
      ctaEl.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); ctaEl.click(); }
      });
    }
    if (videoSrc) {
      videoEl.style.cursor = 'pointer';
      videoEl.addEventListener('click', function () {
        if (!videoEl.src) return;
        if (videoEl.paused) startPlayback(); else videoEl.pause(); // pausing is never gated
      });
    }
    if (playBtn) {
      playBtn.addEventListener('click', function () {
        if (!videoEl.src) return;
        if (videoEl.paused) startPlayback(); else videoEl.pause();
      });
    }

    // ── Intro-narration gate ────────────────────────────────────────────
    var introDone = false;
    var LOCKED_LABEL = 'Listen to the introduction first';
    var READY_LABEL = 'Select play to begin';

    function unlockCta() {
      introDone = true;
      if (!ctaEl) return;
      ctaEl.classList.remove('is-locked');
      ctaEl.setAttribute('aria-disabled', 'false');
      if (ctaLabelEl) ctaLabelEl.textContent = READY_LABEL;
    }

    if (ctaLabelEl) ctaLabelEl.textContent = LOCKED_LABEL;
    api.onNarrationEnded(unlockCta);

    videoEl.addEventListener('play', function () {
      setCtaVisible(false);
      if (playBtn) playBtn.innerHTML = '&#9646;&#9646;';
    });
    videoEl.addEventListener('pause', function () {
      setCtaVisible(!videoEl.ended && !overlay.classList.contains('is-visible') && !!videoSrc);
      if (playBtn) playBtn.innerHTML = '&#9654;';
    });

    // ── Progress / time ──────────────────────────────────────────────────
    function fmt(s) {
      var m = Math.floor(s / 60), sec = Math.floor(s % 60);
      return m + ':' + (sec < 10 ? '0' : '') + sec;
    }
    videoEl.addEventListener('timeupdate', function () {
      if (!videoEl.duration) return;
      var pct = (videoEl.currentTime / videoEl.duration) * 100;
      if (progFill) progFill.style.width = pct + '%';
      if (timeEl) timeEl.textContent = fmt(videoEl.currentTime) + ' / ' + fmt(videoEl.duration);
    });

    // ── Pause-point questions ────────────────────────────────────────────
    // Faithful port of the original's timecode-vs-end-of-clip logic: a
    // question with a numeric `at` fires mid-playback via `timeupdate`; one
    // without fires when the clip ends. `firedAt` guards against a
    // timecode that lands past the clip's actual duration — it still fires,
    // exactly once, from the `ended` handler instead.
    var pauseIdx = 0;
    var firedAt = {};

    function pendingQuestion() { return questions[pauseIdx]; }
    function hasTimecode(q) { return !!q && q.at !== null && isFinite(q.at) && q.at > 0; }

    function triggerNextPauseQuestion() {
      if (pauseIdx >= questions.length) { onAllQuestionsComplete(); return; }
      if (videoEl.src) videoEl.pause();
      showQuestion(questions[pauseIdx]);
    }

    videoEl.addEventListener('timeupdate', function () {
      if (overlay.classList.contains('is-visible')) return; // a question is already up
      var q = pendingQuestion();
      if (!hasTimecode(q) || firedAt[q.n]) return;
      if (videoEl.currentTime + 0.05 < q.at) return;
      firedAt[q.n] = true;
      triggerNextPauseQuestion();
    });

    videoEl.addEventListener('ended', function () {
      var q = pendingQuestion();
      if (q && !hasTimecode(q)) { triggerNextPauseQuestion(); return; }
      if (q && hasTimecode(q) && !firedAt[q.n]) { firedAt[q.n] = true; triggerNextPauseQuestion(); return; }
      onAllQuestionsComplete();
    });

    // A video file that 404s (or otherwise fails to load — common during
    // early authoring, when Video-File is set before the asset exists) fires
    // 'error', never 'play'/'timeupdate'/'ended'. Without this, a pending
    // pause question would never trigger and Next would stay locked forever
    // — the same class of bug runtime.js already guards against for
    // narration audio (state.audio also listens for 'error', not just
    // 'ended'). Degrade the same way: show the placeholder, hide the now-dead
    // CTA, and resolve exactly as if the clip had ended.
    var videoFailed = false;
    videoEl.addEventListener('error', function () {
      if (!videoSrc || videoFailed) return; // no file was ever set, or already handled
      videoFailed = true;
      placeholder.classList.remove('is-hidden');
      videoEl.classList.remove('is-active');
      setCtaVisible(false);
      if (overlay.classList.contains('is-visible')) return; // a question is already up — let it resolve normally
      triggerNextPauseQuestion(); // resolves the next pending question or, if none, completes immediately
    });

    function showQuestion(data) {
      var selected = null;
      var submitted = false;

      questionEl.textContent = data.question || '';
      feedbackEl.textContent = '';
      feedbackEl.className = 'vs-mc-feedback';
      choicesEl.innerHTML = '';
      submitBtn.disabled = true;
      submitBtn.setAttribute('aria-disabled', 'true');
      submitBtn.style.display = '';
      submitBtn.classList.remove('is-ready');
      continueBtn.style.display = 'none';

      if (counterEl) counterEl.textContent = 'Question ' + (pauseIdx + 1) + ' of ' + questions.length;

      data.choices.forEach(function (text, i) {
        if (!text) return;
        var row = document.createElement('div');
        row.className = 'vs-mc-choice';
        row.setAttribute('role', 'radio');
        row.setAttribute('aria-checked', 'false');
        row.setAttribute('tabindex', '0');
        row.dataset.value = letters[i];
        row.dataset.correct = (data.correct === letters[i]) ? 'true' : 'false';

        var ls = document.createElement('span');
        ls.className = 'vs-mc-choice__letter';
        ls.textContent = letters[i];

        var ts = document.createElement('span');
        ts.className = 'vs-mc-choice__text';
        ts.textContent = text;

        row.appendChild(ls);
        row.appendChild(ts);
        choicesEl.appendChild(row);

        row.addEventListener('click', function () { selectChoice(row); });
        row.addEventListener('keydown', function (e) {
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); selectChoice(row); }
        });
      });

      function selectChoice(row) {
        if (submitted) return;
        Array.prototype.forEach.call(choicesEl.querySelectorAll('.vs-mc-choice'), function (r) {
          r.classList.remove('is-selected');
          r.setAttribute('aria-checked', 'false');
        });
        row.classList.add('is-selected');
        row.setAttribute('aria-checked', 'true');
        selected = row;
        submitBtn.disabled = false;
        submitBtn.setAttribute('aria-disabled', 'false');
        submitBtn.classList.add('is-ready');
      }

      function onSubmit() {
        if (!selected || submitted) return;
        submitted = true;

        var isCorrect = selected.dataset.correct === 'true';
        var feedbackTxt = isCorrect
          ? (data.feedbackCorrect || 'Correct!')
          : (data.feedbackIncorrect || 'Not quite.');

        Array.prototype.forEach.call(choicesEl.querySelectorAll('.vs-mc-choice'), function (r) {
          r.classList.add('is-locked');
          r.setAttribute('tabindex', '-1');
          if (r === selected) r.classList.add(isCorrect ? 'is-correct' : 'is-incorrect');
        });

        feedbackEl.textContent = feedbackTxt;
        feedbackEl.classList.add(isCorrect ? 'is-correct' : 'is-incorrect');

        submitBtn.style.display = 'none';
        continueBtn.style.display = '';

        // Any submitted answer counts as "handled" — this is a scenario
        // reflection, not a graded quiz.
        api.markInteraction(data.id);
      }
      submitBtn.addEventListener('click', onSubmit);

      function onContinue() {
        overlay.classList.remove('is-visible');
        pauseIdx++;

        var nearEnd = videoEl.ended ||
          (videoEl.duration && videoEl.currentTime >= videoEl.duration - 0.25);

        if (!nearEnd && videoEl.src) {
          videoEl.play().catch(function () {});
        } else if (pauseIdx < questions.length) {
          // Clip already ended (or has no src) but a question is still
          // pending — ask it directly rather than waiting on playback.
          triggerNextPauseQuestion();
        } else {
          onAllQuestionsComplete();
        }
      }
      continueBtn.addEventListener('click', onContinue);

      setCtaVisible(false);
      overlay.classList.add('is-visible');
    }

    function onAllQuestionsComplete() {
      overlay.classList.remove('is-visible');
      // Nothing else to do — each question already called markInteraction()
      // at submit time; the player unlocks Next once every required id (or,
      // for a no-question clip, narration-ending alone) is satisfied.
    }

    api.configureInteractions(
      questions.map(function (q) { return q.id; }),
      { lockNextUntilComplete: true }
    );
  }
};
