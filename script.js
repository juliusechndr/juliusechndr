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
      window.sessionStorage.setItem('jcIntroSeenV2', '1');
    } catch (error) {
      // Storage is optional; the intro still runs.
    }

    document.dispatchEvent(new CustomEvent('intro:play'));
    bindIntroSkip();
    introTimer = window.setTimeout(closeIntro, 4200);
    return true;
  };

  if (intro) {
    bindIntroSkip();

    if (!intro.hidden) {
      introTimer = window.setTimeout(closeIntro, 4200);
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

    var knownSections = currentContent
      ? normalizeSectionOrder(
          currentContent.sectionOrder,
          currentContent.customSections
        )
      : sectionKeys;

    if (currentContent && knownSections.indexOf(value) === -1) {
      var titledSection = knownSections.filter(function (key) {
        return (
          sectionTitle(currentContent, key).toLowerCase() === value
        );
      })[0];

      if (titledSection) {
        value = titledSection;
      }
    }

    var sectionIds = ['overview'].concat(knownSections);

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

    suggestions.addEventListener('click', function (event) {
      var button = event.target.closest('[data-command]');

      if (button) {
        runCommand(button.dataset.command);
      }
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

  /* ---------- content-driven editing ---------- */

  var contentUrl = document.body.dataset.contentUrl;
  var editRequested =
    new URLSearchParams(window.location.search).get('edit') === '1';

  var slugify = function (value, fallback) {
    var slug = String(value || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    return slug || fallback;
  };

  var safeUrl = function (value) {
    if (typeof value !== 'string') {
      return '';
    }

    var trimmed = value.trim();

    if (!trimmed) {
      return '';
    }

    if (trimmed.charAt(0) === '#') {
      return trimmed;
    }

    try {
      var parsed = new URL(trimmed, window.location.href);

      if (
        parsed.protocol === 'http:' ||
        parsed.protocol === 'https:' ||
        parsed.protocol === 'mailto:'
      ) {
        return trimmed;
      }
    } catch (error) {
      return '';
    }

    return '';
  };

  var mediaApi = window.portfolioMedia || {};
  var safeMediaUrl = function (value) {
    var url = safeUrl(value);

    if (
      !url ||
      url.charAt(0) === '#' ||
      /^mailto:/i.test(url)
    ) {
      return '';
    }

    return url;
  };
  var mediaSrc = mediaApi.resolveSrc || safeMediaUrl;
  var parseVideo = mediaApi.parseVideo || function () {
    return null;
  };
  var parseAudio = mediaApi.parseAudio || function () {
    return null;
  };

  document.addEventListener('click', function (event) {
    var trigger = event.target.closest('[data-media-play]');

    if (!trigger) {
      return;
    }

    var stage = trigger.closest('[data-media-embed]');

    if (!stage) {
      return;
    }

    event.preventDefault();

    var url = stage.getAttribute('data-media-url') || '';
    var parsed = parseVideo(url);

    if (parsed && parsed.embedUrl) {
      var title =
        stage.getAttribute('data-media-title') || 'Embedded video';
      var frame = document.createElement('iframe');
      frame.className = 'content-media__frame';
      frame.src = parsed.embedUrl;
      frame.title = title;
      frame.loading = 'lazy';
      frame.allow =
        'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
      frame.setAttribute('allowfullscreen', '');
      frame.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
      stage.textContent = '';
      stage.classList.add('is-playing');
      stage.appendChild(frame);
      return;
    }

    var external = stage.getAttribute('data-media-external');

    if (external) {
      window.open(external, '_blank', 'noopener');
    }
  });

  var setMeta = function (attribute, name, value) {
    if (!value) {
      return;
    }

    var meta = document.querySelector(
      'meta[' + attribute + '="' + name + '"]'
    );

    if (meta) {
      meta.setAttribute('content', value);
    }
  };

  var setText = function (selector, value, allowEmpty) {
    var node = document.querySelector(selector);

    if (!node || typeof value !== 'string') {
      return;
    }

    if (!allowEmpty && !value.trim()) {
      return;
    }

    node.textContent = value;
  };

  var markEdit = function (node, path, kind) {
    if (!node || !path) {
      return node;
    }

    node.setAttribute('data-edit', path);

    if (kind) {
      node.setAttribute('data-edit-kind', kind);
    }

    return node;
  };

  var markEmpty = function (node, isEmpty) {
    if (node) {
      node.hidden = Boolean(isEmpty);
    }
  };

  var clearChildren = function (node) {
    while (node.firstChild) {
      node.removeChild(node.firstChild);
    }
  };

  var make = function (tag, className, text) {
    var node = document.createElement(tag);

    if (className) {
      node.className = className;
    }

    if (text !== undefined && text !== null) {
      node.textContent = text;
    }

    return node;
  };

  var setNote = function (selector, value) {
    var node = document.querySelector(selector);

    if (!node) {
      return;
    }

    var line = node.closest('.tool-line--note') || node;

    if (value) {
      node.textContent = value;
      line.hidden = false;
    } else {
      node.textContent = '';
      line.hidden = true;
    }
  };

  var applyProfile = function (profile) {
    profile = profile || {};

    var name = profile.name || 'Julius E. Chandra';
    var role = profile.role || 'Cybersecurity Analyst & Software Engineer';
    var status = typeof profile.status === 'string' ? profile.status : '';
    var tagline = typeof profile.tagline === 'string' ? profile.tagline : '';
    var lede = typeof profile.lede === 'string' ? profile.lede : '';

    setText('[data-profile-name]', name);
    setText('.intro__name', name.toLowerCase());
    setText('.intro__role', role.toLowerCase());
    setText('[data-profile-tagline]', tagline);
    setText('[data-profile-lede]', lede);

    markEdit(document.querySelector('[data-profile-name]'), 'profile.name');
    markEdit(
      document.querySelector('[data-profile-tagline]'),
      'profile.tagline'
    );
    markEdit(document.querySelector('[data-profile-lede]'), 'profile.lede');

    var meta = document.querySelector('[data-profile-meta]');

    if (meta) {
      clearChildren(meta);

      var parts =
        Array.isArray(profile.roleParts) && profile.roleParts.length
          ? profile.roleParts
          : [role];

      parts.forEach(function (part, index) {
        if (!part) {
          return;
        }

        var partNode = make('span', 'meta-item', String(part));
        markEdit(partNode, 'profile.roleParts.' + index);
        meta.appendChild(partNode);
      });

      var statusItem = make('span', 'meta-item');
      var dot = make('span', 'status-dot');
      dot.setAttribute('aria-hidden', 'true');
      statusItem.appendChild(dot);

      var statusText = make('span', null, status);
      markEdit(statusText, 'profile.status');
      statusItem.appendChild(statusText);
      statusItem.hidden = !status;
      meta.appendChild(statusItem);
    }

    var title = name + ' — ' + role;
    document.title = title;
    setMeta('property', 'og:title', title);
    setMeta('name', 'twitter:title', title);
    setMeta('property', 'og:site_name', name);
    setMeta('name', 'author', name);

    if (lede) {
      setMeta('name', 'description', lede);
    }

    if (tagline) {
      setMeta('property', 'og:description', tagline);
      setMeta('name', 'twitter:description', tagline);
    }
  };

  var applySections = function (sections) {
    if (!sections || typeof sections !== 'object') {
      return;
    }

    Object.keys(sections).forEach(function (key) {
      var section = sections[key];

      if (!section) {
        return;
      }

      var titleNode = document.querySelector(
        '[data-section-title="' + key + '"]'
      );
      var ledeNode = document.querySelector(
        '[data-section-lede="' + key + '"]'
      );

      setText('[data-section-title="' + key + '"]', section.title);
      setText('[data-section-lede="' + key + '"]', section.lede);
      markEdit(titleNode, 'sections.' + key + '.title');
      markEdit(ledeNode, 'sections.' + key + '.lede');
    });
  };

  var applyNotes = function (notes) {
    if (!notes || typeof notes !== 'object') {
      return;
    }

    setNote('[data-response-note]', notes.response);
    setNote('[data-focus-note]', notes.focus);

    markEdit(
      document.querySelector('[data-response-note]'),
      'notes.response'
    );
    markEdit(document.querySelector('[data-focus-note]'), 'notes.focus');

    var end = document.querySelector('[data-end-note]');
    markEdit(end, 'notes.end');

    if (end) {
      if (notes.end) {
        end.textContent = notes.end;
        end.hidden = false;
      } else {
        end.hidden = true;
      }
    }
  };

  var renderWork = function (items, categories) {
    var list = document.querySelector('[data-work-list]');
    var categoryMeta = {};

    if (!list) {
      return;
    }

    (Array.isArray(categories) ? categories : []).forEach(function (row) {
      if (row && row.label) {
        categoryMeta[row.label] = row;
      }
    });

    clearChildren(list);

    if (!Array.isArray(items) || !items.length) {
      list.appendChild(
        make('p', 'chapter__lede', 'No case studies published yet.')
      );
      return;
    }

    items.forEach(function (item, index) {
      if (!item || !item.title) {
        return;
      }

      var category = String(item.category || 'build');
      var categoryRow = categoryMeta[category];
      var secure =
        Boolean(categoryRow && categoryRow.secure) ||
        category.toLowerCase() === 'secure';
      var card = make('article', 'work-item');
      card.dataset.category = category;
      card.dataset.workIndex = String(index);
      card.setAttribute('data-edit-row', 'work');
      card.setAttribute('data-edit-index', String(index));

      var arrow = make('span', 'work-item__arrow', '→');
      arrow.setAttribute('aria-hidden', 'true');

      var body = make('div', 'work-item__body');
      var coverSrc = item.cover && mediaSrc(item.cover.src);

      if (coverSrc) {
        var cover = make('figure', 'work-item__cover');
        var coverImage = make('img', 'work-item__cover-image');
        coverImage.src = coverSrc;
        coverImage.alt = item.cover.alt || '';
        coverImage.loading = 'lazy';
        coverImage.decoding = 'async';
        coverImage.referrerPolicy = 'no-referrer';
        coverImage.addEventListener('error', function () {
          cover.hidden = true;
        });
        cover.appendChild(coverImage);

        if (item.cover.caption) {
          cover.appendChild(
            make('figcaption', null, item.cover.caption)
          );
        }

        body.appendChild(cover);
      }

      var head = make('div', 'work-item__head');

      head.appendChild(
        make('span', 'work-item__index', String(index + 1).padStart(2, '0'))
      );

      var title = make('h3', null, item.title);
      markEdit(title, 'work.' + index + '.title');
      head.appendChild(title);

      var categoryTag = make(
        'span',
        'tag ' + (secure ? 'tag--secure' : 'tag--build'),
        '[' + category + ']'
      );
      categoryTag.setAttribute('data-edit-category', String(index));
      head.appendChild(categoryTag);

      body.appendChild(head);

      var summary = make('p', 'work-item__desc', item.summary || '');
      markEdit(summary, 'work.' + index + '.summary');
      summary.setAttribute('data-edit-placeholder', 'add a summary');
      summary.hidden = !item.summary;
      body.appendChild(summary);

      var meta = make('div', 'work-item__meta');
      var tagsText = Array.isArray(item.tags) ? item.tags.join(' · ') : '';
      var tags = make('span', null, tagsText);
      markEdit(tags, 'work.' + index + '.tags', 'list');
      tags.setAttribute('data-edit-placeholder', 'add tags');
      tags.hidden = !tagsText;
      meta.appendChild(tags);

      var status = make('span', 'work-item__status', item.status || '');
      markEdit(status, 'work.' + index + '.status');
      status.setAttribute('data-edit-placeholder', 'add a status');
      status.hidden = !item.status;
      meta.appendChild(status);

      var link = null;

      if (item.caseStudy) {
        var studySlug =
          item.slug || slugify(item.title, 'case-study');
        link = make('a', 'work-item__link', 'read case study →');
        link.href =
          'work/case-study.html?slug=' +
          encodeURIComponent(studySlug) +
          (editRequested ? '&edit=1' : '');
      } else if (item.caseStudyUrl) {
        var caseUrl = safeUrl(item.caseStudyUrl);

        if (caseUrl) {
          link = make('a', 'work-item__link', 'read case study →');
          link.href = caseUrl;

          if (/^https?:/i.test(caseUrl)) {
            link.target = '_blank';
            link.rel = 'noreferrer noopener';
          }
        }
      } else if (item.repoUrl) {
        var repoUrl = safeUrl(item.repoUrl);

        if (repoUrl) {
          link = make('a', 'work-item__link', 'github ↗');
          link.href = repoUrl;

          if (/^https?:/i.test(repoUrl)) {
            link.target = '_blank';
            link.rel = 'noreferrer noopener';
          }
        }
      }

      if (link) {
        link.setAttribute('data-work-link', String(index));
        meta.appendChild(link);
      }

      body.appendChild(meta);
      card.appendChild(arrow);
      card.appendChild(body);
      list.appendChild(card);
    });
  };

  var renderFocus = function (items) {
    var list = document.querySelector('[data-focus-list]');

    if (!list || !Array.isArray(items)) {
      return;
    }

    clearChildren(list);

    items.forEach(function (item, index) {
      if (!item || !item.label) {
        return;
      }

      var row = make(
        'div',
        'kv-row' + (item.secure ? ' kv-row--secure' : '')
      );
      row.setAttribute('data-edit-row', 'focus');
      row.setAttribute('data-edit-index', String(index));

      var label = make('dt', null, item.label);
      markEdit(label, 'focus.' + index + '.label');
      row.appendChild(label);

      var text = Array.isArray(item.items)
        ? item.items.join(' · ')
        : item.text || '';
      var values = make('dd', null, text);
      markEdit(values, 'focus.' + index + '.items', 'list');
      values.setAttribute('data-edit-placeholder', 'add focus items');
      row.appendChild(values);
      list.appendChild(row);
    });
  };

  var renderToolkit = function (items) {
    var list = document.querySelector('[data-toolkit-list]');

    if (!list || !Array.isArray(items)) {
      return;
    }

    clearChildren(list);

    items.forEach(function (item, index) {
      if (!item || !item.label) {
        return;
      }

      var row = make('div', 'kv-row');
      row.setAttribute('data-edit-row', 'toolkit');
      row.setAttribute('data-edit-index', String(index));

      var label = make('dt', null, item.label);
      markEdit(label, 'toolkit.' + index + '.label');
      row.appendChild(label);

      var values = make(
        'dd',
        null,
        Array.isArray(item.values)
          ? item.values.join(' · ')
          : String(item.values || '')
      );
      markEdit(values, 'toolkit.' + index + '.values', 'list');
      values.setAttribute('data-edit-placeholder', 'add tools');
      row.appendChild(values);
      list.appendChild(row);
    });
  };

  var renderAbout = function (about) {
    if (!about || typeof about !== 'object') {
      return;
    }

    var paragraphs = document.querySelector('[data-about-paragraphs]');

    if (paragraphs && Array.isArray(about.paragraphs)) {
      clearChildren(paragraphs);

      about.paragraphs.forEach(function (text, index) {
        var paragraph = make('p', null, text || '');
        markEdit(paragraph, 'about.paragraphs.' + index);
        paragraph.setAttribute(
          'data-edit-placeholder',
          'write a paragraph'
        );
        paragraph.hidden = !text;
        paragraphs.appendChild(paragraph);
      });
    }

    var principles = document.querySelector('[data-about-principles]');

    if (principles && Array.isArray(about.principles)) {
      clearChildren(principles);

      var mark = make('span', 'prompt-mark', '>');
      mark.setAttribute('aria-hidden', 'true');
      principles.appendChild(mark);

      var line = about.principles.filter(Boolean).join(' · ');

      if (line && !/[.!?]$/.test(line)) {
        line += '.';
      }

      var principleText = make('span', null, ' ' + line);
      markEdit(principleText, 'about.principles', 'list');
      principleText.setAttribute(
        'data-edit-placeholder',
        'add principles'
      );
      principles.appendChild(principleText);
      principles.hidden = !line;
    }
  };

  var applyContact = function (contact, profile) {
    contact = contact || {};

    var email =
      typeof contact.email === 'string' ? contact.email.trim() : '';
    var github = safeUrl(contact.github);
    var githubLabel =
      contact.githubLabel ||
      (github
        ? github.replace(/^https?:\/\//i, '').replace(/\/$/, '')
        : '');
    var status =
      contact.status || (profile && profile.status) || '';

    var emailLink = document.querySelector('[data-contact-email-link]');
    var copyButton = document.querySelector('[data-contact-copy]');

    if (emailLink) {
      if (email) {
        emailLink.href = 'mailto:' + email;
        emailLink.textContent = email;
      } else {
        emailLink.textContent = 'add email';
        emailLink.removeAttribute('href');
      }

      markEdit(emailLink, 'contact.email', 'email');
      emailLink.setAttribute('data-edit-placeholder', 'add email');
    }

    if (copyButton) {
      if (email) {
        copyButton.dataset.copyEmail = email;
        copyButton.hidden = false;
      } else {
        copyButton.hidden = true;
      }
    }

    var githubLink = document.querySelector('[data-contact-github-link]');

    if (githubLink) {
      if (github) {
        githubLink.href = github;
        githubLink.textContent = githubLabel;
        githubLink.target = '_blank';
        githubLink.rel = 'noreferrer noopener';
      } else {
        githubLink.textContent = 'add github';
        githubLink.removeAttribute('href');
        githubLink.removeAttribute('target');
        githubLink.removeAttribute('rel');
      }

      markEdit(githubLink, 'contact.githubLabel');
      githubLink.setAttribute('data-edit-link', 'contact.github');
      githubLink.setAttribute('data-edit-placeholder', 'add github');
    }

    document.querySelectorAll('[data-github-link]').forEach(function (link) {
      if (github) {
        link.href = github;
        link.textContent = githubLabel;
        link.target = '_blank';
        link.rel = 'noreferrer noopener';
      }
    });

    document.querySelectorAll('[data-github-href]').forEach(function (link) {
      if (github) {
        link.href = github;
        link.target = '_blank';
        link.rel = 'noreferrer noopener';
      }
    });

    var statusEl = document.querySelector('[data-contact-status]');

    if (statusEl) {
      var row = statusEl.closest('.contact-line');

      if (status) {
        statusEl.textContent = status;

        if (row) {
          row.hidden = false;
        }
      } else if (row) {
        row.hidden = true;
      }

      markEdit(statusEl, 'contact.status');
      statusEl.setAttribute('data-edit-placeholder', 'add status');
    }

    var extra = document.querySelector('[data-contact-links]');

    if (extra) {
      clearChildren(extra);

      (Array.isArray(contact.links) ? contact.links : []).forEach(
        function (link, index) {
          if (!link || !link.url) {
            return;
          }

          var url = safeUrl(link.url);

          if (!url) {
            return;
          }

          var extraRow = make('div', 'contact-line');
          extraRow.setAttribute('data-edit-row', 'contactLinks');
          extraRow.setAttribute('data-edit-index', String(index));

          var arrow = make('span', 'arrow', '→');
          arrow.setAttribute('aria-hidden', 'true');
          extraRow.appendChild(arrow);

          var label = make(
            'span',
            'contact-line__key',
            link.label || 'link'
          );
          markEdit(label, 'contact.links.' + index + '.label');
          extraRow.appendChild(label);

          var anchor = make(
            'a',
            'contact-line__value',
            link.value || link.url
          );
          anchor.href = url;
          markEdit(anchor, 'contact.links.' + index + '.value');
          anchor.setAttribute(
            'data-edit-link',
            'contact.links.' + index + '.url'
          );

          if (/^https?:/i.test(url)) {
            anchor.target = '_blank';
            anchor.rel = 'noreferrer noopener';
          }

          extraRow.appendChild(anchor);

          var extraMeta = make(
            'span',
            'contact-line__meta',
            /^https?:/i.test(url) ? '↗' : ''
          );
          extraMeta.setAttribute('aria-hidden', 'true');
          extraRow.appendChild(extraMeta);
          extra.appendChild(extraRow);
        }
      );
    }
  };

  var sectionKeys = ['work', 'focus', 'toolkit', 'about', 'contact'];

  var sectionDescriptions = {
    work: 'selected case studies',
    focus: 'engineering and security practice',
    toolkit: 'languages and tools',
    about: 'the short version',
    contact: 'email and GitHub'
  };

  var customSectionList = function (content) {
    var source = content && Array.isArray(content.customSections)
      ? content.customSections
      : [];
    var used = {};
    var list = [];

    sectionKeys.forEach(function (key) {
      used[key] = true;
    });

    source.forEach(function (section, index) {
      if (!section || typeof section !== 'object') {
        return;
      }

      var base = slugify(section.id || section.title, 'section');
      var id = base;
      var suffix = 2;

      while (used[id]) {
        id = base + '-' + suffix;
        suffix += 1;
      }

      used[id] = true;
      list.push({
        section: section,
        index: index,
        id: id
      });
    });

    return list;
  };

  var sectionTitle = function (content, key) {
    var custom = customSectionList(content).filter(function (item) {
      return item.id === key;
    })[0];

    if (custom) {
      return custom.section.title || 'Section';
    }

    return (
      (content &&
        content.sections &&
        content.sections[key] &&
        content.sections[key].title) ||
      key
    );
  };

  var sectionDescription = function (content, key) {
    var custom = customSectionList(content).filter(function (item) {
      return item.id === key;
    })[0];

    if (custom) {
      return custom.section.lede || 'custom section';
    }

    return sectionDescriptions[key] || 'section';
  };

  var sectionNavLabel = function (content, key) {
    var custom = customSectionList(content).filter(function (item) {
      return item.id === key;
    })[0];

    return custom
      ? custom.section.title || key
      : key;
  };

  var normalizeSectionOrder = function (order, customSections) {
    var source = Array.isArray(order) ? order : [];
    var list = customSectionList({
      customSections: Array.isArray(customSections)
        ? customSections
        : currentContent && currentContent.customSections
    });
    var valid = sectionKeys.concat(
      list.map(function (item) {
        return item.id;
      })
    );
    var normalized = [];
    var seen = {};

    source.forEach(function (key) {
      if (
        typeof key === 'string' &&
        valid.indexOf(key) !== -1 &&
        !seen[key]
      ) {
        seen[key] = true;
        normalized.push(key);
      }
    });

    sectionKeys.forEach(function (key) {
      if (!seen[key]) {
        seen[key] = true;
        normalized.push(key);
      }
    });

    list.forEach(function (item) {
      if (!seen[item.id]) {
        seen[item.id] = true;
        normalized.push(item.id);
      }
    });

    return normalized;
  };

  var sectionHidden = function (content, key) {
    return Boolean(
      content &&
        Array.isArray(content.hiddenSections) &&
        content.hiddenSections.indexOf(key) !== -1
    );
  };

  var renderOverviewLinks = function (content) {
    var container = document.querySelector('[data-overview-links]');

    if (!container || !content) {
      return;
    }

    clearChildren(container);

    normalizeSectionOrder(
      content.sectionOrder,
      content.customSections
    ).forEach(function (key) {
      if (sectionHidden(content, key)) {
        return;
      }

      var line = make('p', 'tool-line');
      var arrow = make('span', 'arrow', '→');
      arrow.setAttribute('aria-hidden', 'true');
      line.appendChild(arrow);

      var link = make('a', null, sectionNavLabel(content, key));
      link.href = '#' + key;
      line.appendChild(link);

      line.appendChild(
        make('span', 'muted', sectionDescription(content, key))
      );
      container.appendChild(line);
    });
  };

  var refreshCommandSuggestions = function (content) {
    if (!suggestions || !content) {
      return;
    }

    var activeInput = document.activeElement === commandInput;

    suggestions.textContent = '';
    suggestionButtons = [];
    activeSuggestion = -1;

    var addSuggestion = function (command, description, label) {
      var button = make('button', 'suggestion');
      button.type = 'button';
      button.setAttribute('data-command', command);
      button.setAttribute('role', 'option');
      button.appendChild(
        make('span', 'suggestion__cmd', label || command)
      );
      button.appendChild(
        make('span', 'suggestion__desc', description)
      );
      suggestions.appendChild(button);
      suggestionButtons.push(button);
    };

    addSuggestion('overview', 'top of the session');

    normalizeSectionOrder(
      content.sectionOrder,
      content.customSections
    ).forEach(function (key) {
      if (sectionHidden(content, key)) {
        return;
      }

      var custom = customSectionList(content).filter(function (item) {
        return item.id === key;
      })[0];

      addSuggestion(
        key,
        sectionDescription(content, key),
        custom ? sectionTitle(content, key) : key
      );
    });

    [
      ['github', 'open the profile in a new tab'],
      ['copy', 'copy the email address'],
      ['theme', 'show the active shell'],
      ['intro', 'replay the boot intro'],
      ['clear', 'clear the command line']
    ].forEach(function (pair) {
      addSuggestion(pair[0], pair[1]);
    });

    emptySuggestion = make(
      'div',
      'suggestion__empty',
      'no matching command'
    );
    emptySuggestion.setAttribute('role', 'option');
    emptySuggestion.setAttribute('aria-disabled', 'true');
    emptySuggestion.hidden = true;
    suggestions.appendChild(emptySuggestion);

    if (activeInput) {
      openSuggestions(commandInput.value);
    }
  };

  var refreshSectionNavigation = function (content) {
    if (!content) {
      return;
    }

    renderOverviewLinks(content);
    refreshCommandSuggestions(content);
  };

  var renderMediaCaption = function (parent, block, path) {
    if (!block.caption && !editRequested) {
      return;
    }

    var caption = make(
      'figcaption',
      'content-media__caption',
      block.caption || ''
    );
    markEdit(caption, path + '.caption');
    caption.setAttribute('data-edit-placeholder', 'add a caption');
    parent.appendChild(caption);
  };

  var renderMediaTitle = function (parent, block, fallback) {
    var title = block.title || fallback || '';

    if (!title) {
      return;
    }

    parent.appendChild(
      make('p', 'content-media__title', title)
    );
  };

  var renderVideoBlock = function (block, path) {
    var parsed = parseVideo(block.url) || {};
    var provider = block.provider || parsed.provider || 'video';
    var title = block.title || parsed.label || 'Video';
    var thumbnail = block.thumbnail || parsed.thumbnail || '';
    var figure = make('figure', 'content-media content-media--video');
    var stage = make('div', 'content-media__stage');
    stage.setAttribute('data-media-embed', '');
    stage.setAttribute('data-media-provider', provider);
    stage.setAttribute('data-media-url', safeMediaUrl(block.url) || '');
    stage.setAttribute('data-media-title', title);

    if (parsed.directUrl) {
      var video = make('video', 'content-media__video');
      video.controls = true;
      video.preload = 'metadata';
      video.setAttribute('playsinline', '');
      video.src = mediaSrc(parsed.directUrl || block.url);

      if (thumbnail) {
        video.poster = mediaSrc(thumbnail);
      }

      stage.appendChild(video);
    } else {
      var play = make('button', 'content-media__poster');
      play.type = 'button';
      play.setAttribute('data-media-play', '');
      play.setAttribute('aria-label', 'Play ' + title);

      if (thumbnail) {
        var img = make('img', 'content-media__thumbnail');
        img.src = mediaSrc(thumbnail);
        img.alt = '';
        img.loading = 'lazy';
        img.decoding = 'async';
        img.referrerPolicy = 'no-referrer';
        img.addEventListener('error', function () {
          img.remove();
          play.classList.add('has-no-thumbnail');
        });
        play.appendChild(img);
      } else {
        play.classList.add('has-no-thumbnail');
      }

      var badge = make(
        'span',
        'content-media__provider',
        parsed.label || provider
      );
      play.appendChild(badge);

      var playMark = make('span', 'content-media__play', '▶');
      playMark.setAttribute('aria-hidden', 'true');
      play.appendChild(playMark);

      if (block.url) {
        stage.setAttribute(
          'data-media-external',
          safeMediaUrl(block.url) || ''
        );
      }

      stage.appendChild(play);
    }

    figure.appendChild(stage);
    renderMediaTitle(figure, block, '');
    renderMediaCaption(figure, block, path);
    return figure;
  };

  var renderAudioBlock = function (block, path) {
    var parsed = parseAudio(block.url) || {};
    var figure = make('figure', 'content-media content-media--audio');
    var title = block.title || parsed.label || 'Audio';

    if (block.title) {
      figure.appendChild(
        make('p', 'content-media__title', block.title)
      );
    }

    if (block.artist) {
      figure.appendChild(
        make('p', 'content-media__artist', block.artist)
      );
    }

    if (parsed.provider === 'spotify' && parsed.embedUrl) {
      var frame = make('iframe', 'content-media__audio-frame');
      frame.src = parsed.embedUrl;
      frame.title = title;
      frame.loading = 'lazy';
      frame.height = String(parsed.height || 152);
      frame.allow =
        'autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture';
      frame.setAttribute('allowfullscreen', '');
      figure.appendChild(frame);
    } else if (parsed.provider === 'file' && parsed.src) {
      var audio = make('audio', 'content-media__audio');
      audio.controls = true;
      audio.preload = 'metadata';
      audio.src = mediaSrc(parsed.src);
      figure.appendChild(audio);
    } else if (block.url) {
      var link = make('a', 'content-media__link', 'open audio ↗');
      link.href = safeUrl(block.url);
      link.target = '_blank';
      link.rel = 'noreferrer noopener';
      figure.appendChild(link);
    } else if (editRequested) {
      figure.appendChild(
        make('p', 'content-media__empty', 'add an audio URL')
      );
    }

    renderMediaCaption(figure, block, path);
    return figure;
  };

  var renderImageBlock = function (block, path) {
    var src = mediaSrc(block.src);
    var figure = make('figure', 'content-media content-media--image');

    if (src) {
      var img = make('img', 'content-media__image');
      img.src = src;
      img.alt = block.alt || '';
      img.loading = 'lazy';
      img.decoding = 'async';
      img.referrerPolicy = 'no-referrer';
      img.addEventListener('error', function () {
        img.remove();
        figure.appendChild(
          make('p', 'content-media__empty', 'image unavailable')
        );
      });
      figure.appendChild(img);
    } else if (editRequested) {
      figure.appendChild(
        make('p', 'content-media__empty', 'add an image URL or upload')
      );
    }

    renderMediaCaption(figure, block, path);
    return figure;
  };

  var renderLinkBlock = function (block, path) {
    var url = safeUrl(block.url);
    var thumbnail = mediaSrc(block.thumbnail);
    var figure = make('figure', 'content-link-wrap');
    var card = make('a', 'content-link');

    card.href = url || '#';
    card.target = '_blank';
    card.rel = 'noreferrer noopener';

    if (thumbnail) {
      var img = make('img', 'content-link__thumb');
      img.src = thumbnail;
      img.alt = '';
      img.loading = 'lazy';
      img.referrerPolicy = 'no-referrer';
      img.addEventListener('error', function () {
        img.remove();
      });
      card.appendChild(img);
    }

    var body = make('span', 'content-link__body');
    body.appendChild(
      make(
        'span',
        'content-link__title',
        block.title || block.url || 'Link'
      )
    );

    if (block.description) {
      body.appendChild(
        make('span', 'content-link__desc', block.description)
      );
    }

    if (url) {
      try {
        body.appendChild(
          make(
            'span',
            'content-link__host',
            new URL(url, window.location.href).hostname.replace(
              /^www\./,
              ''
            )
          )
        );
      } catch (error) {
        body.appendChild(
          make('span', 'content-link__host', url)
        );
      }
    }

    card.appendChild(body);

    if (!url) {
      card.removeAttribute('href');
    }

    figure.appendChild(card);
    renderMediaCaption(figure, block, path);
    return figure;
  };

  var renderBlocks = function (container, blocks, path) {
    if (!container) {
      return;
    }

    container.textContent = '';
    container.setAttribute('data-content-blocks', '');
    container.setAttribute('data-block-path', path);

    var source = Array.isArray(blocks) ? blocks : [];

    source.forEach(function (block, index) {
      if (!block || typeof block !== 'object') {
        return;
      }

      var type = block.type === 'text' ? 'paragraph' : block.type;

      if (!editRequested) {
        if (
          (type === 'paragraph' || type === 'heading') &&
          !String(block.text || '').trim()
        ) {
          return;
        }

        if (
          type === 'quote' &&
          !String(block.text || '').trim() &&
          !String(block.cite || '').trim()
        ) {
          return;
        }

        if (type === 'callout' && !String(block.text || '').trim()) {
          return;
        }

        if (
          (type === 'image' && !block.src) ||
          (type === 'video' && !block.url) ||
          (type === 'audio' && !block.url) ||
          (type === 'link' && !block.url)
        ) {
          return;
        }
      }

      var blockPath = path + '.' + index;
      var wrapper = make(
        'div',
        'content-block content-block--' + type
      );
      wrapper.setAttribute('data-content-block', '');
      wrapper.setAttribute('data-edit-row', 'contentBlock');
      wrapper.setAttribute('data-edit-index', String(index));
      wrapper.setAttribute('data-block-index', String(index));
      wrapper.setAttribute('data-block-kind', type || '');
      wrapper.setAttribute('data-block-path', blockPath);

      if (type === 'paragraph') {
        var paragraph = make('p', null, block.text || '');
        markEdit(paragraph, blockPath + '.text');
        paragraph.setAttribute('data-edit-placeholder', 'write something');
        wrapper.appendChild(paragraph);
      } else if (type === 'heading') {
        var heading = make('h3', null, block.text || '');
        markEdit(heading, blockPath + '.text');
        heading.setAttribute('data-edit-placeholder', 'add a heading');
        wrapper.appendChild(heading);
      } else if (type === 'quote') {
        var quote = make('blockquote');
        var quoteText = make('p', null, block.text || '');
        markEdit(quoteText, blockPath + '.text');
        quoteText.setAttribute('data-edit-placeholder', 'add a quote');
        quote.appendChild(quoteText);

        if (block.cite || editRequested) {
          var cite = make('footer', null, block.cite || '');
          markEdit(cite, blockPath + '.cite');
          cite.setAttribute('data-edit-placeholder', 'add a source');
          quote.appendChild(cite);
        }

        wrapper.appendChild(quote);
      } else if (type === 'callout') {
        var callout = make('div', 'callout');
        var calloutText = make('p', null, block.text || '');
        markEdit(calloutText, blockPath + '.text');
        calloutText.setAttribute('data-edit-placeholder', 'add a callout');
        callout.appendChild(calloutText);
        wrapper.appendChild(callout);
      } else if (type === 'divider') {
        wrapper.appendChild(make('hr'));
      } else if (type === 'image') {
        wrapper.appendChild(renderImageBlock(block, blockPath));
      } else if (type === 'video') {
        wrapper.appendChild(renderVideoBlock(block, blockPath));
      } else if (type === 'audio') {
        wrapper.appendChild(renderAudioBlock(block, blockPath));
      } else if (type === 'link') {
        wrapper.appendChild(renderLinkBlock(block, blockPath));
      } else {
        return;
      }

      container.appendChild(wrapper);
    });

    if (!container.children.length && editRequested) {
      container.appendChild(
        make(
          'p',
          'content-blocks__empty',
          'No blocks yet. Add one from the editor.'
        )
      );
    }
  };

  var renderCustomSections = function (content) {
    var paneInner = document.querySelector('.pane__inner');

    if (!paneInner || !content) {
      return;
    }

    Array.prototype.slice
      .call(document.querySelectorAll('[data-custom-section]'))
      .forEach(function (node) {
        node.remove();
      });

    var end = paneInner.querySelector('[data-end-note]');
    var list = customSectionList(content);

    list.forEach(function (item) {
      var section = item.section;
      var node = make('section', 'chapter chapter--custom');
      node.id = item.id;
      node.setAttribute('data-section', '');
      node.setAttribute('data-custom-section', item.id);
      node.setAttribute('data-custom-index', String(item.index));

      var titleId = item.id + '-title';
      var heading = make('h2', null, section.title || 'Section');
      heading.id = titleId;
      markEdit(
        heading,
        'customSections.' + item.index + '.title'
      );
      node.setAttribute('aria-labelledby', titleId);
      node.appendChild(heading);

      if (section.lede || editRequested) {
        var lede = make(
          'p',
          'chapter__lede',
          section.lede || ''
        );
        markEdit(lede, 'customSections.' + item.index + '.lede');
        lede.setAttribute('data-edit-placeholder', 'add a description');
        lede.hidden = !section.lede;
        node.appendChild(lede);
      }

      var blocks = make('div', 'content-blocks');
      renderBlocks(
        blocks,
        section.blocks,
        'customSections.' + item.index + '.blocks'
      );
      node.appendChild(blocks);
      paneInner.insertBefore(node, end || null);
    });
  };

  var applySectionVisibility = function (content) {
    content = content || currentContent;

    if (!content) {
      return;
    }

    var hidden = Array.isArray(content.hiddenSections)
      ? content.hiddenSections
      : [];
    var ids = sectionKeys.concat(
      customSectionList(content).map(function (item) {
        return item.id;
      })
    );

    ids.forEach(function (key) {
      var node = document.getElementById(key);

      if (node && node.classList.contains('chapter')) {
        node.hidden = hidden.indexOf(key) !== -1;
      }
    });

    refreshSectionNavigation(content);
  };

  var applySectionOrder = function (order, customSections) {
    var paneInner = document.querySelector('.pane__inner');
    var end = paneInner && paneInner.querySelector('[data-end-note]');

    if (!paneInner) {
      return;
    }

    normalizeSectionOrder(order, customSections).forEach(function (key) {
      var section = document.getElementById(key);

      if (section && section.classList.contains('chapter')) {
        paneInner.insertBefore(section, end || null);
      }
    });

    refreshSectionNavigation(currentContent);
  };

  var applySiteContent = function (content) {
    if (!content || typeof content !== 'object') {
      return;
    }

    applyProfile(content.profile);
    applySections(content.sections);
    applyNotes(content.notes);
    renderWork(content.work, content.focus);
    renderFocus(content.focus);
    renderToolkit(content.toolkit);
    renderAbout(content.about);
    applyContact(content.contact, content.profile);
    renderCustomSections(content);
    applySectionOrder(content.sectionOrder, content.customSections);
    applySectionVisibility(content);
  };

  var renderCaseStudyMessage = function (
    title,
    message,
    item,
    profileName
  ) {
    var container = document.querySelector('[data-case-study]');

    if (!container) {
      return;
    }

    clearChildren(container);

    var head = make('header', 'doc-head');
    head.appendChild(make('h1', null, title));

    if (message) {
      head.appendChild(make('p', 'doc-head__summary', message));
    }

    container.appendChild(head);

    var nav = make('nav', 'doc-nav');
    nav.setAttribute('aria-label', 'Case study navigation');

    var back = make('a', null, '← back to selected work');
    back.href = '../index.html#work';
    nav.appendChild(back);

    var contact = make('a', null, 'discuss a project →');
    contact.href = '../index.html#contact';
    nav.appendChild(contact);

    container.appendChild(nav);
    document.title =
      title + ' — ' + (profileName || 'Julius E. Chandra');

    var file = document.querySelector('[data-case-file]');

    if (file) {
      file.textContent =
        (item && item.slug ? item.slug : 'case-study') + '.md';
    }
  };

  var applyCaseStudy = function (content) {
    var container = document.querySelector('[data-case-study]');

    if (!container) {
      return;
    }

    var profile = content.profile || {};
    var profileName = profile.name || 'Julius E. Chandra';
    var params = new URLSearchParams(window.location.search);
    var requestedSlug = params.get('slug') || '';
    var items = Array.isArray(content.work) ? content.work : [];
    var item = null;

    items.forEach(function (entry) {
      if (
        !item &&
        entry &&
        ((entry.slug && entry.slug === requestedSlug) ||
          slugify(entry.title, '') === requestedSlug)
      ) {
        item = entry;
      }
    });

    if (!item) {
      renderCaseStudyMessage(
        'Case study not found',
        'This case study does not exist yet. Head back to selected work to see what is available.',
        null,
        profileName
      );
      return;
    }

    var study = item.caseStudy;

    if (!study || typeof study !== 'object') {
      renderCaseStudyMessage(
        item.title || 'Case study in progress',
        item.summary || 'The write-up is being prepared.',
        item,
        profileName
      );
      return;
    }

    var title = item.title || 'Case study';
    var summary = study.summary || item.summary || '';
    var sections = Array.isArray(study.sections)
      ? study.sections
      : [];
    var workIndex = items.indexOf(item);
    var sectionIds = sections.map(function (section, index) {
      return section.id
        ? slugify(section.id, 'section-' + (index + 1))
        : slugify(section.title, 'section-' + (index + 1));
    });

    var meta = make('dl', 'doc-meta');

    [
      ['role', 'role', study.role],
      ['timeline', 'timeline', study.timeline],
      ['stack', 'stack', study.stack],
      ['status', 'status', study.status || item.status]
    ].forEach(function (pair) {
      var wrap = make('div');
      wrap.appendChild(make('dt', null, pair[0]));
      var value = pair[2] || '';
      var dd = make('dd', null, value || (editRequested ? '' : '—'));
      markEdit(
        dd,
        'work.' + workIndex + '.caseStudy.' + pair[1]
      );
      dd.setAttribute('data-edit-placeholder', 'add ' + pair[0]);
      wrap.appendChild(dd);
      meta.appendChild(wrap);
    });

    var toc = make('div', 'doc-toc');
    toc.appendChild(make('span', 'doc-toc__label', '~ contents'));

    sections.forEach(function (section, index) {
      var link = make(
        'a',
        null,
        section.title || 'section ' + (index + 1)
      );
      link.href = '#' + sectionIds[index];
      toc.appendChild(link);
    });

    clearChildren(container);

    var head = make('header', 'doc-head');
    var caseTitle = make('h1', null, title);
    markEdit(caseTitle, 'work.' + workIndex + '.title');
    head.appendChild(caseTitle);

    if (summary || editRequested) {
      var caseSummary = make(
        'p',
        'doc-head__summary',
        summary || ''
      );
      markEdit(
        caseSummary,
        'work.' + workIndex + '.caseStudy.summary'
      );
      caseSummary.setAttribute(
        'data-edit-placeholder',
        'add a case-study summary'
      );
      caseSummary.hidden = !summary;
      head.appendChild(caseSummary);
    }

    var caseCoverSrc = item.cover && mediaSrc(item.cover.src);

    if (caseCoverSrc) {
      var caseCover = make('figure', 'doc-cover');
      var caseCoverImage = make('img', 'doc-cover__image');
      caseCoverImage.src = caseCoverSrc;
      caseCoverImage.alt = item.cover.alt || '';
      caseCoverImage.loading = 'lazy';
      caseCoverImage.decoding = 'async';
      caseCoverImage.referrerPolicy = 'no-referrer';
      caseCoverImage.addEventListener('error', function () {
        caseCover.hidden = true;
      });
      caseCover.appendChild(caseCoverImage);

      if (item.cover.caption) {
        caseCover.appendChild(
          make('figcaption', null, item.cover.caption)
        );
      }

      head.appendChild(caseCover);
    }

    head.appendChild(meta);

    var linksLine = null;

    if (
      (Array.isArray(study.links) && study.links.length) ||
      editRequested
    ) {
      linksLine = make('p', 'tool-line');
      linksLine.setAttribute(
        'data-edit-case-links',
        String(workIndex)
      );

      (Array.isArray(study.links) ? study.links : []).forEach(
        function (link, linkIndex) {
          if (!link || !link.url) {
            return;
          }

          var url = safeUrl(link.url);

          if (!url) {
            return;
          }

          var arrow = make('span', 'arrow', '→');
          arrow.setAttribute('aria-hidden', 'true');
          linksLine.appendChild(arrow);

          var anchor = make('a', null, link.label || link.url);
          anchor.href = url;
          markEdit(
            anchor,
            'work.' +
              workIndex +
              '.caseStudy.links.' +
              linkIndex +
              '.label'
          );
          anchor.setAttribute(
            'data-edit-link',
            'work.' +
              workIndex +
              '.caseStudy.links.' +
              linkIndex +
              '.url'
          );

          if (/^https?:/i.test(url)) {
            anchor.target = '_blank';
            anchor.rel = 'noreferrer noopener';
          }

          linksLine.appendChild(anchor);
        }
      );

      if (linksLine.children.length || editRequested) {
        head.appendChild(linksLine);
      }
    }

    if (sections.length) {
      head.appendChild(toc);
    }

    container.appendChild(head);

    sections.forEach(function (section, index) {
      var block = make('section', 'chapter');
      block.id = sectionIds[index];
      block.setAttribute('data-edit-row', 'caseStudySections');
      block.setAttribute('data-edit-index', String(index));
      block.setAttribute(
        'data-edit-section',
        String(workIndex) + '.' + String(index)
      );

      var heading = make(
        'h2',
        null,
        section.title || 'Section ' + (index + 1)
      );
      markEdit(
        heading,
        'work.' +
          workIndex +
          '.caseStudy.sections.' +
          index +
          '.title'
      );
      block.appendChild(heading);

      (Array.isArray(section.paragraphs)
        ? section.paragraphs
        : []
      ).forEach(function (text, paragraphIndex) {
        if (!text && !editRequested) {
          return;
        }

        var paragraph = make('p', null, text || '');
        markEdit(
          paragraph,
          'work.' +
            workIndex +
            '.caseStudy.sections.' +
            index +
            '.paragraphs.' +
            paragraphIndex
        );
        paragraph.setAttribute(
          'data-edit-placeholder',
          'write a paragraph'
        );
        block.appendChild(paragraph);
      });

      if (Array.isArray(section.bullets) && section.bullets.length) {
        var list = make('ul');

        section.bullets.forEach(function (text, bulletIndex) {
          var bullet = make('li');
          var bulletText = make('span', null, text || '');
          markEdit(
            bulletText,
            'work.' +
              workIndex +
              '.caseStudy.sections.' +
              index +
              '.bullets.' +
              bulletIndex
          );
          bulletText.setAttribute(
            'data-edit-placeholder',
            'add a bullet'
          );
          bullet.appendChild(bulletText);
          list.appendChild(bullet);
        });

        block.appendChild(list);
      }

      if (section.callout) {
        var callout = make('div', 'callout');
        var calloutText = make('p', null, section.callout);
        markEdit(
          calloutText,
          'work.' +
            workIndex +
            '.caseStudy.sections.' +
            index +
            '.callout'
        );
        callout.appendChild(calloutText);
        block.appendChild(callout);
      }

      var sectionBlocks = Array.isArray(section.blocks)
        ? section.blocks
        : [];

      if (sectionBlocks.length || editRequested) {
        var blocksWrap = make('div', 'content-blocks');
        renderBlocks(
          blocksWrap,
          sectionBlocks,
          'work.' +
            workIndex +
            '.caseStudy.sections.' +
            index +
            '.blocks'
        );
        block.appendChild(blocksWrap);
      }

      container.appendChild(block);
    });

    if (!sections.length) {
      container.appendChild(
        make('p', 'chapter__lede', 'The write-up is being prepared.')
      );
    }

    var nav = make('nav', 'doc-nav');
    nav.setAttribute('aria-label', 'Case study navigation');

    var back = make('a', null, '← back to selected work');
    back.href = '../index.html#work';
    nav.appendChild(back);

    var contact = make('a', null, 'discuss this project →');
    contact.href = '../index.html#contact';
    nav.appendChild(contact);

    container.appendChild(nav);

    document.title = title + ' — ' + profileName;

    if (summary) {
      setMeta('name', 'description', summary);
    }

    setMeta('property', 'og:title', title + ' — ' + profileName);

    if (summary) {
      setMeta('property', 'og:description', summary);
    }

    var file = document.querySelector('[data-case-file]');

    if (file) {
      file.textContent =
        (item.slug || slugify(item.title, 'case-study')) + '.md';
    }
  };

  var currentContent = null;

  var publishContent = function (content) {
    currentContent = content;

    if (document.querySelector('[data-work-list]')) {
      applySiteContent(content);
    }

    if (document.querySelector('[data-case-study]')) {
      applyCaseStudy(content);
    }

    document.dispatchEvent(
      new CustomEvent('portfolio:content', {
        detail: content
      })
    );
  };

  window.portfolio = {
    get content() {
      return currentContent;
    },
    setContent: publishContent,
    applySiteContent: applySiteContent,
    applyCaseStudy: applyCaseStudy,
    applyProfile: applyProfile,
    applySections: applySections,
    applyNotes: applyNotes,
    renderWork: renderWork,
    renderFocus: renderFocus,
    renderToolkit: renderToolkit,
    renderAbout: renderAbout,
    applyContact: applyContact,
    renderBlocks: renderBlocks,
    renderCustomSections: renderCustomSections,
    applySectionOrder: applySectionOrder,
    applySectionVisibility: applySectionVisibility,
    normalizeSectionOrder: normalizeSectionOrder,
    slugify: slugify,
    safeUrl: safeUrl,
    safeMediaUrl: safeMediaUrl,
    mediaSrc: mediaSrc,
    parseVideo: parseVideo,
    parseAudio: parseAudio
  };

  if (contentUrl) {
    fetch(contentUrl, { cache: 'no-cache' })
      .then(function (response) {
        if (!response.ok) {
          throw new Error('Content request failed');
        }

        return response.json();
      })
      .then(function (content) {
        publishContent(content);
      })
      .catch(function () {
        if (document.querySelector('[data-case-study]')) {
          renderCaseStudyMessage(
            'Case study unavailable',
            'The case study could not be loaded right now. Please try again shortly.',
            null,
            'Julius E. Chandra'
          );
        }
      });
  }
})();
