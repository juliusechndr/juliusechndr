(function () {
  'use strict';

  var intro = document.querySelector('[data-intro]');
  var canvas = document.querySelector('[data-intro-canvas]');

  if (!intro || !canvas) {
    return;
  }

  var context = canvas.getContext('2d');

  if (!context) {
    return;
  }

  var logo = [
    '     ██╗ ██████╗',
    '     ██║██╔════╝',
    '     ██║██║',
    '██   ██║██║',
    '╚█████╔╝╚██████╗',
    ' ╚════╝  ╚═════╝'
  ];
  var ramp = '.:;+=xX#%@';
  var paddingX = 4;
  var paddingY = 4;
  var rows = logo.length + paddingY * 2;
  var cols =
    logo.reduce(function (longest, line) {
      return Math.max(longest, line.length);
    }, 0) +
    paddingX * 2;

  var cells = [];
  var logicalWidth = 0;
  var logicalHeight = 0;
  var cellSize = 20;
  var frame = 0;
  var startedAt = 0;
  var playing = false;
  var colors = {};

  var readColors = function () {
    var styles = window.getComputedStyle(document.documentElement);

    colors = {
      accent:
        styles.getPropertyValue('--accent').trim() || '#7ee787',
      heading:
        styles.getPropertyValue('--heading').trim() || '#f0fff5',
      muted:
        styles.getPropertyValue('--muted').trim() || '#8aa398',
      faint:
        styles.getPropertyValue('--faint').trim() || '#6b8578'
    };
  };

  var hash = function (x, y, seed) {
    var value = Math.sin(
      x * 127.1 + y * 311.7 + seed * 74.7
    ) * 43758.5453;
    return value - Math.floor(value);
  };

  var buildGrid = function () {
    var width = Math.min(window.innerWidth - 48, 720);
    var height = Math.min(window.innerHeight * 0.44, 380);
    var dpr = Math.min(window.devicePixelRatio || 1, 2);

    cellSize = Math.max(
      10,
      Math.min(
        34,
        Math.floor(Math.min(width / cols, height / rows))
      )
    );
    logicalWidth = cols * cellSize;
    logicalHeight = rows * cellSize;

    canvas.width = Math.round(logicalWidth * dpr);
    canvas.height = Math.round(logicalHeight * dpr);
    canvas.style.width = '100%';
    canvas.style.height = 'auto';
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.font =
      Math.round(cellSize * 0.94) +
      'px "JetBrains Mono", "Cascadia Mono", monospace';

    cells = [];

    for (var row = 0; row < rows; row += 1) {
      for (var column = 0; column < cols; column += 1) {
        var logoX = column - paddingX;
        var logoY = row - paddingY;
        var logoLine =
          logoY >= 0 && logoY < logo.length
            ? logo[logoY]
            : '';
        var target =
          logoX >= 0 && logoX < logoLine.length
            ? logoLine.charAt(logoX)
            : '';

        cells.push({
          x: column,
          y: row,
          target: target && target !== ' ' ? target : '',
          resolve:
            320 +
            (column / Math.max(cols - 1, 1)) * 720 +
            (row / Math.max(rows - 1, 1)) * 190 +
            hash(column, row, 3) * 130
        });
      }
    }

    readColors();
  };

  var draw = function (elapsed) {
    context.clearRect(0, 0, logicalWidth, logicalHeight);

    var scanY =
      ((elapsed % 1500) / 1500) * rows;
    var noiseFade = Math.max(
      0,
      Math.min(1, (elapsed - 1900) / 650)
    );
    var tick = Math.floor(elapsed / 58);

    cells.forEach(function (cell) {
      var resolveProgress = Math.max(
        0,
        Math.min(1, (elapsed - cell.resolve) / 260)
      );
      var isResolved =
        Boolean(cell.target) && resolveProgress >= 1;
      var char = '';
      var color = colors.faint;
      var alpha = 0.3;

      if (cell.target) {
        if (isResolved) {
          char = cell.target;
          color = colors.heading;
          alpha = 0.94;
        } else {
          var nearTarget =
            resolveProgress > 0.52 &&
            hash(cell.x, cell.y, tick) > 0.3;

          char = nearTarget
            ? cell.target
            : ramp[
                Math.floor(hash(cell.x, cell.y, tick) * ramp.length)
              ];
          color = resolveProgress > 0.25 ? colors.accent : colors.faint;
          alpha = 0.35 + resolveProgress * 0.5;
        }
      } else if (noiseFade < 1) {
        char =
          ramp[
            Math.floor(hash(cell.x, cell.y, tick) * ramp.length)
          ];
        color = noiseFade < 0.5 ? colors.faint : colors.muted;
        alpha = 0.18 + (1 - noiseFade) * 0.24;
      }

      var scanDistance = Math.abs(cell.y - scanY);

      if (scanDistance < 0.7 && char) {
        color = colors.accent;
        alpha = 0.9;
      }

      if (!char) {
        return;
      }

      context.globalAlpha = alpha;
      context.fillStyle = color;
      context.fillText(
        char,
        cell.x * cellSize + cellSize / 2,
        cell.y * cellSize + cellSize / 2
      );
    });

    context.globalAlpha = 1;
  };

  var stop = function () {
    playing = false;

    if (frame) {
      window.cancelAnimationFrame(frame);
      frame = 0;
    }
  };

  var loop = function (now) {
    if (!playing) {
      return;
    }

    if (
      intro.hidden ||
      intro.classList.contains('is-leaving')
    ) {
      stop();
      return;
    }

    draw(now - startedAt);
    frame = window.requestAnimationFrame(loop);
  };

  var start = function () {
    if (intro.hidden || !intro.classList.contains('is-playing')) {
      return;
    }

    stop();
    buildGrid();
    startedAt = window.performance.now();
    playing = true;
    frame = window.requestAnimationFrame(loop);
  };

  document.addEventListener('intro:play', start);

  window.addEventListener('resize', function () {
    if (!playing) {
      return;
    }

    buildGrid();
  });

  if (intro.classList.contains('is-playing') && !intro.hidden) {
    start();
  }
})();
