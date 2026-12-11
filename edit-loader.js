(function () {
  'use strict';

  if (new URLSearchParams(window.location.search).get('edit') !== '1') {
    return;
  }

  var current = document.currentScript;
  var base = current ? current.getAttribute('data-edit-base') || '' : '';

  var styles = document.createElement('link');
  styles.rel = 'stylesheet';
  styles.href = base + 'edit.css';
  document.head.appendChild(styles);

  var script = document.createElement('script');
  script.src = base + 'edit.js';
  script.defer = true;
  document.body.appendChild(script);
})();
