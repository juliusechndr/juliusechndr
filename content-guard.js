(function () {
  'use strict';

  var year = String(new Date().getFullYear());

  document.querySelectorAll('[data-current-year]').forEach(function (node) {
    node.textContent = year;
  });

  if (new URLSearchParams(window.location.search).get('edit') === '1') {
    return;
  }

  var pane = document.querySelector('.pane');

  var isEditing = function () {
    return document.body.classList.contains('is-editing');
  };

  var inPane = function (node) {
    return Boolean(
      pane && node && (node === pane || pane.contains(node))
    );
  };

  var isExempt = function (node) {
    return Boolean(
      node &&
        node.closest &&
        node.closest(
          'input, textarea, select, [contenteditable="true"], [data-edit-gate], .edit-gate'
        )
    );
  };

  var selectedElement = function () {
    var selection = window.getSelection();
    var node = selection && selection.anchorNode;

    if (!node) {
      return null;
    }

    return node.nodeType === 1 ? node : node.parentElement;
  };

  var targetAllowed = function (event) {
    var target = event.target;

    if (target && target.nodeType !== 1) {
      target = target.parentElement;
    }

    return isEditing() || !inPane(target) || isExempt(target);
  };

  var selectionAllowed = function () {
    var node = selectedElement();

    return isEditing() || !inPane(node) || isExempt(node);
  };

  var block = function (event) {
    if (event.type === 'copy' || event.type === 'cut') {
      if (!selectionAllowed()) {
        event.preventDefault();
      }

      return;
    }

    if (!targetAllowed(event)) {
      event.preventDefault();
    }
  };

  document.addEventListener('contextmenu', block);
  document.addEventListener('copy', block);
  document.addEventListener('cut', block);
  document.addEventListener('dragstart', block);
  document.addEventListener('selectstart', block);
})();
