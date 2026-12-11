(function () {
  'use strict';

  var VALID = ['christmas', 'cny', 'halloween'];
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

  var config = {
    christmas: {
      label: 'xmas',
      glyphs: ['*', '+', '/\\', '[]', 'o', '<>', '~', 'x', '#']
    },
    cny: {
      label: 'cny',
      glyphs: ['[==]', '|', '+', '*', '<>', '#', '~', '[##]', '==']
    },
    halloween: {
      label: 'oct31',
      glyphs: ['^', 'v', 'o', '*', 'x', '<o>', '/\\', '[#]', '~']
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
    var start;
    var end;

    CNY_DATES.forEach(function (parts) {
      if (start) {
        return;
      }

      var date = new Date(parts[0], parts[1], parts[2]);
      var rangeStart = new Date(date.getTime() - 7 * 86400000);
      var rangeEnd = new Date(
        date.getTime() + 7 * 86400000 + 86399999
      );

      if (today >= rangeStart && today <= rangeEnd) {
        start = rangeStart;
        end = rangeEnd;
      }
    });

    return Boolean(start);
  };

  var detect = function () {
    var params = new URLSearchParams(window.location.search);
    var requested = (params.get('season') || '').toLowerCase();

    if (VALID.indexOf(requested) !== -1) {
      return requested;
    }

    if (requested === 'none') {
      return '';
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

  var install = function (season, overlay) {
    var root = document.querySelector('.pane') || document.body;
    var status = document.querySelector('.statusbar__left');
    var settings = config[season];
    var state = {
      value: seed(season + new Date().toDateString())
    };

    document.body.dataset.season = season;
    overlay = overlay || document.createElement('div');
    overlay.className = 'seasonal-overlay';
    overlay.setAttribute('aria-hidden', 'true');
    root.appendChild(overlay);

    var count = window.innerWidth <= 780 ? 7 : 14;

    for (var index = 0; index < count; index += 1) {
      var glyph = document.createElement('span');
      var left = 2 + random(state) * 96;
      var top = 8 + random(state) * 84;
      var delay = random(state) * -18;
      var duration = 12 + random(state) * 18;
      var size = 10 + Math.floor(random(state) * 12);

      glyph.className = 'seasonal-glyph';
      glyph.textContent =
        settings.glyphs[
          Math.floor(random(state) * settings.glyphs.length)
        ];
      glyph.style.left = left.toFixed(2) + '%';
      glyph.style.top = top.toFixed(2) + '%';
      glyph.style.animationDelay = delay.toFixed(2) + 's';
      glyph.style.animationDuration = duration.toFixed(2) + 's';
      glyph.style.fontSize = size + 'px';
      overlay.appendChild(glyph);
    }

    if (status) {
      var badge = document.createElement('span');
      badge.className = 'seasonal-badge';
      badge.setAttribute('aria-hidden', 'true');
      badge.textContent = '[' + settings.label + ']';
      status.insertBefore(badge, status.firstChild);
    }
  };

  var clear = function () {
    delete document.body.dataset.season;
    document.querySelectorAll('.seasonal-overlay').forEach(function (node) {
      node.remove();
    });
    document.querySelectorAll('.seasonal-badge').forEach(function (node) {
      node.remove();
    });
  };

  var season = detect();
  clear();

  if (season) {
    install(season);
  }
})();
