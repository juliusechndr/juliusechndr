(function () {
  'use strict';

  var params = new URLSearchParams(window.location.search);

  if (params.get('edit') !== '1') {
    return;
  }

  var OWNER = 'juliusechndr';
  var REPO = 'juliusechndr';
  var BRANCH = 'main';
  var CONTENT_PATH = 'content.json';
  var TOKEN_KEY = 'jcAdminToken';
  var API = 'https://api.github.com';
  var isCaseStudyPage = document.body.dataset.page === 'case-study';

  var token = '';
  var content = null;
  var saving = false;
  var dirty = false;
  var connected = false;
  var applying = false;
  var dragState = null;

  var $ = function (selector, root) {
    return (root || document).querySelector(selector);
  };
  var $$ = function (selector, root) {
    return Array.prototype.slice.call(
      (root || document).querySelectorAll(selector)
    );
  };

  var gate;
  var tokenForm;
  var tokenInput;
  var authSubmit;
  var authError;
  var gateClose;

  var editbar;
  var editState;
  var saveButton;
  var discardButton;
  var exitButton;

  var popover;
  var popTitle;
  var popFields;
  var popError;
  var popForm;
  var popCancel;
  var popState = null;

  /* ---------- small helpers ---------- */

  var makeEl = function (tag, className, text) {
    var node = document.createElement(tag);

    if (className) {
      node.className = className;
    }

    if (text !== undefined && text !== null) {
      node.textContent = text;
    }

    return node;
  };

  var makeButton = function (label, className, attributes) {
    var button = makeEl('button', 'edit-tool ' + (className || ''), label);
    button.type = 'button';

    Object.keys(attributes || {}).forEach(function (key) {
      button.setAttribute(key, attributes[key]);
    });

    return button;
  };

  var getPath = function (object, path) {
    return String(path || '')
      .split('.')
      .reduce(function (value, key) {
        return value && value[key] !== undefined ? value[key] : undefined;
      }, object);
  };

  var setPath = function (object, path, value) {
    var keys = String(path || '').split('.');
    var target = object;

    for (var i = 0; i < keys.length - 1; i += 1) {
      if (!target[keys[i]] || typeof target[keys[i]] !== 'object') {
        target[keys[i]] = /^\d+$/.test(keys[i + 1]) ? [] : {};
      }

      target = target[keys[i]];
    }

    target[keys[keys.length - 1]] = value;
  };

  var base64Encode = function (text) {
    var bytes = new TextEncoder().encode(text);
    var binary = '';

    bytes.forEach(function (byte) {
      binary += String.fromCharCode(byte);
    });

    return btoa(binary);
  };

  var base64Decode = function (value) {
    var binary = atob(String(value || '').replace(/\s/g, ''));
    var bytes = Uint8Array.from(binary, function (character) {
      return character.charCodeAt(0);
    });

    return new TextDecoder().decode(bytes);
  };

  var errorMessage = function (error) {
    return error && error.message ? error.message : 'Something went wrong.';
  };

  var parseList = function (value) {
    return String(value || '')
      .replace(/\u00a0/g, ' ')
      .split(/[·\n]+/)
      .map(function (entry) {
        return entry.trim();
      })
      .filter(Boolean);
  };

  var validateContent = function (candidate) {
    if (!candidate || typeof candidate !== 'object') {
      return 'content.json must be a JSON object.';
    }

    if (!candidate.profile || typeof candidate.profile !== 'object') {
      return 'content.json is missing profile.';
    }

    if (!candidate.sections || typeof candidate.sections !== 'object') {
      return 'content.json is missing sections.';
    }

    if (!Array.isArray(candidate.work)) {
      return 'content.json work must be an array.';
    }

    if (!Array.isArray(candidate.focus) || !Array.isArray(candidate.toolkit)) {
      return 'content.json focus/toolkit must be arrays.';
    }

    if (!candidate.about || !candidate.contact) {
      return 'content.json is missing about/contact.';
    }

    return '';
  };

  var setEditState = function (message, state) {
    if (!editState) {
      return;
    }

    editState.textContent = message;
    editState.setAttribute('data-state', state || '');
  };

  var updateUi = function () {
    if (!editbar) {
      return;
    }

    editbar.hidden = !connected;
    saveButton.disabled = !connected || saving || !dirty;
    discardButton.disabled = !connected || saving || !dirty;

    if (saving) {
      setEditState('saving…', '');
    } else if (dirty) {
      setEditState('unsaved', 'dirty');
    } else {
      setEditState('saved', 'saved');
    }
  };

  var markDirty = function () {
    dirty = true;
    updateUi();
  };

  var publicUrl = function () {
    var url = new URL(window.location.href);
    url.searchParams.delete('edit');
    return url.toString();
  };

  var exitToPublic = function () {
    try {
      window.sessionStorage.removeItem(TOKEN_KEY);
    } catch (error) {
      // Ignore.
    }

    window.location.href = publicUrl();
  };

  /* ---------- GitHub API ---------- */

  var apiFetch = async function (path, options) {
    var request = options || {};
    var headers = {
      Accept: 'application/vnd.github+json',
      Authorization: 'Bearer ' + token,
      'X-GitHub-Api-Version': '2022-11-28'
    };

    Object.keys(request.headers || {}).forEach(function (key) {
      headers[key] = request.headers[key];
    });

    var response = await fetch(API + path, {
      method: request.method || 'GET',
      headers: headers,
      body: request.body
    });

    if (!response.ok) {
      var message = 'GitHub API error ' + response.status + '.';

      if (response.status === 401) {
        message = 'GitHub token is invalid or expired.';
      } else if (response.status === 403) {
        message =
          'GitHub denied the request. Check the token has Contents: Read and write.';
      } else if (response.status === 404) {
        message =
          'GitHub could not find content.json. Check the token repository access.';
      } else if (response.status === 409) {
        message =
          'content.json changed on GitHub. Reload the editor and try again.';
      }

      try {
        var payload = await response.json();

        if (payload && payload.message) {
          message += ' ' + payload.message;
        }
      } catch (error) {
        // Keep the status message.
      }

      throw new Error(message);
    }

    return response;
  };

  var fetchUser = async function (candidateToken) {
    var response = await fetch(API + '/user', {
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: 'Bearer ' + candidateToken
      }
    });

    if (!response.ok) {
      throw new Error('GitHub token is invalid or expired.');
    }

    var user = await response.json();
    return user.login;
  };

  var getContentFile = async function () {
    var response = await apiFetch(
      '/repos/' +
        OWNER +
        '/' +
        REPO +
        '/contents/' +
        CONTENT_PATH +
        '?ref=' +
        BRANCH
    );
    var data = await response.json();

    return {
      text: base64Decode(data.content),
      sha: data.sha
    };
  };

  var putContent = async function (text) {
    var latest = await getContentFile();
    var response = await apiFetch(
      '/repos/' + OWNER + '/' + REPO + '/contents/' + CONTENT_PATH,
      {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          message: 'Update portfolio content',
          content: base64Encode(text),
          sha: latest.sha,
          branch: BRANCH
        })
      }
    );

    return response.json();
  };

  /* ---------- token gate ---------- */

  var buildGate = function () {
    gate = makeEl('div', 'edit-gate');
    gate.hidden = true;
    gate.setAttribute('data-edit-gate', '');

    var backdrop = makeEl('div', 'edit-gate__backdrop');
    var panel = makeEl('div', 'edit-gate__panel');
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'true');
    panel.setAttribute('aria-labelledby', 'edit-gate-title');

    panel.appendChild(
      makeEl('p', 'edit-gate__prompt', '>_ owner edit mode')
    );

    var title = makeEl('h2', null, 'Edit this page.');
    title.id = 'edit-gate-title';
    panel.appendChild(title);

    var intro = makeEl(
      'p',
      'edit-gate__intro',
      'Connect a fine-grained GitHub token to edit the page in place. Only the account juliusechndr is accepted. This editor writes content.json only; README.md is not touched.'
    );
    panel.appendChild(intro);

    tokenForm = makeEl('form', 'edit-gate__form');
    var field = makeEl('label', 'edit-field');
    field.appendChild(makeEl('span', null, 'fine-grained GitHub token'));

    tokenInput = document.createElement('input');
    tokenInput.type = 'password';
    tokenInput.name = 'token';
    tokenInput.dataset.editToken = '';
    tokenInput.autocomplete = 'off';
    tokenInput.autocapitalize = 'off';
    tokenInput.spellcheck = false;
    tokenInput.placeholder = 'github_pat_...';
    tokenInput.required = true;
    field.appendChild(tokenInput);
    tokenForm.appendChild(field);

    var actions = makeEl('div', 'edit-gate__actions');
    authSubmit = makeEl(
      'button',
      'edit-button edit-button--primary',
      'verify & open'
    );
    authSubmit.type = 'submit';
    actions.appendChild(authSubmit);

    gateClose = makeEl(
      'button',
      'edit-button edit-button--ghost',
      'view public site'
    );
    gateClose.type = 'button';
    actions.appendChild(gateClose);
    tokenForm.appendChild(actions);
    panel.appendChild(tokenForm);

    authError = makeEl('p', 'edit-gate__error');
    authError.setAttribute('role', 'alert');
    panel.appendChild(authError);

    var hint = makeEl('p', 'edit-gate__hint');
    hint.appendChild(
      document.createTextNode(
        'Only juliusechndr can save. The token stays in this browser tab and is sent only to api.github.com. '
      )
    );
    var tokenLink = document.createElement('a');
    tokenLink.href =
      'https://github.com/settings/personal-access-tokens/new';
    tokenLink.target = '_blank';
    tokenLink.rel = 'noreferrer noopener';
    tokenLink.textContent = 'create a fine-grained token ↗';
    hint.appendChild(tokenLink);
    panel.appendChild(hint);

    gate.appendChild(backdrop);
    gate.appendChild(panel);
    document.body.appendChild(gate);

    tokenForm.addEventListener('submit', function (event) {
      event.preventDefault();
      var candidate = tokenInput.value.trim();

      if (!candidate) {
        authError.textContent = 'Paste a GitHub token first.';
        return;
      }

      connect(candidate);
    });

    gateClose.addEventListener('click', exitToPublic);

    backdrop.addEventListener('click', exitToPublic);
  };

  var showGate = function (message) {
    gate.hidden = false;
    authError.textContent = message || '';
    document.body.classList.add('edit-gate-open');
  };

  var hideGate = function () {
    gate.hidden = true;
    document.body.classList.remove('edit-gate-open');
  };

  /* ---------- properties popover ---------- */

  var buildPopover = function () {
    popover = makeEl('div', 'edit-popover');
    popover.hidden = true;

    var backdrop = makeEl('div', 'edit-popover__backdrop');
    var panel = makeEl('div', 'edit-popover__panel');
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'true');
    panel.setAttribute('aria-labelledby', 'edit-pop-title');

    panel.appendChild(
      makeEl('p', 'edit-popover__prompt', '>_ properties')
    );

    popTitle = makeEl('h2', null, 'Properties');
    popTitle.id = 'edit-pop-title';
    panel.appendChild(popTitle);

    popForm = makeEl('form', 'edit-popover__form');
    popFields = makeEl('div');
    popForm.appendChild(popFields);

    var actions = makeEl('div', 'edit-gate__actions');
    var apply = makeEl(
      'button',
      'edit-button edit-button--primary',
      'apply'
    );
    apply.type = 'submit';
    actions.appendChild(apply);

    popCancel = makeEl(
      'button',
      'edit-button edit-button--ghost',
      'cancel'
    );
    popCancel.type = 'button';
    actions.appendChild(popCancel);
    popForm.appendChild(actions);

    popError = makeEl('p', 'edit-popover__error');
    popError.setAttribute('role', 'alert');
    popForm.appendChild(popError);

    panel.appendChild(popForm);
    popover.appendChild(backdrop);
    popover.appendChild(panel);
    document.body.appendChild(popover);

    popCancel.addEventListener('click', closePopover);
    backdrop.addEventListener('click', closePopover);

    popForm.addEventListener('submit', function (event) {
      event.preventDefault();

      if (!popState) {
        return;
      }

      var formData = new FormData(popForm);
      var values = {};

      formData.forEach(function (value, key) {
        values[key] = String(value);
      });

      try {
        popState.submit(values);
        closePopover();
      } catch (error) {
        popError.textContent = errorMessage(error);
      }
    });
  };

  var openPopover = function (state) {
    popState = state;
    popTitle.textContent = state.title || 'Properties';
    popFields.textContent = '';
    popError.textContent = '';

    state.fields.forEach(function (field) {
      var label = makeEl('label', 'edit-field');
      label.appendChild(makeEl('span', null, field.label));

      var input = document.createElement('input');
      input.type = field.type || 'text';
      input.name = field.name;
      input.value = field.value === undefined ? '' : field.value;
      input.placeholder = field.placeholder || '';

      if (field.type === 'url') {
        input.inputMode = 'url';
      }

      label.appendChild(input);
      popFields.appendChild(label);
    });

    if (state.actions && state.actions.length) {
      var extra = makeEl('div', 'edit-gate__actions');

      state.actions.forEach(function (action) {
        var button = makeEl(
          'button',
          'edit-button edit-button--ghost',
          action.label
        );
        button.type = 'button';
        button.addEventListener('click', function () {
          try {
            action.action();
          } catch (error) {
            popError.textContent = errorMessage(error);
          }
        });
        extra.appendChild(button);
      });

      popFields.appendChild(extra);
    }

    popover.hidden = false;

    window.setTimeout(function () {
      var first = popFields.querySelector('input, textarea');

      if (first) {
        first.focus();
        first.select();
      }
    }, 20);
  };

  var closePopover = function () {
    if (!popover) {
      return;
    }

    popover.hidden = true;
    popState = null;
    popError.textContent = '';
  };

  /* ---------- statusbar controls ---------- */

  var buildEditbar = function () {
    editbar = $('[data-editbar]');
    var statusbar = $('.statusbar');

    if (!editbar && statusbar) {
      editbar = makeEl('span', 'statusbar__edit');
      editbar.setAttribute('data-editbar', '');
      editbar.hidden = true;

      editState = makeEl('span', 'statusbar__edit-state', 'editing');
      editState.setAttribute('data-edit-state', '');
      editbar.appendChild(editState);

      discardButton = makeEl('button', 'edit-button', 'discard');
      discardButton.type = 'button';
      discardButton.setAttribute('data-edit-discard', '');
      editbar.appendChild(discardButton);

      saveButton = makeEl(
        'button',
        'edit-button edit-button--primary',
        'save'
      );
      saveButton.type = 'button';
      saveButton.setAttribute('data-edit-save', '');
      editbar.appendChild(saveButton);

      exitButton = makeEl('button', 'edit-button', 'exit');
      exitButton.type = 'button';
      exitButton.setAttribute('data-edit-exit', '');
      editbar.appendChild(exitButton);

      statusbar.appendChild(editbar);
    } else if (editbar) {
      editState = $('[data-edit-state]', editbar);
      discardButton = $('[data-edit-discard]', editbar);
      saveButton = $('[data-edit-save]', editbar);
      exitButton = $('[data-edit-exit]', editbar);
    }

    if (saveButton) {
      saveButton.addEventListener('click', save);
    }

    if (discardButton) {
      discardButton.addEventListener('click', function () {
        if ((dirty && !window.confirm('Discard unsaved changes?')) || !dirty) {
          return;
        }

        window.location.reload();
      });
    }

    if (exitButton) {
      exitButton.addEventListener('click', function () {
        if (dirty && !window.confirm('Discard unsaved changes and exit edit mode?')) {
          return;
        }

        exitToPublic();
      });
    }

    updateUi();
  };

  /* ---------- content / inline editing ---------- */

  var unhideEdit = function (element) {
    element.hidden = false;

    var note = element.closest('.tool-line--note');
    var contact = element.closest('.contact-line');
    var meta = element.closest('.meta-item');
    var principles = element.closest('[data-about-principles]');

    if (note) {
      note.hidden = false;
    }

    if (contact) {
      contact.hidden = false;
    }

    if (meta) {
      meta.hidden = false;
    }

    if (principles) {
      principles.hidden = false;
    }
  };

  var decorateEditable = function () {
    $$('[data-edit]').forEach(function (element) {
      unhideEdit(element);

      if (element.getAttribute('contenteditable') !== 'true') {
        element.setAttribute('contenteditable', 'true');
      }

      element.setAttribute('spellcheck', 'false');
      element.classList.add('edit-target');

      if (!element.getAttribute('data-edit-placeholder')) {
        element.setAttribute('data-edit-placeholder', 'click to edit');
      }

      if (element.getAttribute('data-edit-kind') === 'list') {
        element.setAttribute('aria-description', 'Separate values with ·');
      }
    });

    $$('[data-edit-category]').forEach(function (element) {
      element.setAttribute('tabindex', '0');
      element.setAttribute('role', 'button');
      element.setAttribute('aria-label', 'Toggle build or secure');
    });
  };

  var setInlineValue = function (element) {
    if (!content) {
      return;
    }

    var path = element.getAttribute('data-edit');

    if (!path) {
      return;
    }

    var kind = element.getAttribute('data-edit-kind');
    var value = element.textContent
      .replace(/\u00a0/g, ' ')
      .replace(/\r/g, '');

    if (kind === 'list') {
      value = parseList(value);
    } else if (kind === 'email') {
      value = value.trim();
    }

    setPath(content, path, value);

    if (kind === 'email') {
      if (element.matches('a')) {
        if (value) {
          element.setAttribute('href', 'mailto:' + value);
        } else {
          element.removeAttribute('href');
        }
      }

      var row = element.closest('.contact-line');
      var copy = row && row.querySelector('[data-contact-copy]');

      if (copy) {
        copy.setAttribute('data-copy-email', value);
        copy.hidden = !value;
      }
    }

    markDirty();
  };

  var normalizeEditable = function (element) {
    var text = element.textContent.replace(/\u00a0/g, ' ');

    if (element.tagName !== 'P') {
      text = text.replace(/\s*\n+\s*/g, ' ');
    }

    text = text.trim();

    if (element.textContent !== text) {
      element.textContent = text;
    }

    setInlineValue(element);
  };

  /* ---------- row tools / drag ---------- */

  var addRowTools = function (row, kind, index, metaKind) {
    if (row.querySelector(':scope > .edit-row-tools')) {
      return;
    }

    var tools = makeEl('div', 'edit-row-tools');
    var grip = makeButton('⋮⋮', 'edit-tool--grip', {
      'data-drag-handle': kind,
      'data-edit-index': String(index),
      'aria-label': 'Drag to reorder'
    });
    tools.appendChild(grip);

    if (metaKind) {
      tools.appendChild(
        makeButton('⋯', '', {
          'data-edit-meta': metaKind,
          'data-edit-index': String(index),
          'aria-label': 'Edit properties'
        })
      );
    }

    tools.appendChild(
      makeButton('×', 'edit-tool--danger', {
        'data-edit-remove': kind,
        'data-edit-index': String(index),
        'aria-label': 'Remove'
      })
    );

    row.appendChild(tools);
  };

  var addButton = function (anchor, kind, label, attributes) {
    if (document.querySelector('[data-edit-add="' + kind + '"]')) {
      return;
    }

    var button = makeEl('button', 'edit-add', label);
    button.type = 'button';
    button.setAttribute('data-edit-add', kind);

    Object.keys(attributes || {}).forEach(function (key) {
      button.setAttribute(key, attributes[key]);
    });

    if (anchor) {
      anchor.parentNode.insertBefore(button, anchor.nextSibling);
    }
  };

  var decorateWork = function () {
    var list = $('[data-work-list]');

    if (!list) {
      return;
    }

    $$('.work-item[data-edit-row="work"]', list).forEach(function (card) {
      var index = Number(card.getAttribute('data-edit-index'));
      addRowTools(card, 'work', index, 'work');
    });

    addButton(list, 'work', '+ project');

    var profileName = $('[data-profile-name]');

    if (profileName && !$('[data-edit-profile-meta]')) {
      var roleButton = makeEl(
        'button',
        'edit-button edit-button--ghost edit-profile-meta',
        'role'
      );
      roleButton.type = 'button';
      roleButton.setAttribute('data-edit-profile-meta', '');
      roleButton.setAttribute('data-edit-meta', 'profile');
      roleButton.setAttribute('aria-label', 'Edit profile role');
      profileName.parentNode.insertBefore(
        roleButton,
        profileName.nextSibling
      );
    }
  };

  var replaceKvNode = function (node, className) {
    var replacement = document.createElement('span');
    replacement.className =
      (node.className ? node.className + ' ' : '') + className;

    [
      'data-edit',
      'data-edit-kind',
      'data-edit-placeholder',
      'hidden',
      'title'
    ].forEach(function (attribute) {
      if (node.hasAttribute(attribute)) {
        replacement.setAttribute(
          attribute,
          node.getAttribute(attribute)
        );
      }
    });

    while (node.firstChild) {
      replacement.appendChild(node.firstChild);
    }

    node.replaceWith(replacement);
  };

  var prepareKvList = function (list) {
    if (!list) {
      return null;
    }

    var container = list;

    if (list.tagName === 'DL') {
      container = document.createElement('div');
      container.className = list.className;

      Array.prototype.slice
        .call(list.attributes)
        .forEach(function (attribute) {
          if (attribute.name !== 'class') {
            container.setAttribute(attribute.name, attribute.value);
          }
        });

      while (list.firstChild) {
        container.appendChild(list.firstChild);
      }

      list.replaceWith(container);
    }

    $$('.kv-row', container).forEach(function (row) {
      $$('dt', row).forEach(function (node) {
        replaceKvNode(node, 'edit-kv-key');
      });

      $$('dd', row).forEach(function (node) {
        replaceKvNode(node, 'edit-kv-value');
      });
    });

    return container;
  };

  var decorateFocus = function () {
    var list = prepareKvList($('[data-focus-list]'));

    if (!list) {
      return;
    }

    $$('.kv-row[data-edit-row="focus"]', list).forEach(function (row) {
      addRowTools(
        row,
        'focus',
        Number(row.getAttribute('data-edit-index'))
      );
    });

    addButton(list, 'focus', '+ focus row');
  };

  var decorateToolkit = function () {
    var list = prepareKvList($('[data-toolkit-list]'));

    if (!list) {
      return;
    }

    $$('.kv-row[data-edit-row="toolkit"]', list).forEach(function (row) {
      addRowTools(
        row,
        'toolkit',
        Number(row.getAttribute('data-edit-index'))
      );
    });

    addButton(list, 'toolkit', '+ toolkit row');
  };

  var decorateAbout = function () {
    var container = $('[data-about-paragraphs]');

    if (!container) {
      return;
    }

    $$('p[data-edit]', container).forEach(function (paragraph) {
      var path = paragraph.getAttribute('data-edit') || '';
      var index = Number(path.split('.').pop());
      var wrapper = paragraph.parentElement;

      if (
        !wrapper ||
        !wrapper.classList.contains('edit-row--about')
      ) {
        wrapper = makeEl('div', 'edit-row edit-row--about');
        wrapper.setAttribute('data-edit-row', 'aboutParagraphs');
        wrapper.setAttribute('data-edit-index', String(index));
        paragraph.parentNode.insertBefore(wrapper, paragraph);
        wrapper.appendChild(paragraph);
      }

      addRowTools(
        wrapper,
        'aboutParagraphs',
        Number(wrapper.getAttribute('data-edit-index'))
      );
    });

    addButton(container, 'aboutParagraph', '+ paragraph');
  };

  var decorateContact = function () {
    var extra = $('[data-contact-links]');

    if (!extra) {
      return;
    }

    $$('.contact-line[data-edit-row="contactLinks"]', extra).forEach(
      function (row) {
        var index = Number(row.getAttribute('data-edit-index'));
        addRowTools(row, 'contactLinks', index, 'contactLink');
      }
    );

    addButton(extra, 'contactLink', '+ link');

    var github = $('[data-contact-github-link]');

    if (
      github &&
      !github.parentNode.querySelector('[data-edit-meta="contactGithub"]')
    ) {
      var tools = makeEl('span', 'edit-inline-tools');
      tools.appendChild(
        makeButton('url', '', {
          'data-edit-meta': 'contactGithub',
          'aria-label': 'Edit GitHub URL'
        })
      );
      github.parentNode.insertBefore(tools, github.nextSibling);
    }
  };

  var addCaseStudyLinkTools = function (line) {
    var workIndex = Number(line.getAttribute('data-edit-case-links'));

    $$('a[data-edit]', line).forEach(function (anchor) {
      var path = anchor.getAttribute('data-edit') || '';
      var parts = path.split('.');
      var linkIndex = Number(parts[4]);

      if (
        anchor.nextElementSibling &&
        anchor.nextElementSibling.classList.contains('edit-inline-tools')
      ) {
        return;
      }

      var tools = makeEl('span', 'edit-inline-tools');
      tools.appendChild(
        makeButton('url', '', {
          'data-edit-meta': 'caseStudyLink',
          'data-work-index': String(workIndex),
          'data-link-index': String(linkIndex),
          'aria-label': 'Edit link URL'
        })
      );
      tools.appendChild(
        makeButton('×', 'edit-tool--danger', {
          'data-edit-remove': 'caseStudyLink',
          'data-work-index': String(workIndex),
          'data-link-index': String(linkIndex),
          'aria-label': 'Remove link'
        })
      );
      anchor.parentNode.insertBefore(tools, anchor.nextSibling);
    });

    if (!line.parentNode.querySelector('[data-edit-add="caseStudyLink"]')) {
      var button = makeEl('button', 'edit-add', '+ link');
      button.type = 'button';
      button.setAttribute('data-edit-add', 'caseStudyLink');
      button.setAttribute('data-work-index', String(workIndex));
      line.parentNode.insertBefore(button, line.nextSibling);
    }
  };

  var addCaseStudySectionTools = function (section) {
    if (section.querySelector(':scope > .edit-section-tools')) {
      return;
    }

    var coordinates = (
      section.getAttribute('data-edit-section') || '0.0'
    ).split('.');
    var workIndex = coordinates[0];
    var sectionIndex = coordinates[1];

    var tools = makeEl('div', 'edit-section-tools');
    tools.appendChild(
      makeButton('⋮⋮', 'edit-tool--grip', {
        'data-drag-handle': 'caseStudySections',
        'data-edit-index': sectionIndex,
        'aria-label': 'Drag section'
      })
    );
    tools.appendChild(
      makeButton('×', 'edit-tool--danger', {
        'data-edit-remove': 'caseStudySection',
        'data-work-index': workIndex,
        'data-section-index': sectionIndex,
        'aria-label': 'Remove section'
      })
    );
    tools.appendChild(
      makeButton('p', '', {
        'data-edit-add': 'caseStudyParagraph',
        'data-work-index': workIndex,
        'data-section-index': sectionIndex,
        'aria-label': 'Add paragraph'
      })
    );
    tools.appendChild(
      makeButton('•', '', {
        'data-edit-add': 'caseStudyBullet',
        'data-work-index': workIndex,
        'data-section-index': sectionIndex,
        'aria-label': 'Add bullet'
      })
    );
    tools.appendChild(
      makeButton('>', '', {
        'data-edit-add': 'caseStudyCallout',
        'data-work-index': workIndex,
        'data-section-index': sectionIndex,
        'aria-label': 'Add callout'
      })
    );
    section.appendChild(tools);
  };

  var decorateCaseStudy = function () {
    var container = $('[data-case-study]');

    if (!container) {
      return;
    }

    var linksLine = $('[data-edit-case-links]', container);

    if (linksLine) {
      addCaseStudyLinkTools(linksLine);
    }

    $$('.chapter[data-edit-section]', container).forEach(function (
      section
    ) {
      addCaseStudySectionTools(section);

      var coordinates = (
        section.getAttribute('data-edit-section') || '0.0'
      ).split('.');
      var workIndex = coordinates[0];
      var sectionIndex = coordinates[1];

      $$('p[data-edit]', section).forEach(function (paragraph) {
        if (paragraph.closest('.callout')) {
          return;
        }

        if (
          paragraph.nextElementSibling &&
          paragraph.nextElementSibling.classList.contains(
            'edit-inline-tools'
          )
        ) {
          return;
        }

        var path = paragraph.getAttribute('data-edit') || '';
        var parts = path.split('.');
        var paragraphIndex = Number(parts[6]);
        var tools = makeEl('span', 'edit-inline-tools');
        tools.appendChild(
          makeButton('×', 'edit-tool--danger', {
            'data-edit-remove': 'caseStudyParagraph',
            'data-work-index': workIndex,
            'data-section-index': sectionIndex,
            'data-paragraph-index': String(paragraphIndex),
            'aria-label': 'Remove paragraph'
          })
        );
        section.insertBefore(tools, paragraph.nextSibling);
      });

      $$('li > span[data-edit]', section).forEach(function (bullet) {
        var item = bullet.parentElement;

        if (
          item.querySelector('.edit-inline-tools')
        ) {
          return;
        }

        var path = bullet.getAttribute('data-edit') || '';
        var parts = path.split('.');
        var bulletIndex = Number(parts[6]);
        var tools = makeEl('span', 'edit-inline-tools');
        tools.appendChild(
          makeButton('×', 'edit-tool--danger', {
            'data-edit-remove': 'caseStudyBullet',
            'data-work-index': workIndex,
            'data-section-index': sectionIndex,
            'data-bullet-index': String(bulletIndex),
            'aria-label': 'Remove bullet'
          })
        );
        item.appendChild(tools);
      });

      var callout = $('.callout p[data-edit]', section);

      if (callout && !callout.parentNode.querySelector('.edit-inline-tools')) {
        var calloutTools = makeEl('span', 'edit-inline-tools');
        calloutTools.appendChild(
          makeButton('×', 'edit-tool--danger', {
            'data-edit-remove': 'caseStudyCallout',
            'data-work-index': workIndex,
            'data-section-index': sectionIndex,
            'aria-label': 'Remove callout'
          })
        );
        callout.parentNode.insertBefore(
          calloutTools,
          callout.nextSibling
        );
      }
    });

    if (!container.querySelector('[data-edit-add="caseStudySection"]')) {
      var caseStudy = currentCaseStudy();

      if (caseStudy && caseStudy.item.caseStudy) {
        var add = makeEl('button', 'edit-add', '+ section');
        add.type = 'button';
        add.setAttribute('data-edit-add', 'caseStudySection');
        add.setAttribute('data-work-index', String(caseStudy.index));
        var nav = container.querySelector('.doc-nav');
        container.insertBefore(add, nav || null);
      }
    }
  };

  var decorateAll = function () {
    decorateWork();
    decorateFocus();
    decorateToolkit();
    decorateAbout();
    decorateContact();
    decorateCaseStudy();
    decorateEditable();
    adjustEditLinks();
  };

  var adjustEditLinks = function () {
    $$('a[href]').forEach(function (link) {
      var href = link.getAttribute('href');

      if (!href || href.charAt(0) === '#') {
        return;
      }

      if (/^(https?:|mailto:|tel:)/i.test(href)) {
        return;
      }

      if (!/index\.html/.test(href) || /[?&]edit=1/.test(href)) {
        return;
      }

      var hashIndex = href.indexOf('#');
      var hash = hashIndex >= 0 ? href.slice(hashIndex) : '';
      var base = hashIndex >= 0 ? href.slice(0, hashIndex) : href;
      link.setAttribute(
        'href',
        base + (base.indexOf('?') >= 0 ? '&' : '?') + 'edit=1' + hash
      );
    });
  };

  /* ---------- content refreshers ---------- */

  var refreshWork = function () {
    if (!window.portfolio || !content) {
      return;
    }

    window.portfolio.renderWork(content.work);
    decorateAll();
  };

  var refreshFocus = function () {
    if (!window.portfolio || !content) {
      return;
    }

    window.portfolio.renderFocus(content.focus);
    decorateAll();
  };

  var refreshToolkit = function () {
    if (!window.portfolio || !content) {
      return;
    }

    window.portfolio.renderToolkit(content.toolkit);
    decorateAll();
  };

  var refreshAbout = function () {
    if (!window.portfolio || !content) {
      return;
    }

    window.portfolio.renderAbout(content.about);
    decorateAll();
  };

  var refreshContact = function () {
    if (!window.portfolio || !content) {
      return;
    }

    window.portfolio.applyContact(content.contact, content.profile);
    decorateAll();
  };

  var refreshCaseStudy = function () {
    if (!window.portfolio || !content) {
      return;
    }

    window.portfolio.applyCaseStudy(content);
    decorateAll();
  };

  var focusEnd = function (selector) {
    var nodes = $$(selector);

    if (!nodes.length) {
      return;
    }

    var node = nodes[nodes.length - 1];
    node.focus();

    var range = document.createRange();
    range.selectNodeContents(node);
    var selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
  };

  /* ---------- metadata / popovers ---------- */

  var caseStudyIndexOf = function (item) {
    return Array.isArray(content.work) ? content.work.indexOf(item) : -1;
  };

  var currentCaseStudy = function () {
    if (!content || !Array.isArray(content.work)) {
      return null;
    }

    var slug = params.get('slug') || '';

    for (var i = 0; i < content.work.length; i += 1) {
      var item = content.work[i];

      if (
        item &&
        (item.slug === slug ||
          window.portfolio.slugify(item.title, '') === slug)
      ) {
        return { item: item, index: i };
      }
    }

    return null;
  };

  var caseStudyTemplate = function (item) {
    return {
      summary: item.summary || '',
      role: '',
      timeline: '',
      stack: '',
      status: item.status || '',
      sections: [
        {
          id: 'context',
          title: 'Context',
          paragraphs: ['']
        },
        {
          id: 'approach',
          title: 'Approach',
          paragraphs: ['']
        },
        {
          id: 'results',
          title: 'Results',
          paragraphs: ['']
        }
      ],
      links: []
    };
  };

  var openWorkMeta = function (index) {
    var item = content.work[index];

    if (!item) {
      return;
    }

    var actions = [];

    if (item.caseStudy) {
      actions.push({
        label: 'open case study',
        action: function () {
          closePopover();
          var slug =
            item.slug ||
            window.portfolio.slugify(item.title, 'case-study');
          window.location.href =
            'work/case-study.html?slug=' +
            encodeURIComponent(slug) +
            '&edit=1';
        }
      });
      actions.push({
        label: 'remove case study',
        action: function () {
          if (!window.confirm('Remove this project\'s case study?')) {
            return;
          }

          delete item.caseStudy;
          closePopover();
          refreshWork();
          markDirty();
        }
      });
    } else {
      actions.push({
        label: 'create case study',
        action: function () {
          if (!item.slug) {
            item.slug = window.portfolio.slugify(
              item.title,
              'case-study'
            );
          }

          item.caseStudy = caseStudyTemplate(item);
          closePopover();
          refreshWork();
          markDirty();
        }
      });
    }

    openPopover({
      title: 'Project properties',
      fields: [
        {
          name: 'slug',
          label: 'slug',
          value: item.slug || '',
          placeholder: 'auto from title'
        },
        {
          name: 'repoUrl',
          label: 'repository URL',
          value: item.repoUrl || '',
          type: 'url',
          placeholder: 'https://github.com/...'
        },
        {
          name: 'caseStudyUrl',
          label: 'custom case-study URL',
          value: item.caseStudyUrl || '',
          type: 'url',
          placeholder: 'optional external page'
        }
      ],
      actions: actions,
      submit: function (values) {
        item.slug = values.slug.trim();
        item.repoUrl = values.repoUrl.trim();
        item.caseStudyUrl = values.caseStudyUrl.trim();
        refreshWork();
        markDirty();
      }
    });
  };

  var openProfileMeta = function () {
    openPopover({
      title: 'Profile properties',
      fields: [
        {
          name: 'role',
          label: 'full role',
          value: content.profile.role || ''
        }
      ],
      submit: function (values) {
        content.profile.role = values.role.trim();
        window.portfolio.applyProfile(content.profile);
        decorateAll();
        markDirty();
      }
    });
  };

  var openContactGithub = function () {
    openPopover({
      title: 'GitHub contact',
      fields: [
        {
          name: 'github',
          label: 'GitHub URL',
          type: 'url',
          value: content.contact.github || '',
          placeholder: 'https://github.com/juliusechndr'
        }
      ],
      submit: function (values) {
        content.contact.github = values.github.trim();
        refreshContact();
        markDirty();
      }
    });
  };

  var openContactLink = function (index) {
    var link = content.contact.links && content.contact.links[index];

    if (!link) {
      return;
    }

    openPopover({
      title: 'Contact link',
      fields: [
        {
          name: 'url',
          label: 'URL',
          type: 'url',
          value: link.url || ''
        }
      ],
      submit: function (values) {
        link.url = values.url.trim();
        refreshContact();
        markDirty();
      }
    });
  };

  var openNewContactLink = function () {
    openPopover({
      title: 'Add contact link',
      fields: [
        { name: 'label', label: 'label', value: '' },
        { name: 'value', label: 'display value', value: '' },
        {
          name: 'url',
          label: 'URL',
          type: 'url',
          value: 'https://'
        }
      ],
      submit: function (values) {
        content.contact.links = Array.isArray(content.contact.links)
          ? content.contact.links
          : [];
        content.contact.links.push({
          label: values.label.trim() || 'link',
          value: values.value.trim() || values.url.trim(),
          url: values.url.trim()
        });
        refreshContact();
        markDirty();
      }
    });
  };

  var openCaseStudyLink = function (workIndex, linkIndex) {
    var item = content.work[workIndex];

    if (!item || !item.caseStudy) {
      return;
    }

    var link =
      item.caseStudy.links && item.caseStudy.links[linkIndex];

    if (!link) {
      return;
    }

    openPopover({
      title: 'Case-study link',
      fields: [
        {
          name: 'url',
          label: 'URL',
          type: 'url',
          value: link.url || ''
        }
      ],
      submit: function (values) {
        link.url = values.url.trim();
        refreshCaseStudy();
        markDirty();
      }
    });
  };

  var openNewCaseStudyLink = function (workIndex) {
    var item = content.work[workIndex];

    if (!item || !item.caseStudy) {
      return;
    }

    openPopover({
      title: 'Add case-study link',
      fields: [
        { name: 'label', label: 'label', value: '' },
        {
          name: 'url',
          label: 'URL',
          type: 'url',
          value: 'https://'
        }
      ],
      submit: function (values) {
        item.caseStudy.links = Array.isArray(item.caseStudy.links)
          ? item.caseStudy.links
          : [];
        item.caseStudy.links.push({
          label: values.label.trim() || 'link',
          url: values.url.trim()
        });
        refreshCaseStudy();
        markDirty();
      }
    });
  };

  /* ---------- actions ---------- */

  var addProject = function () {
    content.work.push({
      slug: '',
      title: 'Untitled project',
      category: 'build',
      summary: '',
      tags: [],
      status: '',
      repoUrl: ''
    });
    refreshWork();
    markDirty();
    focusEnd('[data-work-list] .work-item h3');
  };

  var addFocus = function () {
    content.focus.push({ label: 'new row', items: [] });
    refreshFocus();
    markDirty();
    focusEnd('[data-focus-list] .edit-kv-key');
  };

  var addToolkit = function () {
    content.toolkit.push({ label: 'new row', values: [] });
    refreshToolkit();
    markDirty();
    focusEnd('[data-toolkit-list] .edit-kv-key');
  };

  var addAboutParagraph = function () {
    content.about.paragraphs = Array.isArray(content.about.paragraphs)
      ? content.about.paragraphs
      : [];
    content.about.paragraphs.push('');
    refreshAbout();
    markDirty();
    focusEnd('[data-about-paragraphs] p[data-edit]');
  };

  var addCaseStudySection = function (workIndex) {
    var item = content.work[workIndex];

    if (!item || !item.caseStudy) {
      return;
    }

    item.caseStudy.sections = Array.isArray(item.caseStudy.sections)
      ? item.caseStudy.sections
      : [];
    item.caseStudy.sections.push({
      id: 'new-section',
      title: 'New section',
      paragraphs: ['']
    });
    refreshCaseStudy();
    markDirty();
    focusEnd('[data-case-study] .chapter h2');
  };

  var sectionCoordinates = function (button) {
    return {
      workIndex: Number(button.getAttribute('data-work-index')),
      sectionIndex: Number(button.getAttribute('data-section-index'))
    };
  };

  var addCaseStudyParagraph = function (button) {
    var coords = sectionCoordinates(button);
    var item = content.work[coords.workIndex];
    var section =
      item &&
      item.caseStudy &&
      item.caseStudy.sections &&
      item.caseStudy.sections[coords.sectionIndex];

    if (!section) {
      return;
    }

    section.paragraphs = Array.isArray(section.paragraphs)
      ? section.paragraphs
      : [];
    section.paragraphs.push('');
    refreshCaseStudy();
    markDirty();
    focusEnd('[data-case-study] .chapter p[data-edit]');
  };

  var addCaseStudyBullet = function (button) {
    var coords = sectionCoordinates(button);
    var item = content.work[coords.workIndex];
    var section =
      item &&
      item.caseStudy &&
      item.caseStudy.sections &&
      item.caseStudy.sections[coords.sectionIndex];

    if (!section) {
      return;
    }

    section.bullets = Array.isArray(section.bullets)
      ? section.bullets
      : [];
    section.bullets.push('');
    refreshCaseStudy();
    markDirty();
    focusEnd('[data-case-study] .chapter li span[data-edit]');
  };

  var addCaseStudyCallout = function (button) {
    var coords = sectionCoordinates(button);
    var item = content.work[coords.workIndex];
    var section =
      item &&
      item.caseStudy &&
      item.caseStudy.sections &&
      item.caseStudy.sections[coords.sectionIndex];

    if (!section) {
      return;
    }

    section.callout = section.callout || 'New callout';
    refreshCaseStudy();
    markDirty();
    focusEnd('[data-case-study] .callout p[data-edit]');
  };

  var removeWork = function (index) {
    var item = content.work[index];

    if (!item || !window.confirm('Remove this project?')) {
      return;
    }

    content.work.splice(index, 1);
    refreshWork();
    markDirty();
  };

  var removeFocus = function (index) {
    if (!content.focus[index] || !window.confirm('Remove this focus row?')) {
      return;
    }

    content.focus.splice(index, 1);
    refreshFocus();
    markDirty();
  };

  var removeToolkit = function (index) {
    if (
      !content.toolkit[index] ||
      !window.confirm('Remove this toolkit row?')
    ) {
      return;
    }

    content.toolkit.splice(index, 1);
    refreshToolkit();
    markDirty();
  };

  var removeAbout = function (index) {
    if (
      !content.about.paragraphs[index] &&
      content.about.paragraphs[index] !== ''
    ) {
      return;
    }

    if (!window.confirm('Remove this paragraph?')) {
      return;
    }

    content.about.paragraphs.splice(index, 1);
    refreshAbout();
    markDirty();
  };

  var removeContactLink = function (index) {
    if (
      !content.contact.links ||
      !content.contact.links[index] ||
      !window.confirm('Remove this contact link?')
    ) {
      return;
    }

    content.contact.links.splice(index, 1);
    refreshContact();
    markDirty();
  };

  var removeCaseStudySection = function (workIndex, sectionIndex) {
    var item = content.work[workIndex];

    if (
      !item ||
      !item.caseStudy ||
      !item.caseStudy.sections ||
      !item.caseStudy.sections[sectionIndex] ||
      !window.confirm('Remove this section?')
    ) {
      return;
    }

    item.caseStudy.sections.splice(sectionIndex, 1);
    refreshCaseStudy();
    markDirty();
  };

  var removeCaseStudyParagraph = function (
    workIndex,
    sectionIndex,
    paragraphIndex
  ) {
    var item = content.work[workIndex];
    var section =
      item &&
      item.caseStudy &&
      item.caseStudy.sections &&
      item.caseStudy.sections[sectionIndex];

    if (!section || !section.paragraphs) {
      return;
    }

    if (!window.confirm('Remove this paragraph?')) {
      return;
    }

    section.paragraphs.splice(paragraphIndex, 1);
    refreshCaseStudy();
    markDirty();
  };

  var removeCaseStudyBullet = function (
    workIndex,
    sectionIndex,
    bulletIndex
  ) {
    var item = content.work[workIndex];
    var section =
      item &&
      item.caseStudy &&
      item.caseStudy.sections &&
      item.caseStudy.sections[sectionIndex];

    if (!section || !section.bullets) {
      return;
    }

    if (!window.confirm('Remove this bullet?')) {
      return;
    }

    section.bullets.splice(bulletIndex, 1);
    refreshCaseStudy();
    markDirty();
  };

  var removeCaseStudyCallout = function (workIndex, sectionIndex) {
    var item = content.work[workIndex];
    var section =
      item &&
      item.caseStudy &&
      item.caseStudy.sections &&
      item.caseStudy.sections[sectionIndex];

    if (!section) {
      return;
    }

    if (!window.confirm('Remove this callout?')) {
      return;
    }

    section.callout = '';
    refreshCaseStudy();
    markDirty();
  };

  var removeCaseStudyLink = function (workIndex, linkIndex) {
    var item = content.work[workIndex];

    if (
      !item ||
      !item.caseStudy ||
      !item.caseStudy.links ||
      !item.caseStudy.links[linkIndex] ||
      !window.confirm('Remove this case-study link?')
    ) {
      return;
    }

    item.caseStudy.links.splice(linkIndex, 1);
    refreshCaseStudy();
    markDirty();
  };

  /* ---------- drag reorder ---------- */

  var reorder = function (kind, container) {
    var rows = $$(
      '[data-edit-row="' + kind + '"]',
      container
    );

    var order = rows
      .map(function (row) {
        return Number(row.getAttribute('data-edit-index'));
      })
      .filter(function (index) {
        return Number.isInteger(index) && index >= 0;
      });

    if (order.length < 2) {
      return;
    }

    if (kind === 'work') {
      content.work = order.map(function (index) {
        return content.work[index];
      });
      refreshWork();
    } else if (kind === 'focus') {
      content.focus = order.map(function (index) {
        return content.focus[index];
      });
      refreshFocus();
    } else if (kind === 'toolkit') {
      content.toolkit = order.map(function (index) {
        return content.toolkit[index];
      });
      refreshToolkit();
    } else if (kind === 'aboutParagraphs') {
      content.about.paragraphs = order.map(function (index) {
        return content.about.paragraphs[index];
      });
      refreshAbout();
    } else if (kind === 'contactLinks') {
      content.contact.links = order.map(function (index) {
        return content.contact.links[index];
      });
      refreshContact();
    } else if (kind === 'caseStudySections') {
      var caseStudy = currentCaseStudy();

      if (!caseStudy || !caseStudy.item.caseStudy) {
        return;
      }

      caseStudy.item.caseStudy.sections = order.map(function (index) {
        return caseStudy.item.caseStudy.sections[index];
      });
      refreshCaseStudy();
    } else {
      return;
    }

    markDirty();
  };

  var startDrag = function (event, handle) {
    if (!connected || event.button !== 0) {
      return;
    }

    var row = handle.closest('[data-edit-row]');

    if (!row) {
      return;
    }

    event.preventDefault();

    dragState = {
      row: row,
      kind: row.getAttribute('data-edit-row'),
      container: row.parentNode,
      pointerId: event.pointerId,
      moved: false
    };

    row.classList.add('is-dragging');
    document.body.classList.add('is-dragging');

    document.addEventListener('pointermove', onDragMove, {
      passive: false
    });
    document.addEventListener('pointerup', endDrag);
    document.addEventListener('pointercancel', endDrag);
  };

  var onDragMove = function (event) {
    if (!dragState) {
      return;
    }

    event.preventDefault();

    var rows = $$(
      '[data-edit-row="' + dragState.kind + '"]',
      dragState.container
    );

    var target = null;

    rows.forEach(function (row) {
      if (row === dragState.row) {
        return;
      }

      var box = row.getBoundingClientRect();

      if (
        !target &&
        event.clientY < box.top + box.height / 2
      ) {
        target = row;
      }
    });

    if (dragState.row.parentNode !== dragState.container) {
      return;
    }

    if (target) {
      if (target !== dragState.row.nextSibling) {
        dragState.container.insertBefore(dragState.row, target);
        dragState.moved = true;
      }
    } else {
      var last = rows[rows.length - 1];

      if (last !== dragState.row) {
        var nav = dragState.container.querySelector('.doc-nav');
        dragState.container.insertBefore(
          dragState.row,
          nav || null
        );
        dragState.moved = true;
      }
    }
  };

  var endDrag = function () {
    if (!dragState) {
      return;
    }

    var state = dragState;
    dragState = null;

    state.row.classList.remove('is-dragging');
    document.body.classList.remove('is-dragging');
    document.removeEventListener('pointermove', onDragMove);
    document.removeEventListener('pointerup', endDrag);
    document.removeEventListener('pointercancel', endDrag);

    if (state.moved) {
      reorder(state.kind, state.container);
    }
  };

  /* ---------- connect / save ---------- */

  var connect = async function (candidate) {
    authError.textContent = '';
    authSubmit.disabled = true;
    authSubmit.textContent = 'verifying…';
    token = candidate;

    try {
      var login = await fetchUser(candidate);

      if (login !== OWNER) {
        throw new Error(
          'This token belongs to ' + login + ', not ' + OWNER + '.'
        );
      }

      var file = await getContentFile();
      var parsed;

      try {
        parsed = JSON.parse(file.text);
      } catch (error) {
        throw new Error(
          'content.json is not valid JSON. Fix it on GitHub first.'
        );
      }

      var invalid = validateContent(parsed);

      if (invalid) {
        throw new Error(invalid);
      }

      try {
        window.sessionStorage.setItem(TOKEN_KEY, candidate);
      } catch (storageError) {
        // The editor still works in this tab.
      }

      content = parsed;
      connected = true;
      dirty = false;
      hideGate();
      document.body.classList.add('is-editing');
      applying = true;

      if (window.portfolio && window.portfolio.setContent) {
        window.portfolio.setContent(content);
      } else {
        throw new Error('The portfolio renderer is not ready. Reload the page.');
      }

      applying = false;
      activate();
    } catch (error) {
      token = '';

      try {
        window.sessionStorage.removeItem(TOKEN_KEY);
      } catch (storageError) {
        // Ignore.
      }

      connected = false;
      tokenInput.value = '';
      showGate(errorMessage(error));
    } finally {
      authSubmit.disabled = false;
      authSubmit.textContent = 'verify & open';
    }
  };

  var activate = function () {
    document.body.classList.add('is-editing');
    hideGate();
    updateUi();
    decorateAll();

    var intro = $('[data-intro]');

    if (intro) {
      intro.hidden = true;
    }
  };

  var save = async function () {
    if (!content || !connected || saving) {
      return;
    }

    var missingIndex = content.work.findIndex(function (item) {
      return !item.title || !String(item.title).trim();
    });

    if (missingIndex !== -1) {
      updateUi();
      setEditState('project ' + (missingIndex + 1) + ' needs a title', 'dirty');
      return;
    }

    var seen = {};

    content.work.forEach(function (item, index) {
      var base = (
        item.slug || window.portfolio.slugify(item.title, 'case-study')
      ).trim();
      var slug = base || 'case-study';
      var suffix = 2;

      while (seen[slug]) {
        slug = base + '-' + suffix;
        suffix += 1;
      }

      item.slug = slug;
      seen[slug] = true;
    });

    saving = true;
    updateUi();
    setEditState('saving…', '');

    try {
      await putContent(JSON.stringify(content, null, 2) + '\n');
      dirty = false;
      saving = false;
      updateUi();
      setEditState('saved — publishing in ~1–2 min', 'saved');
    } catch (error) {
      saving = false;
      updateUi();
      setEditState(errorMessage(error), 'dirty');
    }
  };

  /* ---------- event wiring ---------- */

  var bindEvents = function () {
    document.addEventListener('input', function (event) {
      var target = event.target;

      if (!connected || !target || !target.matches || !target.matches('[data-edit]')) {
        return;
      }

      setInlineValue(target);
    });

    document.addEventListener('focusout', function (event) {
      var target = event.target;

      if (!connected || !target || !target.matches || !target.matches('[data-edit]')) {
        return;
      }

      normalizeEditable(target);
    });

    document.addEventListener('keydown', function (event) {
      var target = event.target;

      if (event.key === 'Escape') {
        if (popover && !popover.hidden) {
          event.preventDefault();
          closePopover();
          return;
        }

        if (gate && !gate.hidden) {
          event.preventDefault();
          exitToPublic();
          return;
        }
      }

      if (
        (event.ctrlKey || event.metaKey) &&
        event.key.toLowerCase() === 's'
      ) {
        event.preventDefault();
        save();
        return;
      }

      if (
        target &&
        target.matches &&
        target.matches('[data-edit]') &&
        event.key === 'Enter' &&
        target.tagName !== 'P' &&
        !event.shiftKey
      ) {
        event.preventDefault();
        target.blur();
      }
    });

    document.addEventListener('paste', function (event) {
      var target = event.target;

      if (
        !connected ||
        !target ||
        !target.matches ||
        !target.matches('[data-edit]')
      ) {
        return;
      }

      event.preventDefault();
      var text =
        (event.clipboardData || window.clipboardData).getData(
          'text/plain'
        ) || '';

      if (target.tagName !== 'P') {
        text = text.replace(/\s*\n+\s*/g, ' ');
      }

      if (
        !document.execCommand ||
        !document.execCommand('insertText', false, text)
      ) {
        var selection = window.getSelection();

        if (selection && selection.rangeCount) {
          var range = selection.getRangeAt(0);
          range.deleteContents();
          range.insertNode(document.createTextNode(text));
          range.collapse(false);
        }
      }
    });

    document.addEventListener('click', function (event) {
      if (!connected) {
        return;
      }

      var category = event.target.closest('[data-edit-category]');

      if (category) {
        event.preventDefault();
        var index = Number(category.getAttribute('data-edit-category'));
        var item = content.work[index];

        if (item) {
          item.category =
            item.category === 'secure' ? 'build' : 'secure';
          category.className = 'tag tag--' + item.category;
          category.textContent =
            item.category === 'secure' ? '[secure]' : '[build]';
          var card = category.closest('.work-item');

          if (card) {
            card.dataset.category = item.category;
          }

          markDirty();
        }

        return;
      }

      var meta = event.target.closest('[data-edit-meta]');

      if (meta) {
        event.preventDefault();
        var kind = meta.getAttribute('data-edit-meta');
        var metaIndex = Number(meta.getAttribute('data-edit-index'));

        if (kind === 'work') {
          openWorkMeta(metaIndex);
        } else if (kind === 'profile') {
          openProfileMeta();
        } else if (kind === 'contactGithub') {
          openContactGithub();
        } else if (kind === 'contactLink') {
          openContactLink(metaIndex);
        } else if (kind === 'caseStudyLink') {
          openCaseStudyLink(
            Number(meta.getAttribute('data-work-index')),
            Number(meta.getAttribute('data-link-index'))
          );
        }

        return;
      }

      var remove = event.target.closest('[data-edit-remove]');

      if (remove) {
        event.preventDefault();
        var removeKind = remove.getAttribute('data-edit-remove');
        var removeIndex = Number(remove.getAttribute('data-edit-index'));

        if (removeKind === 'work') {
          removeWork(removeIndex);
        } else if (removeKind === 'focus') {
          removeFocus(removeIndex);
        } else if (removeKind === 'toolkit') {
          removeToolkit(removeIndex);
        } else if (removeKind === 'aboutParagraphs') {
          removeAbout(removeIndex);
        } else if (removeKind === 'contactLinks') {
          removeContactLink(removeIndex);
        } else if (removeKind === 'caseStudySection') {
          removeCaseStudySection(
            Number(remove.getAttribute('data-work-index')),
            Number(remove.getAttribute('data-section-index'))
          );
        } else if (removeKind === 'caseStudyParagraph') {
          removeCaseStudyParagraph(
            Number(remove.getAttribute('data-work-index')),
            Number(remove.getAttribute('data-section-index')),
            Number(remove.getAttribute('data-paragraph-index'))
          );
        } else if (removeKind === 'caseStudyBullet') {
          removeCaseStudyBullet(
            Number(remove.getAttribute('data-work-index')),
            Number(remove.getAttribute('data-section-index')),
            Number(remove.getAttribute('data-bullet-index'))
          );
        } else if (removeKind === 'caseStudyCallout') {
          removeCaseStudyCallout(
            Number(remove.getAttribute('data-work-index')),
            Number(remove.getAttribute('data-section-index'))
          );
        } else if (removeKind === 'caseStudyLink') {
          removeCaseStudyLink(
            Number(remove.getAttribute('data-work-index')),
            Number(remove.getAttribute('data-link-index'))
          );
        }

        return;
      }

      var add = event.target.closest('[data-edit-add]');

      if (add) {
        event.preventDefault();
        var addKind = add.getAttribute('data-edit-add');

        if (addKind === 'work') {
          addProject();
        } else if (addKind === 'focus') {
          addFocus();
        } else if (addKind === 'toolkit') {
          addToolkit();
        } else if (addKind === 'aboutParagraph') {
          addAboutParagraph();
        } else if (addKind === 'contactLink') {
          openNewContactLink();
        } else if (addKind === 'caseStudySection') {
          addCaseStudySection(
            Number(add.getAttribute('data-work-index'))
          );
        } else if (addKind === 'caseStudyParagraph') {
          addCaseStudyParagraph(add);
        } else if (addKind === 'caseStudyBullet') {
          addCaseStudyBullet(add);
        } else if (addKind === 'caseStudyCallout') {
          addCaseStudyCallout(add);
        } else if (addKind === 'caseStudyLink') {
          openNewCaseStudyLink(
            Number(add.getAttribute('data-work-index'))
          );
        }

        return;
      }
    });

    document.addEventListener('pointerdown', function (event) {
      if (!connected) {
        return;
      }

      var handle = event.target.closest('[data-drag-handle]');

      if (handle) {
        startDrag(event, handle);
      }
    });

    window.addEventListener('beforeunload', function (event) {
      if (dirty) {
        event.preventDefault();
        event.returnValue = '';
      }
    });

    document.addEventListener('portfolio:content', function (event) {
      if (applying || !connected || !content) {
        return;
      }

      if (window.portfolio) {
        if (isCaseStudyPage) {
          window.portfolio.applyCaseStudy(content);
        } else {
          window.portfolio.applySiteContent(content);
        }

        decorateAll();
      }
    });
  };

  /* ---------- boot ---------- */

  var boot = function () {
    buildGate();
    buildPopover();
    buildEditbar();
    bindEvents();

    var stored = '';

    try {
      stored = window.sessionStorage.getItem(TOKEN_KEY) || '';
    } catch (error) {
      stored = '';
    }

    if (stored) {
      tokenInput.value = stored;
      showGate();
      connect(stored);
    } else {
      showGate();
    }
  };

  boot();
})();
