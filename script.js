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

  /* ---------- terminal page context ---------- */

  var body = document.body;
  var isSubpage = Boolean(body.dataset.page && body.dataset.page !== 'home');
  var homeUrl = body.dataset.home || 'index.html';
  var backUrl = body.dataset.back || homeUrl + '#overview';

  /* ---------- pane scroll / progress ---------- */

  var pane = document.querySelector('[data-pane]');
  var progressBar = document.querySelector('[data-progress]');
  var scrollTicking = false;

  /* ---------- navigation rail ---------- */

  var NAV_BREAKPOINT = 900;
  var navRail = document.querySelector('[data-nav-rail]');
  var navSections = document.querySelector('[data-nav-sections]');
  var navBackdrop = document.querySelector('[data-nav-backdrop]');
  var navToggle = document.querySelector('[data-nav-toggle]');
  var navClose = document.querySelector('[data-nav-close]');
  var navOpen = false;
  var navLastFocus = null;
  var navTicking = false;

  var syncNavInert = function () {
    if (!navRail) {
      return;
    }

    navRail.inert =
      window.innerWidth <= NAV_BREAKPOINT && !navOpen;
  };

  syncNavInert();

  var updateNavActive = function () {
    if (!pane || !navSections) {
      return;
    }

    var items = navSections.querySelectorAll('[data-nav-target]');

    if (!items.length) {
      return;
    }

    var paneRect = pane.getBoundingClientRect();
    var scrollable = pane.scrollHeight - pane.clientHeight;
    var atBottom =
      scrollable > 4 &&
      pane.scrollTop + pane.clientHeight >= pane.scrollHeight - 4;
    var current = null;

    items.forEach(function (item) {
      var target = document.getElementById(
        item.getAttribute('data-nav-target')
      );

      if (!target || target.hidden) {
        return;
      }

      if (target.getBoundingClientRect().top - paneRect.top <= 96) {
        current = item;
      }
    });

    if (atBottom) {
      current = items[items.length - 1];
    } else if (!current) {
      current = items[0];
    }

    items.forEach(function (item) {
      var active = item === current;
      item.classList.toggle('is-active', active);

      if (active) {
        item.setAttribute('aria-current', 'true');
      } else {
        item.removeAttribute('aria-current');
      }
    });
  };

  var requestNavActive = function () {
    if (navTicking) {
      return;
    }

    navTicking = true;
    window.requestAnimationFrame(function () {
      updateNavActive();
      navTicking = false;
    });
  };

  var closeNav = function (restoreFocus) {
    if (!navOpen) {
      return;
    }

    navOpen = false;
    body.classList.remove('nav-open');
    syncNavInert();

    if (navBackdrop) {
      navBackdrop.hidden = true;
    }

    if (navToggle) {
      navToggle.setAttribute('aria-expanded', 'false');
    }

    if (
      restoreFocus !== false &&
      navToggle &&
      window.innerWidth <= NAV_BREAKPOINT
    ) {
      navToggle.focus();
    } else if (
      restoreFocus !== false &&
      navLastFocus &&
      navLastFocus.focus
    ) {
      navLastFocus.focus();
    }
  };

  var openNav = function () {
    if (!navRail || navOpen) {
      return;
    }

    if (dismissCommand) {
      dismissCommand();
    }

    navOpen = true;
    navLastFocus = document.activeElement;
    body.classList.add('nav-open');
    syncNavInert();

    if (navBackdrop) {
      navBackdrop.hidden = false;
    }

    if (navToggle) {
      navToggle.setAttribute('aria-expanded', 'true');
    }

    var first = navSections
      ? navSections.querySelector('a, button')
      : null;

    if (first) {
      first.focus();
    } else if (navClose) {
      navClose.focus();
    }
  };

  if (navToggle) {
    navToggle.addEventListener('click', function () {
      if (navOpen) {
        closeNav();
      } else {
        openNav();
      }
    });
  }

  if (navClose) {
    navClose.addEventListener('click', function () {
      closeNav();
    });
  }

  if (navBackdrop) {
    navBackdrop.addEventListener('click', function () {
      closeNav();
    });
  }

  if (navRail) {
    navRail.addEventListener('keydown', function (event) {
      if (event.key !== 'Tab' || !navOpen) {
        return;
      }

      var focusable = navRail.querySelectorAll(
        'a[href], button:not([disabled])'
      );

      if (!focusable.length) {
        return;
      }

      var first = focusable[0];
      var last = focusable[focusable.length - 1];

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    });
  }

  window.addEventListener('resize', function () {
    syncNavInert();

    if (window.innerWidth > NAV_BREAKPOINT && navOpen) {
      closeNav(false);
    }

    requestNavActive();
  });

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

  if (pane) {
    pane.addEventListener('scroll', requestScrollState, {
      passive: true
    });

    pane.addEventListener('scroll', requestNavActive, {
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
          updateNavActive();
        });
      }
    }

    updateNavActive();
  }

  if (navSections) {
    navSections.addEventListener('click', function (event) {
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

      if (window.innerWidth <= NAV_BREAKPOINT) {
        closeNav(false);

        if (pane) {
          pane.focus({ preventScroll: true });
        }
      } else {
        requestNavActive();
      }
    });
  }

  /* ---------- command bar / theme / copy ---------- */

  var composer = document.querySelector('[data-composer]');
  var commandInput = document.querySelector('[data-command-input]');
  var suggestions = document.querySelector('[data-suggestions]');
  var helpPanel = document.querySelector('[data-command-help]');
  var commandStatus = document.querySelector('[data-command-status]');
  var copyStatus = document.querySelector('[data-copy-status]');
  var statusTarget = commandStatus || copyStatus;
  var statusTimer = null;
  var errorTimer = null;
  var activeSuggestion = -1;
  var emptySuggestion = null;
  var commandButtons = [];
  var commandRegistry = [];

  var setStatus = function (message, isError) {
    if (!statusTarget) {
      return;
    }

    statusTarget.textContent = message || '';
    statusTarget.classList.toggle('is-error', Boolean(isError));
    window.clearTimeout(statusTimer);
    window.clearTimeout(errorTimer);

    if (message) {
      statusTimer = window.setTimeout(function () {
        statusTarget.textContent = '';
      }, 4200);
    }

    if (composer) {
      composer.classList.toggle('is-error', Boolean(isError));

      if (isError) {
        errorTimer = window.setTimeout(function () {
          composer.classList.remove('is-error');
        }, 900);
      }
    }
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

  document.addEventListener('click', function (event) {
    var button = event.target.closest('[data-copy-email]');

    if (!button) {
      return;
    }

    event.preventDefault();
    copyPageEmail().then(function (copied) {
      setStatus(
        copied
          ? 'copied email'
          : 'copy failed - select the address manually',
        !copied
      );
    });
  });

  var THEME_KEY = 'jcTheme';
  var themeQuery = window.matchMedia('(prefers-color-scheme: dark)');
  var themeMetas = document.querySelectorAll('meta[name="theme-color"]');
  var themeIcons = document.querySelectorAll(
    'link[rel="icon"][href*="favicon"]'
  );

  themeMetas.forEach(function (meta) {
    meta.setAttribute('data-theme-media', meta.getAttribute('media') || '');
  });

  themeIcons.forEach(function (icon) {
    icon.setAttribute('data-theme-media', icon.getAttribute('media') || '');
  });

  var activeTheme = function () {
    var manual = document.documentElement.dataset.theme;

    if (manual === 'terminal' || manual === 'powershell') {
      return manual;
    }

    return themeQuery.matches ? 'terminal' : 'powershell';
  };

  var storedTheme = function () {
    try {
      var value = window.localStorage.getItem(THEME_KEY);

      return value === 'terminal' || value === 'powershell'
        ? value
        : 'auto';
    } catch (error) {
      return 'auto';
    }
  };

  var syncThemeAssets = function (theme) {
    themeMetas.forEach(function (meta) {
      var original = meta.getAttribute('data-theme-media') || '';

      if (theme === 'auto') {
        if (original) {
          meta.setAttribute('media', original);
        } else {
          meta.removeAttribute('media');
        }

        return;
      }

      var isDark = original.indexOf('dark') !== -1;
      var active = theme === 'terminal' ? isDark : !isDark;

      meta.setAttribute('media', active ? 'all' : 'not all');
    });

    themeIcons.forEach(function (icon) {
      var original = icon.getAttribute('data-theme-media') || '';

      if (theme === 'auto') {
        if (original) {
          icon.setAttribute('media', original);
        } else {
          icon.removeAttribute('media');
        }

        return;
      }

      var isDark =
        (icon.getAttribute('href') || '').indexOf('favicon-terminal') !== -1;
      var active = theme === 'terminal' ? isDark : !isDark;

      icon.setAttribute('media', active ? 'all' : 'not all');
    });
  };

  var applyTheme = function (value) {
    var theme =
      value === 'terminal' || value === 'powershell' ? value : 'auto';

    if (theme === 'auto') {
      document.documentElement.removeAttribute('data-theme');
    } else {
      document.documentElement.dataset.theme = theme;
    }

    try {
      if (theme === 'auto') {
        window.localStorage.removeItem(THEME_KEY);
      } else {
        window.localStorage.setItem(THEME_KEY, theme);
      }
    } catch (error) {
      // Storage is optional.
    }

    syncThemeAssets(theme);
    return theme;
  };

  var themeOrder = ['auto', 'terminal', 'powershell'];

  var nextTheme = function () {
    var index = themeOrder.indexOf(storedTheme());
    return themeOrder[(index + 1) % themeOrder.length];
  };

  var themeLabel = function (theme) {
    if (theme === 'terminal') {
      return 'terminal';
    }

    if (theme === 'powershell') {
      return 'powershell';
    }

    return 'auto (currently ' + activeTheme() + ')';
  };

  syncThemeAssets(storedTheme());

  /* ---------- command registry ---------- */

  var GITHUB_FALLBACK = 'https://github.com/juliusechndr';
  var COMMAND_GROUPS = [
    { kind: 'jump', title: 'Navigate' },
    { kind: 'work', title: 'Case studies' },
    { kind: 'contact', title: 'Contact' },
    { kind: 'terminal', title: 'Terminal' }
  ];
  var KIND_LABELS = {
    jump: 'jump',
    work: 'case study',
    contact: 'contact',
    terminal: 'terminal'
  };
  var COMMAND_ALIASES = {
    overview: ['home', 'top', 'start'],
    work: ['projects', 'case studies', 'portfolio'],
    focus: ['approach', 'what i do'],
    toolkit: ['skills', 'stack', 'tools'],
    about: ['bio', 'whoami'],
    contact: ['hire', 'connect', 'reach out']
  };
  var COMMAND_JUMP_DESCRIPTIONS = {
    overview: 'jump back to the top of the portfolio',
    work: 'view selected work',
    focus: 'see how I build and secure systems',
    toolkit: 'see languages, tools, and practices',
    about: 'read the short version',
    contact: 'go to contact details'
  };

  var normalizeCommand = function (value) {
    return String(value || '')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim();
  };

  var editDistance = function (first, second) {
    var a = String(first || '');
    var b = String(second || '');
    var previous = [];

    for (var j = 0; j <= b.length; j += 1) {
      previous[j] = j;
    }

    for (var i = 1; i <= a.length; i += 1) {
      var current = [i];

      for (var k = 1; k <= b.length; k += 1) {
        var cost = a.charAt(i - 1) === b.charAt(k - 1) ? 0 : 1;
        current[k] = Math.min(
          previous[k] + 1,
          current[k - 1] + 1,
          previous[k - 1] + cost
        );
      }

      previous = current;
    }

    return previous[b.length];
  };

  var isSubsequence = function (needle, haystack) {
    var index = 0;

    for (var i = 0; i < haystack.length && index < needle.length; i += 1) {
      if (haystack.charAt(i) === needle.charAt(index)) {
        index += 1;
      }
    }

    return index === needle.length;
  };

  var commandMatchScore = function (needle, entry) {
    if (!needle) {
      return 0;
    }

    var command = normalizeCommand(entry.command);
    var aliases = (entry.aliases || []).map(normalizeCommand);
    var search = normalizeCommand(
      command +
        ' ' +
        aliases.join(' ') +
        ' ' +
        (entry.description || '') +
        ' ' +
        (entry.keywords || '')
    );
    var first = command.split(' ')[0];

    if (command === needle) {
      return 1;
    }

    if (aliases.indexOf(needle) !== -1) {
      return 1;
    }

    if (command.indexOf(needle) === 0) {
      return 2;
    }

    for (var a = 0; a < aliases.length; a += 1) {
      if (aliases[a].indexOf(needle) === 0) {
        return 3;
      }
    }

    if (first.indexOf(needle) === 0) {
      return 3;
    }

    if (
      command.indexOf(needle) !== -1 ||
      aliases.join(' ').indexOf(needle) !== -1
    ) {
      return 4;
    }

    if (search.indexOf(needle) !== -1) {
      return 5;
    }

    if (needle.length >= 2) {
      var distance = editDistance(needle, first);

      if (distance <= 2) {
        return 10 + distance;
      }

      if (isSubsequence(needle, first)) {
        return 20;
      }
    }

    return 999;
  };

  var hasMeaningfulValue = function (value) {
    if (typeof value === 'string') {
      return value.trim().length > 0;
    }

    if (typeof value === 'number' || typeof value === 'boolean') {
      return true;
    }

    if (Array.isArray(value)) {
      return value.some(hasMeaningfulValue);
    }

    if (value && typeof value === 'object') {
      return Object.keys(value).some(function (key) {
        return key !== 'type' && key !== 'id' && hasMeaningfulValue(value[key]);
      });
    }

    return false;
  };

  var hasCaseStudyContent = function (item) {
    var study = item && item.caseStudy;

    if (!study || typeof study !== 'object' || !Array.isArray(study.sections)) {
      return false;
    }

    return study.sections.some(function (section) {
      return (
        section &&
        Array.isArray(section.blocks) &&
        section.blocks.some(function (block) {
          return Boolean(block) && hasMeaningfulValue(block);
        })
      );
    });
  };

  var caseStudyHref = function (slug) {
    var base =
      (body.dataset.page || 'home') === 'case-study'
        ? ''
        : body.dataset.home && body.dataset.home.indexOf('..') === 0
          ? '../'
          : '';

    return (
      base +
      'work/case-study.html?slug=' +
      encodeURIComponent(slug) +
      (editRequested ? '&edit=1' : '')
    );
  };

  var buildCommandRegistry = function (content) {
    var list = [];
    var contact = getContentContact(content);
    var email = looksLikeEmail(contact.email);
    var github = safeUrl(contact.github) || GITHUB_FALLBACK;

    var add = function (options) {
      list.push({
        command: normalizeCommand(options.command),
        usage: options.usage || options.command,
        description: options.description || '',
        kind: options.kind || 'action',
        aliases: options.aliases || [],
        keywords: options.keywords || '',
        sectionId: options.sectionId || '',
        email: options.email || '',
        url: options.url || '',
        href: options.href || ''
      });
    };

    if (content && model && model.moduleList) {
      var entries = [
        {
          id: 'overview',
          title: 'Overview'
        }
      ].concat(
        model
          .moduleList(content)
          .filter(function (entry) {
            return !entry.hidden;
          })
          .map(function (entry) {
            return {
              id: entry.id,
              title: entry.title,
              lede: entry.lede
            };
          })
      );

      entries.forEach(function (entry) {
        add({
          command: entry.id,
          usage: entry.id,
          description:
            COMMAND_JUMP_DESCRIPTIONS[entry.id] ||
            'jump to ' + (entry.title || entry.id),
          kind: 'jump',
          aliases: COMMAND_ALIASES[entry.id] || [],
          keywords: [entry.title, entry.lede].join(' '),
          sectionId: entry.id
        });
      });

      model.workItems(content).forEach(function (found) {
        var item = found && found.item;

        if (!item || !item.title) {
          return;
        }

        var slug = item.slug || slugify(item.title, 'case-study');
        var href = '';

        if (hasCaseStudyContent(item)) {
          href = caseStudyHref(slug);
        } else if (item.caseStudyUrl) {
          href = safeUrl(item.caseStudyUrl);
        }

        if (!href) {
          return;
        }

        add({
          command: 'open ' + slug,
          usage: 'open ' + slug,
          description: 'read case study: ' + item.title,
          kind: 'work',
          keywords: [item.title, item.summary, (item.tags || []).join(' ')].join(
            ' '
          ),
          href: href
        });
      });
    } else {
      [
        ['overview', 'jump back to the top of the portfolio'],
        ['work', 'view selected work'],
        ['contact', 'go to contact details']
      ].forEach(function (pair) {
        add({
          command: pair[0],
          description: pair[1],
          kind: 'jump',
          aliases: COMMAND_ALIASES[pair[0]] || [],
          sectionId: pair[0]
        });
      });
    }

    if (email) {
      add({
        command: 'email',
        description: 'open an email to Julius',
        kind: 'contact',
        aliases: ['mail'],
        keywords: 'mail mailto write message',
        email: email
      });

      add({
        command: 'copy-email',
        description: 'copy the email address',
        kind: 'contact',
        aliases: ['copy'],
        keywords: 'clipboard email address'
      });
    }

    add({
      command: 'github',
      description: 'open the GitHub profile in a new tab',
      kind: 'contact',
      aliases: ['gh'],
      keywords: 'code repositories source profile',
      url: github
    });

    add({
      command: 'theme',
      usage: 'theme [auto|terminal|powershell]',
      description: 'switch between auto, Terminal, and PowerShell',
      kind: 'terminal',
      keywords: 'appearance colors dark blue green'
    });

    add({
      command: 'help',
      usage: 'help',
      description: 'show this command reference',
      kind: 'terminal',
      aliases: ['commands', '?']
    });

    add({
      command: 'clear',
      usage: 'clear',
      description: 'clear the prompt and status line',
      kind: 'terminal',
      aliases: ['cls']
    });

    if (body.dataset.back) {
      add({
        command: 'back',
        usage: 'back',
        description:
          (body.dataset.page || 'home') === 'case-study'
            ? 'return to selected work'
            : 'return to the portfolio',
        kind: 'jump',
        aliases: ['return']
      });
    }

    return list;
  };

  var findExactCommand = function (value) {
    var needle = normalizeCommand(value);
    var found = null;

    commandRegistry.forEach(function (entry) {
      if (found) {
        return;
      }

      var names = [entry.command].concat(entry.aliases || []);

      if (names.indexOf(needle) !== -1) {
        found = entry;
      }
    });

    return found;
  };

  var bestCommandMatch = function (value) {
    var needle = normalizeCommand(value);
    var best = null;
    var bestScore = 999;

    commandRegistry.forEach(function (entry) {
      var score = commandMatchScore(needle, entry);

      if (score < bestScore) {
        bestScore = score;
        best = entry;
      }
    });

    return bestScore < 999 && best ? best.command : '';
  };

  var renderHelpPanel = function () {
    if (!helpPanel) {
      return;
    }

    while (helpPanel.firstChild) {
      helpPanel.removeChild(helpPanel.firstChild);
    }

    var head = document.createElement('div');
    head.className = 'command-help__head';
    var title = document.createElement('strong');
    title.textContent = 'command reference';
    var hint = document.createElement('span');
    hint.textContent = 'Type a command or choose one below.';
    head.appendChild(title);
    head.appendChild(hint);
    helpPanel.appendChild(head);

    var grid = document.createElement('div');
    grid.className = 'command-help__grid';
    var columns = [
      document.createElement('div'),
      document.createElement('div')
    ];
    columns[0].className = 'command-help__column';
    columns[1].className = 'command-help__column';

    COMMAND_GROUPS.forEach(function (group) {
      var entries = commandRegistry.filter(function (entry) {
        return entry.kind === group.kind;
      });

      if (!entries.length) {
        return;
      }

      var section = document.createElement('section');
      section.className = 'command-help__group';
      var heading = document.createElement('h3');
      heading.textContent = group.title;
      section.appendChild(heading);

      entries.forEach(function (entry) {
        var button = document.createElement('button');
        button.type = 'button';
        button.className = 'command-help__item';
        button.setAttribute('data-command', entry.command);
        button.setAttribute('data-help-command', entry.command);

        var commandText = document.createElement('span');
        commandText.className = 'command-help__cmd';
        commandText.textContent = entry.usage;

        var description = document.createElement('span');
        description.className = 'command-help__desc';
        description.textContent = entry.description;

        button.appendChild(commandText);
        button.appendChild(description);
        section.appendChild(button);
      });

      var columnIndex =
        group.kind === 'contact' || group.kind === 'terminal' ? 1 : 0;
      columns[columnIndex].appendChild(section);
    });

    grid.appendChild(columns[0]);
    grid.appendChild(columns[1]);
    helpPanel.appendChild(grid);
  };

  var renderCommandSuggestions = function (content) {
    if (!suggestions) {
      return;
    }

    var wasFocused = document.activeElement === commandInput;
    var wasOpen = !suggestions.hidden;
    var query = commandInput ? commandInput.value : '';

    commandRegistry = buildCommandRegistry(content);
    commandButtons = [];
    activeSuggestion = -1;

    while (suggestions.firstChild) {
      suggestions.removeChild(suggestions.firstChild);
    }

    emptySuggestion = document.createElement('div');
    emptySuggestion.className = 'suggestion__empty';
    emptySuggestion.setAttribute('role', 'option');
    emptySuggestion.setAttribute('aria-disabled', 'true');
    emptySuggestion.textContent = 'No matching command. Try "help" for the full list.';
    emptySuggestion.hidden = true;

    commandRegistry.forEach(function (entry, index) {
      var button = document.createElement('button');
      button.type = 'button';
      button.className = 'suggestion';
      button.id = 'command-option-' + index;
      button.setAttribute('role', 'option');
      button.setAttribute('aria-selected', 'false');
      button.setAttribute('data-command', entry.command);
      button.setAttribute('data-command-index', String(index));
      button.setAttribute('data-kind', entry.kind);
      button.hidden = true;

      var commandText = document.createElement('span');
      commandText.className = 'suggestion__cmd';
      commandText.textContent = entry.command;

      var description = document.createElement('span');
      description.className = 'suggestion__desc';
      description.textContent = entry.description;

      var kind = document.createElement('span');
      kind.className = 'suggestion__kind';
      kind.textContent = KIND_LABELS[entry.kind] || entry.kind;

      button.appendChild(commandText);
      button.appendChild(description);
      button.appendChild(kind);
      suggestions.appendChild(button);
      commandButtons.push(button);
    });

    suggestions.appendChild(emptySuggestion);
    renderHelpPanel();

    if (wasFocused && wasOpen && (!helpPanel || helpPanel.hidden)) {
      openSuggestions(query);
    } else if (!wasFocused && commandInput) {
      suggestions.hidden = true;
      commandInput.setAttribute('aria-expanded', 'false');
    }
  };

  /* ---------- suggestion and help panels ---------- */

  var visibleSuggestions = function () {
    if (!suggestions) {
      return [];
    }

    return Array.prototype.slice
      .call(suggestions.querySelectorAll('[data-command]'))
      .filter(function (button) {
        return !button.hidden;
      });
  };

  var setActiveSuggestion = function (index) {
    var visible = visibleSuggestions();

    commandButtons.forEach(function (button) {
      button.classList.remove('is-active');
      button.setAttribute('aria-selected', 'false');
    });

    if (index < 0 || index >= visible.length) {
      activeSuggestion = -1;

      if (commandInput) {
        commandInput.removeAttribute('aria-activedescendant');
      }

      return;
    }

    activeSuggestion = index;
    visible[index].classList.add('is-active');
    visible[index].setAttribute('aria-selected', 'true');
    visible[index].scrollIntoView({ block: 'nearest' });

    if (commandInput) {
      commandInput.setAttribute('aria-activedescendant', visible[index].id);
    }
  };

  var closeHelp = function () {
    if (helpPanel) {
      helpPanel.hidden = true;
    }
  };

  var closeSuggestions = function () {
    if (suggestions) {
      suggestions.hidden = true;
    }

    if (commandInput) {
      commandInput.setAttribute('aria-expanded', 'false');
      commandInput.removeAttribute('aria-activedescendant');
    }

    setActiveSuggestion(-1);
  };

  var openSuggestions = function (query) {
    if (!suggestions || !commandInput) {
      return;
    }

    var needle = normalizeCommand(query);
    var visibleCount = 0;

    closeHelp();

    var records = commandButtons.map(function (button, index) {
      var entry =
        commandRegistry[Number(button.getAttribute('data-command-index'))] ||
        {};
      var score = commandMatchScore(needle, entry);

      return {
        button: button,
        index: index,
        score: score,
        show: !needle || score < 999
      };
    });

    records.sort(function (first, second) {
      return first.score - second.score || first.index - second.index;
    });

    records.forEach(function (record) {
      if (emptySuggestion) {
        suggestions.insertBefore(record.button, emptySuggestion);
      } else {
        suggestions.appendChild(record.button);
      }

      record.button.hidden = !record.show;

      if (record.show) {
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

  var openHelp = function () {
    if (!helpPanel) {
      return;
    }

    closeSuggestions();
    renderHelpPanel();
    helpPanel.hidden = false;
    setStatus('');
  };

  /* ---------- command execution ---------- */

  var openCommand = function () {
    if (!composer || !commandInput) {
      return;
    }

    if (navOpen) {
      closeNav(false);
    }

    commandInput.focus();
    openSuggestions(commandInput.value);
    setStatus('');
  };

  var dismissCommand = function () {
    closeSuggestions();
    closeHelp();

    if (commandInput) {
      commandInput.blur();
    }
  };

  var finishCommand = function (message) {
    if (commandInput) {
      commandInput.value = '';
      commandInput.blur();
    }

    closeSuggestions();
    closeHelp();

    if (message) {
      setStatus(message);
    }
  };

  var handleThemeCommand = function (value) {
    var themeArg = value.indexOf(' ') === -1 ? '' : value.slice(6).trim();
    var next;

    if (!themeArg) {
      next = applyTheme(nextTheme());
    } else if (themeArg === 'terminal' || themeArg === 'dark') {
      next = applyTheme('terminal');
    } else if (themeArg === 'powershell' || themeArg === 'light') {
      next = applyTheme('powershell');
    } else if (themeArg === 'auto' || themeArg === 'system') {
      next = applyTheme('auto');
    } else {
      setStatus('theme: use auto, terminal, or powershell', true);

      if (commandInput) {
        commandInput.select();
      }

      return;
    }

    finishCommand('theme: ' + themeLabel(next));
  };

  var runCommand = function (raw) {
    var value = String(raw || '').trim().toLowerCase();

    value = value.replace(/^[\s/$>]+/, '');
    value = value.replace(/\s+/g, ' ');

    if (!value) {
      closeSuggestions();
      closeHelp();
      return;
    }

    if (value === 'theme' || value.indexOf('theme ') === 0) {
      handleThemeCommand(value);
      return;
    }

    if (value.indexOf('open ') === 0) {
      var study = findExactCommand(value);

      if (study && study.href) {
        finishCommand('opening case study');
        window.location.href = study.href;
        return;
      }

      setStatus('case study not found: ' + value.slice(5), true);

      if (commandInput) {
        commandInput.select();
      }

      return;
    }

    var entry = findExactCommand(value);

    if (!entry) {
      var guess = bestCommandMatch(value);
      setStatus(
        'command not found: ' +
          value +
          (guess
            ? '. did you mean ' + guess + '?'
            : '. type help to see commands.'),
        true
      );

      if (commandInput) {
        commandInput.select();
      }

      return;
    }

    if (entry.sectionId) {
      scrollToSection(entry.sectionId);
      finishCommand('opened ' + entry.command);
      return;
    }

    if (entry.command === 'back') {
      window.location.href = backUrl;
      return;
    }

    if (entry.command === 'github') {
      window.open(entry.url || GITHUB_FALLBACK, '_blank', 'noopener');
      finishCommand('opened github');
      return;
    }

    if (entry.command === 'email') {
      window.location.href = 'mailto:' + entry.email;
      finishCommand('opened email');
      return;
    }

    if (entry.command === 'copy-email') {
      copyPageEmail().then(function (copied) {
        if (copied) {
          finishCommand('copied email');
        } else {
          setStatus('copy failed - select the address manually', true);
        }
      });
      return;
    }

    if (entry.command === 'help') {
      if (commandInput) {
        commandInput.value = '';
      }

      openHelp();
      return;
    }

    if (entry.command === 'clear') {
      if (commandInput) {
        commandInput.value = '';
        commandInput.blur();
      }

      closeSuggestions();
      closeHelp();
      setStatus('');
    }
  };

  /* ---------- command bar events ---------- */

  if (composer && commandInput) {
    composer.addEventListener('submit', function (event) {
      event.preventDefault();
      runCommand(commandInput.value);
    });

    commandInput.addEventListener('input', function () {
      closeHelp();
      openSuggestions(commandInput.value);
    });

    commandInput.addEventListener('focus', function () {
      closeHelp();
      openSuggestions(commandInput.value);
    });

    commandInput.addEventListener('click', function () {
      closeHelp();
      openSuggestions(commandInput.value);
    });

    commandInput.addEventListener('keydown', function (event) {
      var isOpen = Boolean(suggestions && !suggestions.hidden);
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
      } else if (event.key === 'Tab') {
        if (isOpen && activeSuggestion >= 0 && visible[activeSuggestion]) {
          event.preventDefault();
          commandInput.value = visible[activeSuggestion].dataset.command;
          openSuggestions(commandInput.value);
          setActiveSuggestion(-1);
        }
      } else if (event.key === 'Enter') {
        if (event.isComposing) {
          return;
        }

        event.preventDefault();

        if (isOpen && activeSuggestion >= 0 && visible[activeSuggestion]) {
          runCommand(visible[activeSuggestion].dataset.command);
        } else {
          runCommand(commandInput.value);
        }
      } else if (event.key === 'Escape') {
        event.preventDefault();

        if (helpPanel && !helpPanel.hidden) {
          closeHelp();
        } else if (isOpen) {
          closeSuggestions();
        } else if (commandInput.value) {
          commandInput.value = '';
          setStatus('');
        } else {
          commandInput.blur();
        }
      }
    });

    composer.addEventListener('focusout', function () {
      window.setTimeout(function () {
        if (composer.contains(document.activeElement)) {
          return;
        }

        closeSuggestions();
        closeHelp();
      }, 140);
    });

    if (suggestions) {
      suggestions.addEventListener('click', function (event) {
        var button = event.target.closest('[data-command]');

        if (button) {
          event.preventDefault();
          runCommand(button.getAttribute('data-command'));
        }
      });
    }

    if (helpPanel) {
      helpPanel.addEventListener('click', function (event) {
        var button = event.target.closest('[data-help-command]');

        if (button) {
          event.preventDefault();
          runCommand(button.getAttribute('data-help-command'));
        }
      });
    }

    document.addEventListener('click', function (event) {
      var opener = event.target.closest('[data-command-open]');

      if (opener) {
        event.preventDefault();
        openCommand();
        return;
      }

      if (!composer.contains(event.target)) {
        closeSuggestions();
        closeHelp();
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
        openCommand();
        return;
      }

      if (typing) {
        return;
      }

      if (event.key === '/') {
        event.preventDefault();
        openCommand();
      } else if (event.key === 'Escape') {
        if (navOpen) {
          closeNav();
        } else {
          closeSuggestions();
          closeHelp();
        }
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
  var model = window.portfolioModel || {
    normalizeContent: function (content) {
      return content;
    },
    moduleList: function () {
      return [];
    },
    workLists: function () {
      return [];
    },
    workItems: function () {
      return [];
    },
    focusRows: function () {
      return [];
    },
    findWorkItem: function () {
      return null;
    },
    slugify: function (value, fallback) {
      return String(value || fallback || 'section');
    }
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

    markEdit(
      document.querySelector('[data-response-note]'),
      'notes.response'
    );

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

      if (item.caseStudy && (editRequested || hasCaseStudyContent(item))) {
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

    var email = looksLikeEmail(contact.email);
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
    work: 'selected projects and case studies',
    focus: 'how I build and secure systems',
    toolkit: 'languages, tools, and practices',
    about: 'the short version',
    contact: 'get in touch'
  };

  var DEFAULT_GITHUB_URL = 'https://github.com/juliusechndr';

  var looksLikeEmail = function (value) {
    var email = typeof value === 'string' ? value.trim() : '';

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      return '';
    }

    var domain = email.split('@').pop().toLowerCase();

    if (
      domain === 'localhost' ||
      /(^|\.)example\.(com|org|net)$/.test(domain) ||
      /\.(invalid|test|localhost)$/.test(domain)
    ) {
      return '';
    }

    return email;
  };

  var getContentContact = function (content) {
    var info = {
      email: '',
      github: '',
      githubLabel: '',
      status: ''
    };

    if (!content || !model || !model.moduleList) {
      return info;
    }

    model.moduleList(content).forEach(function (entry) {
      entry.module.blocks.forEach(function (block) {
        if (!block || block.type !== 'contactCard') {
          return;
        }

        if (!info.email) {
          info.email = String(block.email || '').trim();
        }

        if (!info.github) {
          info.github = String(block.github || '').trim();
        }

        if (!info.githubLabel) {
          info.githubLabel = String(block.githubLabel || '').trim();
        }

        if (!info.status) {
          info.status = String(block.status || '').trim();
        }
      });
    });

    return info;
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
    model.moduleList(content).forEach(function (entry) {
      if (entry.hidden) {
        return;
      }

      var link = make('a', 'jump-link');
      link.href = '#' + entry.id;
      link.appendChild(make('span', 'jump-link__cmd', entry.id));
      link.appendChild(
        make(
          'span',
          'jump-link__desc',
          sectionDescriptions[entry.id] || entry.title || 'section'
        )
      );

      var arrow = make('span', 'jump-link__arrow', '\u2192');
      arrow.setAttribute('aria-hidden', 'true');
      link.appendChild(arrow);
      container.appendChild(link);
    });
  };

  var renderHeroActions = function (content) {
    var container = document.querySelector('[data-hero-actions]');

    if (!container || !content) {
      return;
    }

    var contact = getContentContact(content);
    var email = looksLikeEmail(contact.email);
    var github = safeUrl(contact.github) || DEFAULT_GITHUB_URL;
    var ids = model
      .moduleList(content)
      .filter(function (entry) {
        return !entry.hidden;
      })
      .map(function (entry) {
        return entry.id;
      });

    clearChildren(container);

    var addAction = function (label, href, options) {
      options = options || {};

      var link = make(
        'a',
        'action' + (options.primary ? ' action--primary' : '')
      );
      link.href = href;
      link.appendChild(document.createTextNode(label + ' '));

      var icon = make('span', null, options.icon || '\u2192');
      icon.setAttribute('aria-hidden', 'true');
      link.appendChild(icon);

      if (options.external) {
        link.target = '_blank';
        link.rel = 'noreferrer noopener';
      }

      container.appendChild(link);
    };

    if (ids.indexOf('work') !== -1) {
      addAction('View selected work', '#work', {
        primary: true,
        icon: '\u2192'
      });
    }

    if (email) {
      addAction('Email me', 'mailto:' + email, { icon: '\u2192' });
    } else if (ids.indexOf('contact') !== -1) {
      addAction('Get in touch', '#contact', { icon: '\u2192' });
    } else if (ids.indexOf('about') !== -1) {
      addAction('About Julius', '#about', { icon: '\u2192' });
    }

    if (github) {
      addAction('GitHub', github, {
        icon: '\u2197',
        external: true
      });
    }
  };

  var refreshCommandSuggestions = function (content) {
    renderCommandSuggestions(content);
  };

  var renderNavRail = function (content) {
    if (!navSections) {
      return;
    }

    var page = body.dataset.page || 'home';
    var padIndex = function (index) {
      var value = String(index + 1);
      return value.length < 2 ? '0' + value : value;
    };

    var addItem = function (options) {
      var link = make('a', 'nav-item');
      link.href = options.href;

      if (options.target) {
        link.setAttribute('data-nav-target', options.target);
      }

      if (options.index) {
        link.appendChild(
          make('span', 'nav-item__index', options.index)
        );
      }

      link.appendChild(
        make('span', 'nav-item__label', options.label)
      );
      navSections.appendChild(link);
    };

    navSections.textContent = '';

    if (page === 'case-study') {
      addItem({
        href: '../index.html#work',
        index: '\u2190',
        label: 'selected work'
      });
      addItem({
        href: '../index.html#overview',
        index: '01',
        label: 'overview'
      });
      addItem({
        href: '../index.html#contact',
        index: '02',
        label: 'contact'
      });

      var toc = document.querySelector('.doc-toc');
      var tocLinks = toc
        ? toc.querySelectorAll('a[href^="#"]')
        : [];

      if (tocLinks.length) {
        navSections.appendChild(
          make('p', 'nav-rail__group', 'contents')
        );

        Array.prototype.forEach.call(tocLinks, function (link, index) {
          var id = link.getAttribute('href').slice(1);
          addItem({
            href: '#' + id,
            target: id,
            index: padIndex(index),
            label: link.textContent
          });
        });
      }

      updateNavActive();
      return;
    }

    if (page === 'notfound') {
      addItem({
        href: 'index.html#overview',
        index: '01',
        label: 'overview'
      });
      addItem({
        href: 'index.html#work',
        index: '02',
        label: 'selected work'
      });
      addItem({
        href: 'index.html#contact',
        index: '03',
        label: 'contact'
      });
      return;
    }

    var entries = [{ id: 'overview', title: 'Overview' }].concat(
      model.moduleList(content).filter(function (entry) {
        return !entry.hidden;
      })
    );

    entries.forEach(function (entry, index) {
      addItem({
        href: '#' + entry.id,
        target: entry.id,
        index: padIndex(index),
        label: entry.title || entry.id
      });
    });

    updateNavActive();
  };

  var refreshSectionNavigation = function (content) {
    if (!content) {
      return;
    }

    renderOverviewLinks(content);
    refreshCommandSuggestions(content);
    renderNavRail(content);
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

  var renderWorkListBlock = function (block, path) {
    var list = make('div', 'work-list');
    var items = Array.isArray(block.items) ? block.items : [];
    var categories = {};

    model.focusRows(currentContent).forEach(function (entry) {
      var row = entry.row;

      if (row && row.label) {
        categories[row.label] = row;
      }
    });

    list.setAttribute('data-work-list', '');
    list.setAttribute('data-block-path', path);

    if (!items.length) {
      var empty = make('div', 'work-empty');

      if (editRequested) {
        empty.appendChild(
          make('p', null, 'No projects yet. Use + project in the editor.')
        );
      } else {
        var emptyPrompt = make('span', 'work-empty__prompt', '~');
        emptyPrompt.setAttribute('aria-hidden', 'true');
        empty.appendChild(emptyPrompt);
        empty.appendChild(
          make(
            'p',
            null,
            'The first case studies are being written. Code and experiments are on GitHub.'
          )
        );
      }

      list.appendChild(empty);
      return list;
    }

    items.forEach(function (item, index) {
      if (!item || !item.title) {
        return;
      }

      var itemPath = path + '.items.' + index;
      var category = String(item.category || 'build');
      var categoryRow = categories[category];
      var secure =
        Boolean(categoryRow && categoryRow.secure) ||
        category.toLowerCase() === 'secure';
      var card = make('article', 'work-item');

      card.dataset.category = category;
      card.setAttribute('data-edit-row', 'work');
      card.setAttribute('data-edit-index', String(index));
      card.setAttribute('data-work-list-path', path);
      card.setAttribute('data-work-item-path', itemPath);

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
      markEdit(title, itemPath + '.title');
      head.appendChild(title);

      var categoryTag = make(
        'span',
        'tag ' + (secure ? 'tag--secure' : 'tag--build'),
        '[' + category + ']'
      );
      categoryTag.setAttribute('data-edit-category', String(index));
      categoryTag.setAttribute('data-work-list-path', path);
      head.appendChild(categoryTag);
      body.appendChild(head);

      var summary = make('p', 'work-item__desc', item.summary || '');
      markEdit(summary, itemPath + '.summary');
      summary.setAttribute('data-edit-placeholder', 'add a summary');
      summary.hidden = !item.summary;
      body.appendChild(summary);

      var meta = make('div', 'work-item__meta');
      var tagsText = Array.isArray(item.tags) ? item.tags.join(' · ') : '';
      var tags = make('span', null, tagsText);
      markEdit(tags, itemPath + '.tags', 'list');
      tags.setAttribute('data-edit-placeholder', 'add tags');
      tags.hidden = !tagsText;
      meta.appendChild(tags);

      var status = make('span', 'work-item__status', item.status || '');
      markEdit(status, itemPath + '.status');
      status.setAttribute('data-edit-placeholder', 'add a status');
      status.hidden = !item.status;
      meta.appendChild(status);

      var link = null;

      if (item.caseStudy && (editRequested || hasCaseStudyContent(item))) {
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

    return list;
  };

  var renderKvListBlock = function (block, path, kind) {
    var list = make('dl', 'kv-list');
    var rows = Array.isArray(block.rows) ? block.rows : [];

    list.setAttribute('data-' + kind + '-list', '');
    list.setAttribute('data-block-path', path);

    rows.forEach(function (row, index) {
      if (!row || !row.label) {
        return;
      }

      var rowPath = path + '.rows.' + index;
      var rowNode = make(
        'div',
        'kv-row' + (kind === 'focus' && row.secure ? ' kv-row--secure' : '')
      );
      rowNode.setAttribute('data-edit-row', kind);
      rowNode.setAttribute('data-edit-index', String(index));
      rowNode.setAttribute('data-list-path', path);

      var label = make('dt', null, row.label);
      markEdit(label, rowPath + '.label');
      rowNode.appendChild(label);

      var values = Array.isArray(row.items)
        ? row.items.join(' · ')
        : Array.isArray(row.values)
          ? row.values.join(' · ')
          : '';
      var value = make('dd', null, values);
      markEdit(
        value,
        rowPath + (Array.isArray(row.items) ? '.items' : '.values'),
        'list'
      );
      value.setAttribute(
        'data-edit-placeholder',
        kind === 'focus' ? 'add focus items' : 'add tools'
      );
      rowNode.appendChild(value);
      list.appendChild(rowNode);
    });

    if (!rows.length && editRequested) {
      list.appendChild(
        make(
          'p',
          'content-blocks__empty',
          kind === 'focus'
            ? 'No focus rows yet.'
            : 'No toolkit rows yet.'
        )
      );
    }

    return list;
  };

  var renderPrinciplesBlock = function (block, path) {
    var line = make('p', 'principles-line');
    var mark = make('span', 'prompt-mark', '>');
    mark.setAttribute('aria-hidden', 'true');
    line.appendChild(mark);

    var items = Array.isArray(block.items) ? block.items.filter(Boolean) : [];
    var text = items.join(' · ');

    if (text && !/[.!?]$/.test(text)) {
      text += '.';
    }

    var span = make('span', null, ' ' + text);
    markEdit(span, path + '.items', 'list');
    span.setAttribute('data-edit-placeholder', 'add principles');
    line.appendChild(span);
    line.setAttribute('data-principles-path', path);
    line.hidden = !text && !editRequested;
    return line;
  };

  var renderContactCardBlock = function (block, path) {
    var card = make('div', 'contact-lines');
    var rawEmail = String(block.email || '').trim();
    var email = looksLikeEmail(rawEmail);
    var shownEmail = editRequested ? rawEmail : email;
    var githubUrl = safeUrl(block.github);
    var githubLabel =
      block.githubLabel ||
      (githubUrl
        ? githubUrl.replace(/^https?:\/\//i, '').replace(/\/$/, '')
        : '');
    var status = String(block.status || '').trim();

    card.setAttribute('data-contact-card', '');
    card.setAttribute('data-block-path', path);

    if (shownEmail || editRequested) {
      var emailRow = make('div', 'contact-line');
      var emailArrow = make('span', 'arrow', '→');
      emailArrow.setAttribute('aria-hidden', 'true');
      emailRow.appendChild(emailArrow);
      emailRow.appendChild(
        make('span', 'contact-line__key', 'email')
      );

      var emailLink = make('a', 'contact-line__value');
      emailLink.textContent = shownEmail || 'add email';

      if (email) {
        emailLink.href = 'mailto:' + email;
      }

      markEdit(emailLink, path + '.email', 'email');
      emailLink.setAttribute('data-edit-placeholder', 'add email');
      emailRow.appendChild(emailLink);

      var copyButton = make(
        'button',
        'copy-btn',
        '[copy]'
      );
      copyButton.type = 'button';
      copyButton.setAttribute('data-copy-email', email);
      copyButton.setAttribute('data-contact-copy', '');
      copyButton.setAttribute('aria-label', 'Copy email address');
      copyButton.hidden = !email;
      emailRow.appendChild(copyButton);
      card.appendChild(emailRow);
    }

    if (githubUrl || githubLabel || editRequested) {
      var githubRow = make('div', 'contact-line');
      var githubArrow = make('span', 'arrow', '→');
      githubArrow.setAttribute('aria-hidden', 'true');
      githubRow.appendChild(githubArrow);
      githubRow.appendChild(
        make('span', 'contact-line__key', 'github')
      );

      var githubLink = make(
        'a',
        'contact-line__value',
        githubLabel || 'add github'
      );

      if (githubUrl) {
        githubLink.href = githubUrl;
        githubLink.target = '_blank';
        githubLink.rel = 'noreferrer noopener';
      }

      markEdit(githubLink, path + '.githubLabel');
      githubLink.setAttribute(
        'data-edit-link',
        path + '.github'
      );
      githubLink.setAttribute('data-contact-github-path', path);
      githubLink.setAttribute(
        'data-edit-placeholder',
        'add github'
      );
      githubRow.appendChild(githubLink);
      githubRow.appendChild(
        make('span', 'contact-line__meta', '↗')
      );
      card.appendChild(githubRow);
    }

    if (status || editRequested) {
      var statusRow = make('div', 'contact-line');
      var statusArrow = make('span', 'arrow', '→');
      statusArrow.setAttribute('aria-hidden', 'true');
      statusRow.appendChild(statusArrow);
      statusRow.appendChild(
        make('span', 'contact-line__key', 'status')
      );

      var statusValue = make(
        'span',
        'contact-line__value',
        status || ''
      );
      markEdit(statusValue, path + '.status');
      statusValue.setAttribute('data-edit-placeholder', 'add status');
      statusRow.appendChild(statusValue);

      var statusMeta = make(
        'span',
        'contact-line__meta'
      );
      var dot = make('span', 'status-dot');
      dot.setAttribute('aria-hidden', 'true');
      statusMeta.appendChild(dot);
      statusMeta.appendChild(document.createTextNode('now'));
      statusRow.appendChild(statusMeta);
      card.appendChild(statusRow);
    }

    (Array.isArray(block.links) ? block.links : []).forEach(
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
        extraRow.setAttribute('data-list-path', path);

        var arrow = make('span', 'arrow', '→');
        arrow.setAttribute('aria-hidden', 'true');
        extraRow.appendChild(arrow);

        var label = make(
          'span',
          'contact-line__key',
          link.label || 'link'
        );
        markEdit(label, path + '.links.' + index + '.label');
        extraRow.appendChild(label);

        var anchor = make(
          'a',
          'contact-line__value',
          link.value || link.url
        );
        anchor.href = url;
        markEdit(anchor, path + '.links.' + index + '.value');
        anchor.setAttribute(
          'data-edit-link',
          path + '.links.' + index + '.url'
        );

        if (/^https?:/i.test(url)) {
          anchor.target = '_blank';
          anchor.rel = 'noreferrer noopener';
        }

        extraRow.appendChild(anchor);
        card.appendChild(extraRow);
      }
    );

    return card;
  };

  var renderNoteBlock = function (block, path) {
    var line = make('p', 'tool-line tool-line--note');
    var tilde = make('span', 'tilde', '~');
    tilde.setAttribute('aria-hidden', 'true');
    line.appendChild(tilde);

    var text = make('span', null, block.text || '');
    markEdit(text, path + '.text');
    text.setAttribute('data-edit-placeholder', 'add a note');
    line.appendChild(text);
    line.hidden = !block.text && !editRequested;
    return line;
  };

  var renderLinkLineBlock = function (block, path) {
    var line = make('p', 'tool-line');
    var arrow = make('span', 'arrow', '→');
    arrow.setAttribute('aria-hidden', 'true');
    line.appendChild(arrow);

    var url = safeUrl(block.url);
    var label = make('a', null, block.label || block.url || 'link');

    if (url) {
      label.href = url;

      if (/^https?:/i.test(url)) {
        label.target = '_blank';
        label.rel = 'noreferrer noopener';
      }
    }

    markEdit(label, path + '.label');
    label.setAttribute('data-edit-placeholder', 'add a link');
    line.appendChild(label);

    var note = make('span', 'muted', block.note || '');
    markEdit(note, path + '.note');
    note.setAttribute('data-edit-placeholder', 'add a label');
    note.hidden = !block.note && !editRequested;
    line.appendChild(note);
    line.setAttribute('data-link-line-path', path);
    return line;
  };

  var renderBulletsBlock = function (block, path) {
    var list = make('ul', 'content-bullets');
    var items = Array.isArray(block.items) ? block.items : [];

    list.setAttribute('data-bullet-list', '');
    list.setAttribute('data-block-path', path);

    items.forEach(function (text, index) {
      var item = make('li');
      var span = make('span', null, text || '');
      markEdit(span, path + '.items.' + index);
      span.setAttribute('data-edit-placeholder', 'add a bullet');
      item.appendChild(span);
      list.appendChild(item);
    });

    if (!items.length && editRequested) {
      list.appendChild(
        make('li', 'content-blocks__empty', 'No bullets yet.')
      );
    }

    return list;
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

        if (
          (type === 'focusList' || type === 'toolkitList') &&
          !(Array.isArray(block.rows) ? block.rows.length : 0)
        ) {
          return;
        }

        if (
          type === 'bullets' &&
          !(Array.isArray(block.items) ? block.items.length : 0)
        ) {
          return;
        }

        if (
          type === 'contactCard' &&
          !block.email &&
          !block.github &&
          !block.status &&
          !(Array.isArray(block.links) ? block.links.length : 0)
        ) {
          return;
        }

        if (type === 'linkLine' && !safeUrl(block.url)) {
          return;
        }

        if (
          type === 'note' &&
          !String(block.text || '').trim()
        ) {
          return;
        }

        if (
          type === 'principles' &&
          !(Array.isArray(block.items) ? block.items.filter(Boolean).length : 0)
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
      } else if (type === 'workList') {
        wrapper.appendChild(renderWorkListBlock(block, blockPath));
      } else if (type === 'focusList') {
        wrapper.appendChild(
          renderKvListBlock(block, blockPath, 'focus')
        );
      } else if (type === 'toolkitList') {
        wrapper.appendChild(
          renderKvListBlock(block, blockPath, 'toolkit')
        );
      } else if (type === 'principles') {
        wrapper.appendChild(renderPrinciplesBlock(block, blockPath));
      } else if (type === 'contactCard') {
        wrapper.appendChild(renderContactCardBlock(block, blockPath));
      } else if (type === 'note') {
        wrapper.appendChild(renderNoteBlock(block, blockPath));
      } else if (type === 'linkLine') {
        wrapper.appendChild(renderLinkLineBlock(block, blockPath));
      } else if (type === 'bullets') {
        wrapper.appendChild(renderBulletsBlock(block, blockPath));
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

  var renderModules = function (content) {
    var container = document.querySelector('[data-modules]');

    if (!container || !content) {
      return;
    }

    clearChildren(container);

    model.moduleList(content).forEach(function (entry) {
      var section = make('section', 'chapter');
      section.id = entry.id;
      section.setAttribute('data-section', '');
      section.setAttribute('data-module', entry.id);
      section.setAttribute('data-module-id', entry.id);
      section.setAttribute('data-module-index', String(entry.index));
      section.hidden = entry.hidden;

      var titleId = entry.id + '-title';
      var heading = make('h2', null, entry.title);
      heading.id = titleId;
      markEdit(
        heading,
        'modules.' + entry.index + '.title'
      );
      section.setAttribute('aria-labelledby', titleId);
      section.appendChild(heading);

      if (entry.lede || editRequested) {
        var lede = make('p', 'chapter__lede', entry.lede || '');
        markEdit(
          lede,
          'modules.' + entry.index + '.lede'
        );
        lede.setAttribute('data-edit-placeholder', 'add a description');
        lede.hidden = !entry.lede;
        section.appendChild(lede);
      }

      var blocks = make('div', 'content-blocks');
      renderBlocks(
        blocks,
        entry.module.blocks,
        'modules.' + entry.index + '.blocks'
      );
      section.appendChild(blocks);
      container.appendChild(section);
    });

    if (!container.children.length && editRequested) {
      container.appendChild(
        make(
          'p',
          'chapter__lede',
          'No sections yet. Add a content section from the editor.'
        )
      );
    }
  };

  var applySiteContent = function (content) {
    if (!content || typeof content !== 'object') {
      return;
    }

    applyProfile(content.profile);
    applyNotes(content.notes);
    renderHeroActions(content);
    renderModules(content);
    refreshSectionNavigation(content);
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

    var actions = make('div', 'hero-actions');
    var back = make('a', 'action action--primary', 'Back to selected work →');
    back.href = '../index.html#work';
    actions.appendChild(back);

    var contact = make('a', 'action', 'Get in touch →');
    contact.href = '../index.html#contact';
    actions.appendChild(contact);

    container.appendChild(actions);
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
    var entry = model.findWorkItem(content, requestedSlug);

    if (!entry) {
      renderCaseStudyMessage(
        'Case study not found',
        'This case study does not exist yet. Head back to selected work to see what is available.',
        null,
        profileName
      );
      return;
    }

    var item = entry.item;
    var workPath = entry.path;
    var study = item.caseStudy;

    if (
      !study ||
      typeof study !== 'object' ||
      (!editRequested && !hasCaseStudyContent(item))
    ) {
      renderCaseStudyMessage(
        item.title || 'Case study in progress',
        item.summary || 'The write-up is being prepared.',
        item,
        profileName
      );
      return;
    }

    var studyPath = workPath + '.caseStudy';
    var title = item.title || 'Case study';
    var summary = study.summary || item.summary || '';
    var sections = Array.isArray(study.sections)
      ? study.sections
      : [];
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
      markEdit(dd, studyPath + '.' + pair[1]);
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
    markEdit(caseTitle, workPath + '.title');
    head.appendChild(caseTitle);

    if (summary || editRequested) {
      var caseSummary = make(
        'p',
        'doc-head__summary',
        summary || ''
      );
      markEdit(caseSummary, studyPath + '.summary');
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
      linksLine.setAttribute('data-edit-case-links', workPath);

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
            studyPath + '.links.' + linkIndex + '.label'
          );
          anchor.setAttribute(
            'data-edit-link',
            studyPath + '.links.' + linkIndex + '.url'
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
      var sectionPath =
        studyPath + '.sections.' + index;
      block.id = sectionIds[index];
      block.setAttribute('data-edit-row', 'caseStudySections');
      block.setAttribute('data-edit-index', String(index));
      block.setAttribute('data-work-path', workPath);
      block.setAttribute('data-case-study-path', studyPath);

      var heading = make(
        'h2',
        null,
        section.title || 'Section ' + (index + 1)
      );
      markEdit(heading, sectionPath + '.title');
      block.appendChild(heading);

      var blocksWrap = make('div', 'content-blocks');
      renderBlocks(
        blocksWrap,
        section.blocks,
        sectionPath + '.blocks'
      );
      block.appendChild(blocksWrap);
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

    refreshSectionNavigation(content);
  };

  var currentContent = null;

  var publishContent = function (content) {
    content = model.normalizeContent(content);
    currentContent = content;

    if (document.querySelector('[data-modules]')) {
      applySiteContent(content);
    }

    if (document.querySelector('[data-case-study]')) {
      applyCaseStudy(content);
      refreshSectionNavigation(content);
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
    applyNotes: applyNotes,
    renderModules: renderModules,
    refreshNavigation: refreshSectionNavigation,
    renderBlocks: renderBlocks,
    normalizeContent: model.normalizeContent,
    moduleList: model.moduleList,
    workItems: model.workItems,
    focusRows: model.focusRows,
    findWorkItem: model.findWorkItem,
    slugify: slugify,
    safeUrl: safeUrl,
    safeMediaUrl: safeMediaUrl,
    mediaSrc: mediaSrc,
    parseVideo: parseVideo,
    parseAudio: parseAudio
  };

  refreshCommandSuggestions(null);

  if (window.__PORTFOLIO_CONTENT__) {
    publishContent(window.__PORTFOLIO_CONTENT__);
  } else if (contentUrl) {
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
