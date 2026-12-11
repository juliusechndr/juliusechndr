(function () {
  'use strict';

  var VALID = ['christmas', 'cny', 'halloween'];
  var SEASON_KEY = 'jcSeason';
  var forcedSeason = false;
  var CNY_DATES = [
    [2024, 1, 10],
    [2025, 0, 29],
    [2026, 1, 17],
    [2027, 1, 6],
    [2028, 0, 26],
    [2029, 1, 13],
    [2030, 1, 3],
    [2031, 0, 23],
    [2032, 1, 11],
    [2033, 0, 31],
    [2034, 1, 19],
    [2035, 1, 8],
    [2036, 0, 28],
    [2037, 1, 15]
  ];

  var COLORS = {
    k: '#07100c',
    w: '#f3fff8',
    W: '#bfe8cf',
    g: '#7ee787',
    d: '#0b6e4f',
    r: '#ff6b6b',
    R: '#a61b1b',
    y: '#ffd166',
    Y: '#d99b28',
    o: '#ff9e64',
    O: '#d86a2c',
    p: '#b388ff',
    P: '#6d4aff',
    b: '#8b5a2b',
    s: '#9cdcfe',
    c: '#ff8fab',
    v: '#e0aaff',
    l: '#c8facc'
  };

  var SPRITES = {
    tree: [
      '....y....',
      '....y....',
      '...ggg...',
      '..ggggg..',
      '.ggggggg.',
      '..ggggg..',
      '.ggggggg.',
      'ggggggggg',
      '....b....'
    ],
    gift: [
      '..r.r..',
      '.rrrrr.',
      'rrrrrrr',
      '..y.y..',
      '..y.y..',
      'rrrrrrr',
      '.rrrrr.'
    ],
    star: [
      '....y....',
      '....y....',
      '...yyy...',
      'yyyyyyyyy',
      '.yyyyyyy.',
      '..yyyyy..',
      '.yyy.yyy.',
      'yy.....yy'
    ],
    snowflake: [
      '....w....',
      'w...w...w',
      '.w..w..w.',
      '..w.w.w..',
      '...www...',
      'wwww.wwww',
      '...www...',
      '..w.w.w..',
      '.w..w..w.'
    ],
    bell: [
      '...y...',
      '..yyy..',
      '.yyyyy.',
      '.yyyyy.',
      'yyyyyyy',
      '...y...',
      '..yyy..'
    ],
    candyCane: [
      '..rr...',
      '.rwwr..',
      'rwrrr..',
      'rwwr...',
      '.rwwr..',
      '..rrrw.',
      '...rr..'
    ],
    ornament: [
      '..y..',
      '..y..',
      '.rrr.',
      'rrrrr',
      'rrrrr',
      '.rrr.',
      '..r..'
    ],
    snowman: [
      '..w..',
      '.www.',
      '..w..',
      '.www.',
      'wwwww',
      '.www.'
    ],
    holly: [
      'g...g',
      'gg.gg',
      '.ggg.',
      '..r..',
      '.rrr.',
      '..r..'
    ],
    pumpkin: [
      '..o.o..',
      '.ooooo.',
      'ooooooo',
      'ookokoo',
      'ooooooo',
      '.ooooo.',
      '..o.o..'
    ],
    ghost: [
      '..www..',
      '.wwwww.',
      'wwwwwww',
      'wwkwwkw',
      'wwwwwww',
      '.wwwww.',
      '..w.w..'
    ],
    bat: [
      'p.....p',
      'pp.p.pp',
      'ppppppp',
      '.ppppp.',
      '..p.p..'
    ],
    skull: [
      '.wwwww.',
      'wwwwwww',
      'wwkwwkw',
      'wwwwwww',
      '.wwwww.',
      '..www..'
    ],
    candy: [
      '..pp...',
      '.pwwp..',
      'pwppp..',
      'pwwp...',
      '.pwwp..',
      '..pppw.',
      '...pp..'
    ],
    spider: [
      'p.....p',
      '.p.p.p.',
      '..ppp..',
      '...p...',
      '..ppp..',
      '.p.p.p.',
      'p.....p'
    ],
    tombstone: [
      '..ppp..',
      '.ppppp.',
      'ppppppp',
      'ppppppp',
      '.ppppp.',
      '..ppp..'
    ],
    cat: [
      'p..p..p',
      'pp.pp.p',
      '.ppppp.',
      'ppw.pwp',
      'ppppppp',
      '.ppppp.',
      '..p.p..'
    ],
    cauldron: [
      '.ggggg.',
      'ggggggg',
      'ggggggg',
      '.ggggg.',
      '..g.g..',
      '..g.g..'
    ],
    lantern: [
      '....y....',
      '...yyy...',
      '..rrrrr..',
      '.rryryrr.',
      'rrrrrrrrr',
      '.rrrrrrr.',
      '..rrrrr..',
      '....y....',
      '...y.y...'
    ],
    envelope: [
      'rrrrrrr',
      'rwyyywr',
      'rwwywwr',
      'rwwywwr',
      'rrrrrrr',
      '.rrrrr.',
      '..rrr..'
    ],
    coin: [
      '..yyy..',
      '.yyyyy.',
      'yyyoyyy',
      '.yyyyy.',
      '..yyy..'
    ],
    firecracker: [
      '...r...',
      '..rrr..',
      '..rrr..',
      '..rrr..',
      '..rrr..',
      '..yyy..',
      '..yyy..',
      '...y...'
    ],
    blossom: [
      '..r.r..',
      '.rrrrr.',
      'rrrrrrr',
      '.rrrrr.',
      '..r.r..'
    ],
    fish: [
      '...rrr..',
      '.rrrrrr.',
      'rrrorrrr',
      '.rrrrrr.',
      '...rrr..'
    ],
    orange: [
      '...g...',
      '..ooo..',
      '.ooooo.',
      '.ooooo.',
      '..ooo..'
    ],
    fan: [
      '..yyy..',
      '.yyyyy.',
      'yyyyyyy',
      '.yyyyy.',
      '..yyy..',
      '...y...'
    ]
  };

  var SEASONS = {
    christmas: {
      label: 'xmas',
      greeting: 'Merry Christmas',
      ambient: [
        'tree',
        'gift',
        'star',
        'bell',
        'candyCane',
        'ornament',
        'snowman',
        'holly'
      ],
      falling: 'snowflake',
      corners: ['tree', 'gift', 'snowman', 'star']
    },
    halloween: {
      label: 'oct31',
      greeting: 'Happy Halloween',
      ambient: [
        'pumpkin',
        'ghost',
        'skull',
        'candy',
        'spider',
        'tombstone',
        'cat',
        'cauldron'
      ],
      falling: 'bat',
      corners: ['pumpkin', 'ghost', 'bat', 'skull']
    },
    cny: {
      label: 'cny',
      greeting: 'Happy Chinese New Year',
      ambient: [
        'lantern',
        'envelope',
        'coin',
        'firecracker',
        'blossom',
        'fish',
        'orange',
        'fan'
      ],
      falling: 'coin',
      corners: ['lantern', 'envelope', 'coin', 'firecracker']
    }
  };

  var dateOnly = function (date) {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate());
  };

  var inRange = function (today, start, end) {
    return today >= start && today <= end;
  };

  var christmasActive = function (today) {
    var year = today.getFullYear();
    var thisStart = new Date(year, 11, 18);
    var thisEnd = new Date(year + 1, 0, 1, 23, 59, 59, 999);

    if (inRange(today, thisStart, thisEnd)) {
      return true;
    }

    var lastStart = new Date(year - 1, 11, 18);
    var lastEnd = new Date(year, 0, 1, 23, 59, 59, 999);
    return inRange(today, lastStart, lastEnd);
  };

  var halloweenActive = function (today) {
    var year = today.getFullYear();
    return inRange(
      today,
      new Date(year, 9, 24),
      new Date(year, 10, 7, 23, 59, 59, 999)
    );
  };

  var cnyActive = function (today) {
    var active = false;

    CNY_DATES.forEach(function (parts) {
      if (active) {
        return;
      }

      var date = new Date(parts[0], parts[1], parts[2]);
      var start = new Date(date.getTime() - 7 * 86400000);
      var end = new Date(
        date.getTime() + 7 * 86400000 + 86399999
      );

      if (today >= start && today <= end) {
        active = true;
      }
    });

    return active;
  };

  var readSeasonPreference = function () {
    try {
      return (
        window.localStorage.getItem(SEASON_KEY) || ''
      ).toLowerCase();
    } catch (error) {
      return '';
    }
  };

  var writeSeasonPreference = function (value) {
    try {
      if (value === 'auto') {
        window.localStorage.removeItem(SEASON_KEY);
      } else {
        window.localStorage.setItem(SEASON_KEY, value);
      }
    } catch (error) {
      // Storage is optional.
    }
  };

  var detect = function (ignoreSearch) {
    var requested = '';

    if (!ignoreSearch) {
      requested = (
        new URLSearchParams(window.location.search).get('season') || ''
      ).toLowerCase();
    }

    if (VALID.indexOf(requested) !== -1) {
      forcedSeason = true;
      return requested;
    }

    if (requested === 'none' || requested === 'off') {
      return '';
    }

    var stored = readSeasonPreference();

    if (stored === 'none' || stored === 'off') {
      return '';
    }

    if (VALID.indexOf(stored) !== -1) {
      return stored;
    }

    var today = dateOnly(new Date());

    if (christmasActive(today)) {
      return 'christmas';
    }

    if (cnyActive(today)) {
      return 'cny';
    }

    if (halloweenActive(today)) {
      return 'halloween';
    }

    return '';
  };

  var seed = function (text) {
    var value = 2166136261;

    for (var index = 0; index < text.length; index += 1) {
      value ^= text.charCodeAt(index);
      value = Math.imul(value, 16777619);
    }

    return value >>> 0;
  };

  var random = function (state) {
    state.value = (state.value * 1664525 + 1013904223) >>> 0;
    return state.value / 4294967296;
  };

  var makeIcon = function (name, className) {
    var grid = SPRITES[name];

    if (!grid) {
      return null;
    }

    var width = 0;
    var height = grid.length;
    var svg = document.createElementNS(
      'http://www.w3.org/2000/svg',
      'svg'
    );

    grid.forEach(function (row) {
      width = Math.max(width, row.length);
    });

    svg.setAttribute('viewBox', '0 0 ' + width + ' ' + height);
    svg.setAttribute('shape-rendering', 'crispEdges');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    svg.setAttribute('class', 'seasonal-icon-svg');

    grid.forEach(function (row, y) {
      var x = 0;

      while (x < row.length) {
        var char = row.charAt(x);

        if (char === '.' || !COLORS[char]) {
          x += 1;
          continue;
        }

        var run = 1;

        while (
          x + run < row.length &&
          row.charAt(x + run) === char
        ) {
          run += 1;
        }

        var rect = document.createElementNS(
          'http://www.w3.org/2000/svg',
          'rect'
        );
        rect.setAttribute('x', String(x));
        rect.setAttribute('y', String(y));
        rect.setAttribute('width', String(run));
        rect.setAttribute('height', '1');
        rect.setAttribute('fill', COLORS[char]);
        svg.appendChild(rect);
        x += run;
      }
    });

    var icon = document.createElement('span');
    icon.className = 'seasonal-icon ' + (className || '');
    icon.setAttribute('data-sprite', name);
    icon.appendChild(svg);
    icon.__spriteWidth = width;
    icon.__spriteHeight = height;
    return icon;
  };

  var resizeIcon = function (icon, size) {
    icon.style.width = size + 'px';
    icon.style.height =
      Math.round((size * icon.__spriteHeight) / icon.__spriteWidth) + 'px';
  };

  var greetingYear = function (season, today) {
    if (season === 'christmas' && today.getMonth() === 0) {
      return today.getFullYear() - 1;
    }

    return today.getFullYear();
  };

  var greetingSeen = function (key) {
    try {
      return window.sessionStorage.getItem('jcSeasonGreeting') === key;
    } catch (error) {
      return false;
    }
  };

  var rememberGreeting = function (key) {
    try {
      window.sessionStorage.setItem('jcSeasonGreeting', key);
    } catch (error) {
      // Storage is optional; the greeting still appears once per page load.
    }
  };

  var installGreeting = function (root, season, settings) {
    var year = greetingYear(season, new Date());
    var key = season + ':' + year;

    if (!forcedSeason && greetingSeen(key)) {
      return;
    }

    var greeting = document.createElement('aside');
    greeting.className = 'seasonal-greeting';
    greeting.setAttribute('aria-label', 'Seasonal greeting');

    var icon = makeIcon(settings.corners[0], 'seasonal-greeting__icon');

    if (icon) {
      resizeIcon(icon, 26);
      greeting.appendChild(icon);
    }

    var copy = document.createElement('span');
    copy.className = 'seasonal-greeting__copy';
    copy.setAttribute('role', 'status');

    var title = document.createElement('strong');
    title.className = 'seasonal-greeting__title';
    title.textContent = settings.greeting;

    var yearLabel = document.createElement('span');
    yearLabel.className = 'seasonal-greeting__year';
    yearLabel.textContent = String(year);

    var close = document.createElement('button');
    close.className = 'seasonal-greeting__close';
    close.type = 'button';
    close.setAttribute('aria-label', 'Dismiss seasonal greeting');
    close.textContent = '\u00d7';
    close.addEventListener('click', function () {
      greeting.classList.add('is-leaving');
      window.setTimeout(function () {
        greeting.remove();
      }, 220);
    });

    copy.appendChild(title);
    copy.appendChild(yearLabel);
    greeting.appendChild(copy);
    greeting.appendChild(close);
    root.appendChild(greeting);

    if (!forcedSeason) {
      rememberGreeting(key);
    }
  };

  var install = function (season) {
    var settings = SEASONS[season];
    var root = document.querySelector('.pane') || document.body;
    var status = document.querySelector('.statusbar__left');
    var state = { value: seed(season + new Date().toDateString()) };
    var frame = document.createElement('div');
    var overlay = document.createElement('div');
    var count = window.innerWidth <= 780 ? 8 : 16;
    var fallCount = window.innerWidth <= 780 ? 4 : 8;

    document.body.dataset.season = season;

    overlay.className = 'seasonal-overlay';
    overlay.setAttribute('aria-hidden', 'true');
    root.appendChild(overlay);

    frame.className = 'seasonal-frame';
    frame.setAttribute('aria-hidden', 'true');
    ['top', 'bottom', 'left', 'right'].forEach(function (edge) {
      var line = document.createElement('span');
      line.className = 'seasonal-frame__edge seasonal-frame__edge--' + edge;
      frame.appendChild(line);
    });

    settings.corners.forEach(function (name, index) {
      var icon = makeIcon(
        name,
        'seasonal-corner seasonal-corner--' + ['tl', 'tr', 'bl', 'br'][index]
      );

      if (icon) {
        resizeIcon(icon, window.innerWidth <= 780 ? 24 : 34);
        frame.appendChild(icon);
      }
    });

    root.appendChild(frame);
    installGreeting(root, season, settings);

    for (var index = 0; index < count; index += 1) {
      var icon = makeIcon(
        settings.ambient[
          Math.floor(random(state) * settings.ambient.length)
        ],
        'seasonal-icon--bob'
      );

      if (!icon) {
        continue;
      }

      var size = 16 + Math.floor(random(state) * 18);
      resizeIcon(icon, size);
      icon.style.left = (2 + random(state) * 96).toFixed(2) + '%';
      icon.style.top = (8 + random(state) * 84).toFixed(2) + '%';
      icon.style.animationDelay = (random(state) * -16).toFixed(2) + 's';
      icon.style.animationDuration = (12 + random(state) * 14).toFixed(2) + 's';
      overlay.appendChild(icon);
    }

    for (var fall = 0; fall < fallCount; fall += 1) {
      var falling = makeIcon(
        settings.falling,
        season === 'halloween'
          ? 'seasonal-icon--drift'
          : 'seasonal-icon--fall'
      );

      if (!falling) {
        continue;
      }

      resizeIcon(falling, 12 + Math.floor(random(state) * 12));
      falling.style.left = (2 + random(state) * 96).toFixed(2) + '%';
      falling.style.animationDelay = (random(state) * -24).toFixed(2) + 's';
      falling.style.animationDuration = (16 + random(state) * 18).toFixed(2) + 's';
      overlay.appendChild(falling);
    }

    if (status) {
      var badge = document.createElement('button');
      badge.type = 'button';
      badge.className = 'seasonal-badge';
      badge.setAttribute('aria-label', 'Turn off seasonal decorations');
      badge.setAttribute('title', 'Turn off seasonal decorations');

      var badgeIcon = makeIcon(
        settings.corners[0],
        'seasonal-badge__icon'
      );

      if (badgeIcon) {
        resizeIcon(badgeIcon, 12);
        badge.appendChild(badgeIcon);
      }

      badge.appendChild(
        document.createTextNode('[' + settings.label + ']')
      );

      badge.addEventListener('click', function () {
        if (window.portfolioSeason) {
          window.portfolioSeason.set('off');
        }
      });

      status.insertBefore(badge, status.firstChild);
    }
  };

  var clear = function () {
    delete document.body.dataset.season;
    document
      .querySelectorAll(
        '.seasonal-overlay, .seasonal-frame, .seasonal-greeting, .seasonal-badge'
      )
      .forEach(function (node) {
        node.remove();
      });
  };

  var currentSeason = function () {
    return document.body.dataset.season || 'off';
  };

  var setSeason = function (value) {
    var normalized = String(value || '').trim().toLowerCase();

    if (normalized === 'xmas') {
      normalized = 'christmas';
    }

    if (normalized === 'oct31') {
      normalized = 'halloween';
    }

    if (normalized === 'none') {
      normalized = 'off';
    }

    if (
      normalized !== 'auto' &&
      normalized !== 'off' &&
      VALID.indexOf(normalized) === -1
    ) {
      return null;
    }

    writeSeasonPreference(normalized);
    clear();

    var next = detect(true);

    if (next) {
      install(next);
    }

    return next || 'off';
  };

  window.portfolioSeason = {
    set: setSeason,
    current: currentSeason,
    values: VALID.concat(['auto', 'off'])
  };

  var season = detect();
  clear();

  if (season) {
    install(season);
  }
})();
