/**
 * multiple-choice component — browser side.
 * Knowledge-check pattern: shuffle options at mount, re-letter A-D, let the
 * learner retry on an incorrect submission (no permanent lock-out), and
 * only unlock Next once the correct option has been submitted.
 */
window.ComponentRegistry = window.ComponentRegistry || {};
window.ComponentRegistry['multiple-choice'] = {
  mount: function (container, data, api) {
    var CHOICES = data.choices || [];
    var CORRECT_N = data.correctAnswer;
    var LETTERS = ['A', 'B', 'C', 'D'];

    var optionsEl = container.querySelector('#mc-options');
    var submitBtn = container.querySelector('#mc-submit-btn');
    var feedbackEl = container.querySelector('#mc-feedback');

    function shuffle(arr) {
      var a = arr.slice();
      for (var i = a.length - 1; i > 0; i--) {
        var j = Math.floor(Math.random() * (i + 1));
        var t = a[i]; a[i] = a[j]; a[j] = t;
      }
      return a;
    }

    var shuffled = shuffle(CHOICES);
    var selectedN = null;
    var answered = false; // true once the correct answer has been submitted

    shuffled.forEach(function (choice, idx) {
      var row = document.createElement('button');
      row.type = 'button';
      row.className = 'mc-option';
      row.setAttribute('data-n', choice.n);
      row.setAttribute('role', 'radio');
      row.setAttribute('aria-checked', 'false');
      row.innerHTML =
        '<span class="mc-option-badge">' + LETTERS[idx] + '</span>' +
        '<span class="mc-option-text"></span>';
      row.querySelector('.mc-option-text').textContent = choice.text;
      optionsEl.appendChild(row);
    });

    function clearSelection() {
      container.querySelectorAll('.mc-option').forEach(function (el) {
        el.classList.remove('is-selected', 'is-incorrect');
        el.setAttribute('aria-checked', 'false');
      });
    }

    optionsEl.addEventListener('click', function (e) {
      if (answered) return;
      var opt = e.target.closest('.mc-option');
      if (!opt) return;
      clearSelection();
      opt.classList.add('is-selected');
      opt.setAttribute('aria-checked', 'true');
      selectedN = parseInt(opt.getAttribute('data-n'), 10);
      submitBtn.disabled = false;
      if (feedbackEl) { feedbackEl.textContent = ''; feedbackEl.className = 'mc-feedback'; }
    });

    submitBtn.addEventListener('click', function () {
      if (answered || selectedN === null) return;
      var chosenEl = optionsEl.querySelector('.mc-option[data-n="' + selectedN + '"]');
      if (selectedN === CORRECT_N) {
        answered = true;
        container.querySelectorAll('.mc-option').forEach(function (el) {
          el.classList.add('is-locked');
          if (parseInt(el.getAttribute('data-n'), 10) === CORRECT_N) el.classList.add('is-correct');
        });
        submitBtn.disabled = true;
        if (feedbackEl) { feedbackEl.textContent = 'Correct!'; feedbackEl.className = 'mc-feedback is-correct'; }
        api.markInteraction('mc-answer');
        api.unlockNext();
      } else {
        if (chosenEl) {
          chosenEl.classList.add('is-incorrect');
          chosenEl.classList.remove('is-selected');
        }
        if (feedbackEl) { feedbackEl.textContent = 'Not quite — try again.'; feedbackEl.className = 'mc-feedback is-incorrect'; }
        submitBtn.disabled = true;
        selectedN = null;
        setTimeout(function () {
          if (chosenEl) chosenEl.classList.remove('is-incorrect');
        }, 500);
      }
    });

    api.configureInteractions(['mc-answer'], { lockNextUntilComplete: true });
  }
};
