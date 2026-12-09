(function () {
  'use strict';

  var prefersReducedMotion = window.matchMedia(
    '(prefers-reduced-motion: reduce)'
  ).matches;
  var isNarrow = function () {
    return window.innerWidth <= 780;
  };

  document.querySelectorAll('[data-year]').forEach(function (el) {
    el.textContent = String(new Date().getFullYear());
  });

  /* ---------- boot intro ---------- */

  var intro = document.querySelector('[data-intro]');
  var introTimer = null;
  var introCloseTimer = null;

  if (window.__introFallback) {
    window.clearTimeout(window.__introFallback);
    window.__introFallback = null;
  }

  var closeIntro = function () {
    if (!intro || intro.hidden || intro.classList.contains('is-leaving')) {
      return;
    }

    window.clearTimeout(introTimer);
    window.clearTimeout(introCloseTimer);
    intro.classList.add('is-leaving');

    introCloseTimer = window.setTimeout(function () {
      intro.hidden = true;
      intro.classList.remove('is-playing', 'is-leaving');
    }, 380);
  };

  var bindIntroSkip = function () {
    if (!intro || intro.dataset.bound === '1') {
      return;
    }

    intro.dataset.bound = '1';
    intro.addEventListener('click', closeIntro);

    document.addEventListener(
      'keydown',
      function (event) {
        if (!intro || intro.hidden || intro.classList.contains('is-leaving')) {
          return;
        }

        if (event.metaKey || event.ctrlKey || event.altKey) {
          return;
        }

        event.preventDefault();
        closeIntro();
      },
      true
    );
  };

  var playIntro = function () {
    if (!intro || prefersReducedMotion) {
      return false;
    }

    window.clearTimeout(introTimer);
    window.clearTimeout(introCloseTimer);
    intro.hidden = false;
    intro.classList.remove('is-leaving', 'is-playing');
    void intro.offsetWidth;
    intro.classList.add('is-playing');

    try {
      window.sessionStorage.setItem('jcIntroSeen', '1');
    } catch (error) {
      // Storage is optional; the intro still runs.
    }

    bindIntroSkip();
    introTimer = window.setTimeout(closeIntro, 3300);
    return true;
  };

  if (intro) {
    bindIntroSkip();

    if (!intro.hidden) {
      introTimer = window.setTimeout(closeIntro, 3300);
    }
  }

  /* ---------- terminal page context ---------- */

  var body = document.body;
  var isSubpage = Boolean(body.dataset.page && body.dataset.page !== 'home');
  var homeUrl = body.dataset.home || 'index.html';
  var backUrl = body.dataset.back || homeUrl + '#overview';

  /* ---------- pane scroll / progress ---------- */

  var pane = document.querySelector('[data-pane]');
  var progressBar = document.querySelector('[data-progress]');
  var scrollTicking = false;

  var updateScrollState = function () {
    if (!pane || !progressBar) {
      return;
    }

    var scrollable = pane.scrollHeight - pane.clientHeight;
    var percent =
      scrollable > 0 ? (pane.scrollTop / scrollable) * 100 : 0;
    progressBar.style.width =
      Math.min(100, Math.max(0, percent)) + '%';
  };

  var requestScrollState = function () {
    if (scrollTicking) {
      return;
    }

    scrollTicking = true;
    window.requestAnimationFrame(function () {
      updateScrollState();
      scrollTicking = false;
    });
  };

  var scrollWithinPane = function (target, instant) {
    if (!pane || !target) {
      return;
    }

    var top =
      target.getBoundingClientRect().top -
      pane.getBoundingClientRect().top +
      pane.scrollTop -
      16;

    pane.scrollTo({
      top: Math.max(0, top),
      behavior:
        instant || prefersReducedMotion ? 'auto' : 'smooth'
    });
  };

  var scrollToSection = function (id, instant) {
    if (isSubpage) {
      window.location.href = homeUrl + '#' + id;
      return;
    }

    var target = document.getElementById(id);

    if (!target) {
      return;
    }

    scrollWithinPane(target, instant);

    if (id === 'overview') {
      history.replaceState(
        null,
        '',
        window.location.pathname + window.location.search
      );
    } else {
      history.replaceState(null, '', '#' + id);
    }
  };

  var openSection = function (id) {
    if (isSubpage) {
      window.location.href = homeUrl + '#' + id;
      return;
    }

    scrollToSection(id);
  };

  if (pane) {
    pane.addEventListener('scroll', requestScrollState, {
      passive: true
    });

    window.addEventListener('resize', requestScrollState);

    pane.addEventListener('click', function (event) {
      var link = event.target.closest('a[href^="#"]');

      if (!link) {
        return;
      }

      var id = link.getAttribute('href').slice(1);
      var target = document.getElementById(id);

      if (!target) {
        return;
      }

      event.preventDefault();

      if (isSubpage) {
        scrollWithinPane(target);
      } else {
        scrollToSection(id);
      }

      history.replaceState(null, '', '#' + id);

      if (isNarrow()) {
        var input = document.querySelector('[data-command-input]');
        if (input) {
          input.blur();
        }
      }
    });

    updateScrollState();

    if (window.location.hash.length > 1) {
      var initialId = decodeURIComponent(window.location.hash.slice(1));
      var initialTarget = document.getElementById(initialId);

      if (initialTarget) {
        window.requestAnimationFrame(function () {
          scrollWithinPane(initialTarget, true);
        });
      }
    }
  }

  /* ---------- composer / command palette ---------- */

  var composer = document.querySelector('[data-composer]');
  var commandInput = document.querySelector('[data-command-input]');
  var suggestions = document.querySelector('[data-suggestions]');
  var suggestionButtons = suggestions
    ? Array.prototype.slice.call(
        suggestions.querySelectorAll('[data-command]')
      )
    : [];
  var emptySuggestion = suggestions
    ? suggestions.querySelector('[data-suggestions-empty]')
    : null;
  var commandStatus = document.querySelector('[data-command-status]');
  var copyStatus = document.querySelector('[data-copy-status]');
  var statusTarget = commandStatus || copyStatus;
  var statusTimer = null;
  var activeSuggestion = -1;

  var setStatus = function (message, isError) {
    if (!statusTarget) {
      return;
    }

    statusTarget.textContent = message || '';
    window.clearTimeout(statusTimer);

    if (message) {
      statusTimer = window.setTimeout(function () {
        statusTarget.textContent = '';
      }, 3600);
    }

    if (composer) {
      composer.classList.toggle('is-error', Boolean(isError));

      if (isError) {
        window.setTimeout(function () {
          composer.classList.remove('is-error');
        }, 750);
      }
    }
  };

  var visibleSuggestions = function () {
    return suggestionButtons.filter(function (button) {
      return !button.hidden;
    });
  };

  var setActiveSuggestion = function (index) {
    var visible = visibleSuggestions();

    suggestionButtons.forEach(function (button) {
      button.classList.remove('is-active');
      button.setAttribute('aria-selected', 'false');
    });

    if (index < 0 || index >= visible.length) {
      activeSuggestion = -1;
      return;
    }

    activeSuggestion = index;
    visible[index].classList.add('is-active');
    visible[index].setAttribute('aria-selected', 'true');
    visible[index].scrollIntoView({ block: 'nearest' });
  };

  var closeSuggestions = function () {
    if (!suggestions || !commandInput) {
      return;
    }

    suggestions.hidden = true;
    commandInput.setAttribute('aria-expanded', 'false');
    setActiveSuggestion(-1);
  };

  var openSuggestions = function (query) {
    if (!suggestions || !commandInput) {
      return;
    }

    var needle = String(query || '').trim().toLowerCase();
    var visibleCount = 0;

    suggestionButtons.forEach(function (button) {
      var haystack = (
        button.dataset.command +
        ' ' +
        button.textContent
      ).toLowerCase();
      var show = !needle || haystack.indexOf(needle) !== -1;

      button.hidden = !show;

      if (show) {
        visibleCount += 1;
      }
    });

    if (emptySuggestion) {
      emptySuggestion.hidden = visibleCount > 0;
    }

    suggestions.hidden = false;
    commandInput.setAttribute('aria-expanded', 'true');
    setActiveSuggestion(needle && visibleCount ? 0 : -1);
  };

  var fallbackCopy = function (text) {
    var input = document.createElement('textarea');
    input.value = text;
    input.setAttribute('readonly', '');
    input.style.position = 'fixed';
    input.style.top = '-9999px';
    input.style.opacity = '0';
    document.body.appendChild(input);
    input.select();

    var copied = false;

    try {
      copied = document.execCommand('copy');
    } catch (error) {
      copied = false;
    }

    input.remove();
    return copied;
  };

  var copyText = async function (text) {
    if (navigator.clipboard && window.isSecureContext) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch (error) {
        // Fall through to the older API.
      }
    }

    return fallbackCopy(text);
  };

  var getPageEmail = function () {
    var button = document.querySelector('[data-copy-email]');

    if (button && button.dataset.copyEmail) {
      return button.dataset.copyEmail;
    }

    var link = document.querySelector('a[href^="mailto:"]');

    if (link) {
      return link
        .getAttribute('href')
        .replace(/^mailto:/, '')
        .split('?')[0];
    }

    return '';
  };

  var copyPageEmail = async function () {
    var email = getPageEmail();

    if (!email) {
      return false;
    }

    var copied = await copyText(email);

    if (!copied) {
      return false;
    }

    if (copyStatus) {
      copyStatus.textContent = 'Copied ' + email + ' to clipboard.';
    }

    document.querySelectorAll('[data-copy-email]').forEach(function (button) {
      button.textContent = '[copied]';
      button.classList.add('is-copied');

      window.setTimeout(function () {
        button.textContent = '[copy]';
        button.classList.remove('is-copied');
      }, 2200);
    });

    return true;
  };

  document.querySelectorAll('[data-copy-email]').forEach(function (button) {
    button.addEventListener('click', async function () {
      var copied = await copyPageEmail();

      if (copied) {
        setStatus('copied email');
      } else {
        setStatus('copy failed — select the address manually', true);
      }
    });
  });

  var activeTheme = function () {
    return window.matchMedia('(prefers-color-scheme: dark)').matches
      ? 'terminal'
      : 'powershell';
  };

  var finishCommand = function (message) {
    if (commandInput) {
      commandInput.value = '';
    }

    closeSuggestions();

    if (message) {
      setStatus(message);
    }

    if (isNarrow() && commandInput) {
      commandInput.blur();
    }
  };

  var runCommand = function (raw) {
    var value = String(raw || '').trim().toLowerCase();

    value = value.replace(/^[\s/$>]+/, '');
    value = value.replace(/\s+/g, ' ');

    if (!value) {
      closeSuggestions();
      return;
    }

    var aliases = {
      home: 'overview',
      top: 'overview',
      projects: 'work',
      whoami: 'about',
      skills: 'toolkit',
      stack: 'toolkit',
      mail: 'contact',
      email: 'contact'
    };

    if (aliases[value]) {
      value = aliases[value];
    }

    var sectionIds = [
      'overview',
      'work',
      'focus',
      'toolkit',
      'about',
      'contact'
    ];

    if (sectionIds.indexOf(value) !== -1) {
      openSection(value);
      finishCommand('opened ' + value);
      return;
    }

    if (value === 'github') {
      window.open(
        'https://github.com/juliusechndr',
        '_blank',
        'noopener'
      );
      finishCommand('opened github');
      return;
    }

    if (value === 'copy') {
      copyPageEmail().then(function (copied) {
        if (copied) {
          finishCommand('copied email');
        } else {
          setStatus('no email on this page — try contact', true);
        }
      });
      return;
    }

    if (value === 'theme') {
      setStatus('auto · ' + activeTheme());
      finishCommand();
      return;
    }

    if (value === 'intro') {
      if (!intro) {
        setStatus('intro is only on the main page', true);
        return;
      }

      if (prefersReducedMotion) {
        setStatus('intro disabled — reduced motion', true);
        return;
      }

      playIntro();
      finishCommand();
      return;
    }

    if (value === 'clear') {
      if (commandInput) {
        commandInput.value = '';
      }

      closeSuggestions();
      setStatus('');
      return;
    }

    if (value === 'back') {
      window.location.href = backUrl;
      return;
    }

    setStatus('command not found: ' + value, true);

    if (commandInput) {
      commandInput.select();
    }
  };

  if (composer && commandInput) {
    composer.addEventListener('submit', function (event) {
      event.preventDefault();
      runCommand(commandInput.value);
    });

    commandInput.addEventListener('input', function () {
      openSuggestions(commandInput.value);
    });

    commandInput.addEventListener('focus', function () {
      openSuggestions(commandInput.value);
    });

    commandInput.addEventListener('keydown', function (event) {
      var isOpen = suggestions && !suggestions.hidden;
      var visible = visibleSuggestions();

      if (event.key === 'ArrowDown') {
        event.preventDefault();

        if (!isOpen) {
          openSuggestions(commandInput.value);
          visible = visibleSuggestions();
        }

        if (!visible.length) {
          return;
        }

        setActiveSuggestion(
          activeSuggestion + 1 >= visible.length ? 0 : activeSuggestion + 1
        );
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();

        if (!isOpen) {
          openSuggestions(commandInput.value);
          visible = visibleSuggestions();
        }

        if (!visible.length) {
          return;
        }

        setActiveSuggestion(
          activeSuggestion <= 0 ? visible.length - 1 : activeSuggestion - 1
        );
      } else if (event.key === 'Enter') {
        if (isOpen && activeSuggestion >= 0) {
          event.preventDefault();
          runCommand(visible[activeSuggestion].dataset.command);
        }
      } else if (event.key === 'Escape') {
        event.preventDefault();

        if (isOpen) {
          closeSuggestions();
        } else if (commandInput.value) {
          commandInput.value = '';
          setStatus('');
        } else {
          commandInput.blur();
        }
      }
    });

    suggestionButtons.forEach(function (button) {
      button.addEventListener('click', function () {
        runCommand(button.dataset.command);
      });
    });

    document.addEventListener('click', function (event) {
      if (
        suggestions &&
        !suggestions.hidden &&
        !composer.contains(event.target)
      ) {
        closeSuggestions();
      }
    });

    document.addEventListener('keydown', function (event) {
      var target = event.target;
      var typing =
        target instanceof Element &&
        target.matches(
          'input, textarea, select, [contenteditable="true"]'
        );

      if (
        (event.metaKey || event.ctrlKey) &&
        event.key.toLowerCase() === 'k'
      ) {
        event.preventDefault();
        commandInput.focus();
        openSuggestions('');
        return;
      }

      if (typing) {
        return;
      }

      if (event.key === '/') {
        event.preventDefault();
        commandInput.focus();
        openSuggestions('');
      } else if (event.key === 'Escape') {
        closeSuggestions();
        setStatus('');
      }
    });
  }
})();
