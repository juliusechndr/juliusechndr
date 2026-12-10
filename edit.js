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
  var dockBadge;
  var dockGroups;
  var dockHead;

  var popover;
  var popTitle;
  var popFields;
  var popError;
  var popForm;
  var popCancel;
  var popSubmit;
  var popState = null;
  var categoryMenu = null;
  var blockMenu = null;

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

    if (
      candidate.customSections !== undefined &&
      !Array.isArray(candidate.customSections)
    ) {
      return 'content.json customSections must be an array.';
    }

    if (
      candidate.hiddenSections !== undefined &&
      !Array.isArray(candidate.hiddenSections)
    ) {
      return 'content.json hiddenSections must be an array.';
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

    if (dockBadge) {
      dockBadge.textContent = dirty ? '*' : '';
    }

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
          'GitHub could not find the requested file. Check the token repository access.';
      } else if (response.status === 409) {
        message =
          'The file changed on GitHub. Reload the editor and try again.';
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

  var fileToBase64 = function (file) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();

      reader.onload = function () {
        var bytes = new Uint8Array(reader.result);
        var binary = '';
        var chunk = 0x8000;

        for (var index = 0; index < bytes.length; index += chunk) {
          binary += String.fromCharCode.apply(
            null,
            bytes.subarray(index, index + chunk)
          );
        }

        resolve(btoa(binary));
      };

      reader.onerror = function () {
        reject(new Error('Could not read the selected image.'));
      };

      reader.readAsArrayBuffer(file);
    });
  };

  var uploadImage = async function (file) {
    if (!file) {
      return '';
    }

    if (!/^image\//i.test(file.type || '')) {
      throw new Error('Choose an image file.');
    }

    if (file.size > 8 * 1024 * 1024) {
      throw new Error('Images must be smaller than 8 MB.');
    }

    var original = file.name || 'image';
    var dot = original.lastIndexOf('.');
    var extension = dot >= 0 ? original.slice(dot + 1).toLowerCase() : '';
    var base = dot >= 0 ? original.slice(0, dot) : original;
    var safeBase = window.portfolio.slugify(base, 'image');
    var allowed = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'avif'];

    if (allowed.indexOf(extension) === -1) {
      throw new Error(
        'Use a PNG, JPG, GIF, WebP, SVG, or AVIF image.'
      );
    }

    var path =
      'assets/media/' +
      Date.now() +
      '-' +
      Math.random().toString(36).slice(2, 7) +
      '-' +
      safeBase +
      '.' +
      extension;
    var data = await fileToBase64(file);

    await apiFetch(
      '/repos/' + OWNER + '/' + REPO + '/contents/' + path,
      {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          message: 'Upload portfolio image',
          content: data,
          branch: BRANCH
        })
      }
    );

    return path;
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
      'Connect a fine-grained GitHub token to edit the page in place. Only the account juliusechndr is accepted. This editor writes content.json and uploaded images; README.md is not touched.'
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
    popSubmit = makeEl(
      'button',
      'edit-button edit-button--primary',
      'apply'
    );
    popSubmit.type = 'submit';
    actions.appendChild(popSubmit);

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

      popError.textContent = '';
      var values = {};

      $$('[name]', popForm).forEach(function (field) {
        if (field.type === 'file') {
          values[field.name] = field.files && field.files[0]
            ? field.files[0]
            : null;
        } else {
          values[field.name] = field.value;
        }
      });

      var result;

      try {
        result = popState.submit(values);
      } catch (error) {
        popError.textContent = errorMessage(error);
        return;
      }

      if (result && typeof result.then === 'function') {
        popSubmit.disabled = true;
        popSubmit.textContent = 'working…';

        result
          .then(function () {
            closePopover();
          })
          .catch(function (error) {
            popError.textContent = errorMessage(error);
          })
          .finally(function () {
            popSubmit.disabled = false;
            popSubmit.textContent = 'apply';
          });
        return;
      }

      closePopover();
    });
  };

  var openPopover = function (state) {
    popState = state;
    popTitle.textContent = state.title || 'Properties';
    popFields.textContent = '';
    popError.textContent = '';

    if (popSubmit) {
      popSubmit.disabled = false;
      popSubmit.textContent = 'apply';
    }

    state.fields.forEach(function (field) {
      var label = makeEl('label', 'edit-field');
      label.appendChild(makeEl('span', null, field.label));

      var input;

      if (field.type === 'textarea') {
        input = document.createElement('textarea');
        input.rows = field.rows || 3;
        input.value = field.value === undefined ? '' : field.value;
      } else if (field.type === 'select') {
        input = document.createElement('select');

        (field.options || []).forEach(function (option) {
          var value =
            typeof option === 'string' ? option : option.value;
          var optionLabel =
            typeof option === 'string' ? option : option.label;
          var optionNode = document.createElement('option');
          optionNode.value = value;
          optionNode.textContent = optionLabel;
          input.appendChild(optionNode);
        });

        input.value =
          field.value === undefined ? '' : String(field.value);
      } else {
        input = document.createElement('input');
        input.type = field.type || 'text';
        input.value = field.value === undefined ? '' : field.value;
      }

      input.name = field.name;
      input.placeholder = field.placeholder || '';

      if (field.type === 'url' || field.inputMode === 'url') {
        input.inputMode = 'url';
      }

      if (field.type === 'file') {
        input.accept = field.accept || '';
        input.value = '';
      }

      label.appendChild(input);

      if (field.hint) {
        label.appendChild(
          makeEl('span', 'edit-field__hint', field.hint)
        );
      }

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
        button.setAttribute('data-pop-action', action.label);
        button.addEventListener('click', function () {
          popError.textContent = '';
          var result;

          try {
            result = action.action();
          } catch (error) {
            popError.textContent = errorMessage(error);
            return;
          }

          if (result && typeof result.then === 'function') {
            button.disabled = true;
            result
              .then(function () {
                button.disabled = false;
              })
              .catch(function (error) {
                button.disabled = false;
                popError.textContent = errorMessage(error);
              });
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

  /* ---------- draggable editor dock ---------- */

  var dockPositionKey = 'jcEditDockPosition';
  var dockCollapsedKey = 'jcEditDockCollapsed';
  var defaultSectionOrder = [
    'work',
    'focus',
    'toolkit',
    'about',
    'contact'
  ];

  var getSectionOrder = function () {
    if (
      window.portfolio &&
      typeof window.portfolio.normalizeSectionOrder === 'function'
    ) {
      return window.portfolio.normalizeSectionOrder(
        content && content.sectionOrder,
        content && content.customSections
      );
    }

    return defaultSectionOrder.slice();
  };

  var customSectionIndex = function (id) {
    return (Array.isArray(content.customSections)
      ? content.customSections
      : []
    ).findIndex(function (section) {
      return section && section.id === id;
    });
  };

  var sectionTitle = function (id) {
    var index = customSectionIndex(id);

    if (index >= 0) {
      return content.customSections[index].title || 'Section';
    }

    return (
      (content.sections &&
        content.sections[id] &&
        content.sections[id].title) ||
      id
    );
  };

  var sectionIsHidden = function (id) {
    return Boolean(
      content &&
        Array.isArray(content.hiddenSections) &&
        content.hiddenSections.indexOf(id) !== -1
    );
  };

  var blockPathFor = function (owner) {
    if (!owner) {
      return '';
    }

    if (owner.kind === 'custom') {
      return 'customSections.' + owner.index + '.blocks';
    }

    if (owner.kind === 'caseStudy') {
      return (
        'work.' +
        owner.workIndex +
        '.caseStudy.sections.' +
        owner.sectionIndex +
        '.blocks'
      );
    }

    return owner.path || '';
  };

  var ownerFromPath = function (path) {
    var custom = /^customSections\.(\d+)\.blocks/.exec(path || '');

    if (custom) {
      return { kind: 'custom', index: Number(custom[1]) };
    }

    var study = /^work\.(\d+)\.caseStudy\.sections\.(\d+)\.blocks/.exec(
      path || ''
    );

    if (study) {
      return {
        kind: 'caseStudy',
        workIndex: Number(study[1]),
        sectionIndex: Number(study[2])
      };
    }

    return null;
  };

  var blocksFor = function (owner) {
    var path = blockPathFor(owner);
    var blocks = getPath(content, path);

    if (!Array.isArray(blocks)) {
      blocks = [];
      setPath(content, path, blocks);
    }

    return blocks;
  };

  var uniqueCustomId = function (base) {
    var used = {};
    var source = base || 'section';

    defaultSectionOrder.forEach(function (key) {
      used[key] = true;
    });

    (Array.isArray(content.customSections)
      ? content.customSections
      : []
    ).forEach(function (section) {
      if (section && section.id) {
        used[section.id] = true;
      }
    });

    var id = window.portfolio.slugify(source, 'section');
    var suffix = 2;

    while (used[id]) {
      id =
        window.portfolio.slugify(source, 'section') +
        '-' +
        suffix;
      suffix += 1;
    }

    return id;
  };

  var dockButton = function (label, attributes) {
    var button = makeEl('button', 'edit-button', label);
    button.type = 'button';

    Object.keys(attributes || {}).forEach(function (key) {
      button.setAttribute(key, attributes[key]);
    });

    return button;
  };

  var addDockGroup = function (key, title, actions, note, options) {
    options = options || {};
    var group = makeEl('section', 'edit-dock__group');
    group.setAttribute('data-dock-group', key);

    if (options.hidden) {
      group.classList.add('is-hidden');
    }

    var head = makeEl('div', 'edit-dock__group-head');
    var heading = makeEl('h3', null, title);
    head.appendChild(heading);

    if (options.hidden) {
      head.appendChild(
        makeEl('span', 'edit-dock__hidden', 'hidden')
      );
    }

    if (key !== 'profile' && key !== 'caseStudy') {
      var moves = makeEl('span', 'edit-dock__moves');

      [-1, 1].forEach(function (direction) {
        var button = makeEl(
          'button',
          'edit-dock__move',
          direction < 0 ? '↑' : '↓'
        );
        button.type = 'button';
        button.setAttribute('data-dock-move', key);
        button.setAttribute('data-dock-direction', String(direction));
        button.setAttribute(
          'aria-label',
          (direction < 0 ? 'Move ' : 'Move ') +
            title +
            (direction < 0 ? ' up' : ' down')
        );
        moves.appendChild(button);
      });

      head.appendChild(moves);
    }

    group.appendChild(head);

    if (actions && actions.length) {
      var row = makeEl('div', 'edit-dock__group-actions');

      actions.forEach(function (action) {
        var button = dockButton(action.label, action.attributes);

        if (action.className) {
          button.classList.add(action.className);
        }

        row.appendChild(button);
      });

      group.appendChild(row);
    }

    if (note) {
      group.appendChild(makeEl('p', 'edit-dock__note', note));
    }

    dockGroups.appendChild(group);
  };

  var renderDockGroups = function () {
    if (!dockGroups || !content) {
      return;
    }

    var scrollTop = dockGroups.scrollTop;
    dockGroups.textContent = '';

    if (!isCaseStudyPage) {
      addDockGroup(
        'profile',
        'Profile',
        [
          {
            label: 'role',
            attributes: { 'data-edit-meta': 'profile' }
          }
        ],
        'Name, role parts, and status are edited inline.'
      );

      getSectionOrder().forEach(function (key) {
        var customIndex = customSectionIndex(key);
        var custom =
          customIndex >= 0 && content.customSections[customIndex];
        var section =
          custom || (content.sections && content.sections[key]);
        var title =
          (section && section.title) ||
          key.charAt(0).toUpperCase() + key.slice(1);
        var actions = [];
        var note = '';
        var hidden = sectionIsHidden(key);

        if (key === 'work') {
          actions.push({
            label: '+ project',
            attributes: { 'data-edit-add': 'work' }
          });
          note = 'Project categories are chosen from Focus labels.';
        } else if (key === 'focus') {
          actions.push({
            label: '+ focus',
            attributes: { 'data-edit-add': 'focus' }
          });
          note = 'Focus labels become project categories.';
        } else if (key === 'toolkit') {
          actions.push({
            label: '+ row',
            attributes: { 'data-edit-add': 'toolkit' }
          });
        } else if (key === 'about') {
          actions.push({
            label: '+ paragraph',
            attributes: { 'data-edit-add': 'aboutParagraph' }
          });
        } else if (key === 'contact') {
          actions.push({
            label: '+ link',
            attributes: { 'data-edit-add': 'contactLink' }
          });
        }

        if (custom) {
          actions.push({
            label: '+ block',
            attributes: {
              'data-edit-add': 'block',
              'data-block-path':
                'customSections.' + customIndex + '.blocks'
            }
          });
          actions.push({
            label: 'remove',
            className: 'edit-button--danger',
            attributes: { 'data-section-remove': key }
          });
          note =
            'Add text and media blocks. Drag blocks by their grip.';
        }

        actions.push({
          label: hidden ? 'show' : 'hide',
          attributes: { 'data-section-toggle': key }
        });

        addDockGroup(key, title, actions, note, {
          hidden: hidden
        });
      });

      var newSection = makeEl('div', 'edit-dock__new-section');
      newSection.appendChild(
        dockButton('+ content section', {
          'data-edit-add': 'customSection'
        })
      );
      newSection.appendChild(
        makeEl(
          'p',
          'edit-dock__note',
          'Content sections can hold text, images, videos, audio, and links.'
        )
      );
      dockGroups.appendChild(newSection);
    } else {
      var caseStudy = currentCaseStudy();
      var actions = [];

      if (caseStudy && caseStudy.item.caseStudy) {
        actions.push({
          label: '+ section',
          attributes: {
            'data-edit-add': 'caseStudySection',
            'data-work-index': String(caseStudy.index)
          }
        });
        actions.push({
          label: '+ link',
          attributes: {
            'data-edit-add': 'caseStudyLink',
            'data-work-index': String(caseStudy.index)
          }
        });
        actions.push({
          label: 'cover',
          attributes: {
            'data-edit-meta': 'caseStudyCover',
            'data-work-index': String(caseStudy.index)
          }
        });
      }

      addDockGroup(
        'caseStudy',
        'Case study',
        actions,
        'Drag sections by their heading grips. Use + on a section to add media blocks.'
      );
    }

    dockGroups.scrollTop = scrollTop;
  };

  var moveSection = function (key, direction) {
    var order = getSectionOrder();
    var index = order.indexOf(key);

    if (index < 0) {
      return;
    }

    var next = index + direction;

    if (next < 0 || next >= order.length) {
      return;
    }

    order.splice(index, 1);
    order.splice(next, 0, key);
    content.sectionOrder = order;
    window.portfolio.applySectionOrder(order, content.customSections);
    renderDockGroups();
    markDirty();
  };

  var saveDockPosition = function () {
    try {
      window.sessionStorage.setItem(
        dockPositionKey,
        JSON.stringify({
          left: editbar.offsetLeft,
          top: editbar.offsetTop
        })
      );
    } catch (error) {
      // Position memory is optional.
    }
  };

  var clampDock = function (left, top) {
    var leftLimit = Math.max(8, window.innerWidth - editbar.offsetWidth - 8);
    var topLimit = Math.max(8, window.innerHeight - editbar.offsetHeight - 8);

    return {
      left: Math.min(Math.max(8, left), leftLimit),
      top: Math.min(Math.max(8, top), topLimit)
    };
  };

  var placeDock = function (left, top) {
    var position = clampDock(left, top);
    editbar.style.left = position.left + 'px';
    editbar.style.top = position.top + 'px';
    editbar.style.right = 'auto';
    editbar.style.bottom = 'auto';
  };

  var restoreDockPosition = function () {
    var value = '';

    try {
      value = window.sessionStorage.getItem(dockPositionKey) || '';
    } catch (error) {
      value = '';
    }

    if (!value) {
      return;
    }

    try {
      var position = JSON.parse(value);

      if (
        position &&
        typeof position.left === 'number' &&
        typeof position.top === 'number'
      ) {
        placeDock(position.left, position.top);
      }
    } catch (error) {
      // Ignore malformed saved position.
    }
  };

  var startDockDrag = function (event) {
    if (event.button !== 0 || event.target.closest('button')) {
      return;
    }

    event.preventDefault();
    var rect = editbar.getBoundingClientRect();
    var offsetX = event.clientX - rect.left;
    var offsetY = event.clientY - rect.top;

    var move = function (moveEvent) {
      placeDock(
        moveEvent.clientX - offsetX,
        moveEvent.clientY - offsetY
      );
    };

    var end = function () {
      document.removeEventListener('pointermove', move);
      document.removeEventListener('pointerup', end);
      document.removeEventListener('pointercancel', end);
      document.body.classList.remove('is-dock-dragging');
      saveDockPosition();
    };

    document.body.classList.add('is-dock-dragging');
    document.addEventListener('pointermove', move);
    document.addEventListener('pointerup', end);
    document.addEventListener('pointercancel', end);
  };

  var toggleDockCollapsed = function () {
    var collapsed = !editbar.classList.contains('is-collapsed');
    editbar.classList.toggle('is-collapsed', collapsed);

    try {
      window.sessionStorage.setItem(
        dockCollapsedKey,
        collapsed ? '1' : '0'
      );
    } catch (error) {
      // Ignore.
    }

    var button = $('[data-edit-collapse]', editbar);

    if (button) {
      button.textContent = collapsed ? '+' : '–';
      button.setAttribute(
        'aria-label',
        collapsed ? 'Expand editor' : 'Collapse editor'
      );
    }
  };

  var buildDock = function () {
    editbar = makeEl('div', 'edit-dock');
    editbar.setAttribute('data-editbar', '');
    editbar.hidden = true;

    dockHead = makeEl('div', 'edit-dock__head');
    var grip = makeEl('span', 'edit-dock__grip', '::');
    grip.setAttribute('aria-hidden', 'true');
    dockHead.appendChild(grip);
    dockHead.appendChild(makeEl('span', 'edit-dock__title', '>_ editor'));
    dockBadge = makeEl('span', 'edit-dock__badge', '');
    dockHead.appendChild(dockBadge);

    var collapse = makeEl('button', 'edit-dock__collapse', '–');
    collapse.type = 'button';
    collapse.setAttribute('data-edit-collapse', '');
    collapse.setAttribute('aria-label', 'Collapse editor');
    collapse.addEventListener('click', toggleDockCollapsed);
    dockHead.appendChild(collapse);
    editbar.appendChild(dockHead);

    var body = makeEl('div', 'edit-dock__body');
    dockGroups = makeEl('div', 'edit-dock__groups');
    body.appendChild(dockGroups);
    editbar.appendChild(body);

    var foot = makeEl('div', 'edit-dock__foot');
    editState = makeEl('span', 'edit-dock__state', 'saved');
    editState.setAttribute('data-edit-state', '');
    foot.appendChild(editState);

    discardButton = dockButton('discard');
    discardButton.setAttribute('data-edit-discard', '');
    foot.appendChild(discardButton);

    saveButton = dockButton('save', {
      class: 'edit-button edit-button--primary'
    });
    saveButton.className = 'edit-button edit-button--primary';
    saveButton.setAttribute('data-edit-save', '');
    saveButton.disabled = true;
    foot.appendChild(saveButton);

    exitButton = dockButton('exit');
    exitButton.setAttribute('data-edit-exit', '');
    foot.appendChild(exitButton);

    editbar.appendChild(foot);
    document.body.appendChild(editbar);

    dockHead.addEventListener('pointerdown', startDockDrag);
    saveButton.addEventListener('click', save);
    discardButton.addEventListener('click', function () {
      if (!dirty || !window.confirm('Discard unsaved changes?')) {
        return;
      }

      window.location.reload();
    });
    exitButton.addEventListener('click', function () {
      if (dirty && !window.confirm('Discard unsaved changes and exit edit mode?')) {
        return;
      }

      exitToPublic();
    });

    var collapsed = '';

    try {
      collapsed =
        window.sessionStorage.getItem(dockCollapsedKey) || '';
    } catch (error) {
      collapsed = '';
    }

    if (collapsed === '1') {
      editbar.classList.add('is-collapsed');
      collapse.textContent = '+';
      collapse.setAttribute('aria-label', 'Expand editor');
    }

    restoreDockPosition();
    updateUi();
    renderDockGroups();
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
      var index = Number(element.getAttribute('data-edit-category'));
      var item = content && content.work && content.work[index];
      element.setAttribute('tabindex', '0');
      element.setAttribute('role', 'button');
      element.setAttribute('aria-haspopup', 'listbox');
      element.setAttribute(
        'aria-label',
        'Change project category; current ' +
          (item && item.category ? item.category : 'build')
      );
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

    var sectionTitle = /^sections\.([a-z]+)\.title$/.exec(path);
    var customTitle = /^customSections\.(\d+)\.title$/.exec(path);
    var dockKey = '';

    if (sectionTitle) {
      dockKey = sectionTitle[1];
    } else if (customTitle) {
      var customRow = content.customSections[Number(customTitle[1])];
      dockKey = customRow && customRow.id;
    }

    if (dockKey && dockGroups) {
      var dockHeading = dockGroups.querySelector(
        '[data-dock-group="' + dockKey + '"] h3'
      );

      if (dockHeading && value) {
        dockHeading.textContent = String(value).trim();
      }
    }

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

  var closeCategoryMenu = function () {
    if (!categoryMenu) {
      return;
    }

    categoryMenu.remove();
    categoryMenu = null;
  };

  var categoryMenuLabels = function (current) {
    var labels = [];
    var seen = {};

    (Array.isArray(content.focus) ? content.focus : []).forEach(
      function (row) {
        if (!row || !row.label) {
          return;
        }

        var label = String(row.label).trim();
        var key = label.toLowerCase();

        if (!seen[key]) {
          seen[key] = true;
          labels.push({
            label: label,
            secure: Boolean(row.secure)
          });
        }
      }
    );

    if (current) {
      var currentKey = String(current).trim().toLowerCase();

      if (!seen[currentKey]) {
        labels.push({
          label: current,
          secure: currentKey === 'secure'
        });
      }
    }

    return labels;
  };

  var applyCategory = function (index, label) {
    var item = content.work[index];

    if (!item) {
      return;
    }

    item.category = label;

    var focusRow = (Array.isArray(content.focus)
      ? content.focus
      : []
    ).filter(function (row) {
      return row && row.label === label;
    })[0];
    var secure =
      Boolean(focusRow && focusRow.secure) ||
      label.toLowerCase() === 'secure';

    $$('[data-edit-category="' + index + '"]').forEach(function (
      chip
    ) {
      chip.className = 'tag ' + (secure ? 'tag--secure' : 'tag--build');
      chip.textContent = '[' + label + ']';
      chip.setAttribute(
        'aria-label',
        'Change project category; current ' + label
      );

      var card = chip.closest('.work-item');

      if (card) {
        card.dataset.category = label;
      }
    });

    markDirty();
  };

  var openCategoryMenu = function (chip, index) {
    closeCategoryMenu();

    var item = content.work[index];

    if (!item) {
      return;
    }

    var labels = categoryMenuLabels(item.category || 'build');
    var menu = makeEl('div', 'edit-category-menu');
    menu.setAttribute('role', 'listbox');
    menu.setAttribute('aria-label', 'Project category');

    labels.forEach(function (option) {
      var button = makeEl(
        'button',
        'edit-category-option' + (option.secure ? ' is-secure' : ''),
        option.label
      );
      button.type = 'button';
      button.setAttribute('role', 'option');
      button.setAttribute(
        'aria-selected',
        option.label === item.category ? 'true' : 'false'
      );

      if (option.label === item.category) {
        button.classList.add('is-current');
      }

      button.addEventListener('click', function (event) {
        event.preventDefault();
        event.stopPropagation();
        applyCategory(index, option.label);
        closeCategoryMenu();
        chip.focus();
      });

      menu.appendChild(button);
    });

    document.body.appendChild(menu);

    var rect = chip.getBoundingClientRect();
    var width = Math.max(170, menu.offsetWidth);
    var left = Math.min(rect.left, window.innerWidth - width - 8);
    var top = rect.bottom + 6;

    if (top + menu.offsetHeight > window.innerHeight - 8) {
      top = Math.max(8, rect.top - menu.offsetHeight - 6);
    }

    menu.style.left = Math.max(8, left) + 'px';
    menu.style.top = Math.max(8, top) + 'px';
    categoryMenu = menu;

    var active =
      menu.querySelector('.is-current') || menu.querySelector('button');

    if (active) {
      active.focus();
    }
  };

  var focusLabelIndex = function (element) {
    var path = element.getAttribute('data-edit') || '';
    var match = /^focus\.(\d+)\.label$/.exec(path);
    return match ? Number(match[1]) : -1;
  };

  var normalizeFocusLabel = function (element) {
    var index = focusLabelIndex(element);

    if (index < 0) {
      return false;
    }

    var row = content.focus[index];

    if (!row) {
      return true;
    }

    var oldLabel = element.getAttribute('data-old-label') || '';
    var label = element.textContent
      .replace(/\s+/g, ' ')
      .trim();

    if (!label) {
      label = oldLabel || row.label || 'focus';
    }

    var duplicate = content.focus.some(function (entry, entryIndex) {
      return (
        entry &&
        entryIndex !== index &&
        String(entry.label || '').trim().toLowerCase() ===
          label.toLowerCase()
      );
    });

    if (duplicate) {
      label = oldLabel || row.label;
      element.textContent = label;
      row.label = label;
      updateUi();
      setEditState('Focus labels must be unique', 'dirty');
      return true;
    }

    element.textContent = label;
    row.label = label;

    if (oldLabel && oldLabel !== label) {
      content.work.forEach(function (item) {
        if (item.category === oldLabel) {
          item.category = label;
        }
      });
      refreshWork();
    }

    element.setAttribute('data-old-label', label);
    markDirty();
    return true;
  };

  /* ---------- row tools / drag ---------- */

  var addRowTools = function (row, kind, index, metaKind) {
    if (row.querySelector(':scope > .edit-row-tools')) {
      return;
    }

    var tools = makeEl('div', 'edit-row-tools');
    var grip = makeButton('::', 'edit-tool--grip', {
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

  var decorateWork = function () {
    var list = $('[data-work-list]');

    if (!list) {
      return;
    }

    $$('.work-item[data-edit-row="work"]', list).forEach(function (card) {
      var index = Number(card.getAttribute('data-edit-index'));
      addRowTools(card, 'work', index, 'work');
      var tools = card.querySelector(':scope > .edit-row-tools');

      if (tools && !tools.querySelector('[data-edit-meta="workCover"]')) {
        tools.insertBefore(
          makeButton('▣', '', {
            'data-edit-meta': 'workCover',
            'data-edit-index': String(index),
            'aria-label': 'Edit project cover',
            title: 'Project cover'
          }),
          tools.children[1] || null
        );
      }
    });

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
      makeButton('::', 'edit-tool--grip', {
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
        if (
          paragraph.closest('.callout') ||
          paragraph.closest('[data-content-blocks]')
        ) {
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
          bullet.closest('[data-content-blocks]') ||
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

      var callout = section.querySelector(':scope > .callout p[data-edit]');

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
  };

  var decorateBlocks = function () {
    $$('[data-content-block]').forEach(function (block) {
      if (block.querySelector(':scope > .edit-block-tools')) {
        return;
      }

      var path = block.getAttribute('data-block-path');
      var kind = block.getAttribute('data-block-kind');
      var tools = makeEl('div', 'edit-block-tools');

      block.classList.add('edit-content-block');
      tools.appendChild(
        makeButton('::', 'edit-tool--grip', {
          'data-drag-handle': 'contentBlock',
          'aria-label': 'Drag block'
        })
      );

      if (
        kind === 'image' ||
        kind === 'video' ||
        kind === 'audio' ||
        kind === 'link'
      ) {
        tools.appendChild(
          makeButton('⋯', '', {
            'data-edit-meta': 'block',
            'data-block-path': path,
            'aria-label': 'Edit media block',
            title: 'Edit media'
          })
        );
      }

      tools.appendChild(
        makeButton('×', 'edit-tool--danger', {
          'data-edit-remove': 'contentBlock',
          'data-block-path': path,
          'aria-label': 'Remove block'
        })
      );
      block.appendChild(tools);
    });
  };

  var decorateBlockContainers = function () {
    $$('[data-content-blocks]').forEach(function (container) {
      var path = container.getAttribute('data-block-path');

      if (!path) {
        return;
      }

      if (container.querySelector(':scope > .edit-block-add')) {
        return;
      }

      container.appendChild(
        makeButton('+ block', 'edit-block-add', {
          'data-edit-add': 'block',
          'data-block-path': path,
          'aria-label': 'Add a block'
        })
      );
    });
  };

  var decoratePageSections = function () {
    if (isCaseStudyPage) {
      return;
    }

    $$('.pane__inner > section.chapter[data-section]').forEach(
      function (section) {
        section.setAttribute('data-edit-row', 'pageSection');
        section.classList.add('edit-page-section');

        if (section.querySelector(':scope > .edit-section-grip')) {
          return;
        }

        var heading = section.querySelector('h2');
        var label =
          (heading && heading.textContent.trim()) ||
          section.id;
        var grip = makeButton('::', 'edit-tool--grip edit-section-grip', {
          'data-drag-handle': 'section',
          'data-section-id': section.id,
          'aria-label': 'Drag ' + label + ' section'
        });
        section.appendChild(grip);
      }
    );
  };

  var decorateAll = function () {
    decoratePageSections();
    decorateWork();
    decorateFocus();
    decorateToolkit();
    decorateAbout();
    decorateContact();
    decorateCaseStudy();
    decorateBlocks();
    decorateBlockContainers();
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

    window.portfolio.renderWork(content.work, content.focus);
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
    var defaultCategory = 'build';
    var firstFocus = (Array.isArray(content.focus) ? content.focus : []).filter(
      function (row) {
        return row && row.label;
      }
    )[0];

    if (firstFocus) {
      defaultCategory = firstFocus.label;
    }

    content.work.push({
      slug: '',
      title: 'Untitled project',
      category: defaultCategory,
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
    var seen = {};
    var base = 'new focus';
    var label = base;
    var suffix = 2;

    (Array.isArray(content.focus) ? content.focus : []).forEach(
      function (row) {
        if (row && row.label) {
          seen[String(row.label).trim().toLowerCase()] = true;
        }
      }
    );

    while (seen[label.toLowerCase()]) {
      label = base + ' ' + suffix;
      suffix += 1;
    }

    content.focus.push({ label: label, items: [] });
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

    var existing = {};
    item.caseStudy.sections.forEach(function (section) {
      if (section && section.id) {
        existing[section.id] = true;
      }
    });

    var id = 'new-section';
    var suffix = 2;

    while (existing[id]) {
      id = 'new-section-' + suffix;
      suffix += 1;
    }

    item.caseStudy.sections.push({
      id: id,
      title: 'New section',
      paragraphs: [''],
      blocks: []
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

  /* ---------- modular sections / blocks / media ---------- */

  var refreshCustomSections = function (focusSelector) {
    if (!window.portfolio || !content) {
      return;
    }

    content.sectionOrder = getSectionOrder();
    window.portfolio.renderCustomSections(content);
    window.portfolio.applySectionOrder(
      content.sectionOrder,
      content.customSections
    );
    window.portfolio.applySectionVisibility(content);
    renderDockGroups();
    decorateAll();

    if (focusSelector) {
      focusEnd(focusSelector);
    }
  };

  var addCustomSection = function () {
    if (!Array.isArray(content.customSections)) {
      content.customSections = [];
    }

    var id = uniqueCustomId('section');

    content.customSections.push({
      id: id,
      type: 'content',
      title: 'New section',
      lede: '',
      blocks: [{ type: 'paragraph', text: '' }]
    });
    content.sectionOrder = getSectionOrder();
    refreshCustomSections(
      '[data-custom-section="' + id + '"] h2'
    );
    markDirty();
  };

  var removeCustomSection = function (id) {
    var index = customSectionIndex(id);

    if (index < 0) {
      return;
    }

    if (!window.confirm('Remove this section and its blocks?')) {
      return;
    }

    content.customSections.splice(index, 1);
    content.sectionOrder = getSectionOrder();
    content.hiddenSections = (
      Array.isArray(content.hiddenSections)
        ? content.hiddenSections
        : []
    ).filter(function (key) {
      return key !== id;
    });
    refreshCustomSections();
    markDirty();
  };

  var toggleSectionHidden = function (id) {
    if (!Array.isArray(content.hiddenSections)) {
      content.hiddenSections = [];
    }

    var index = content.hiddenSections.indexOf(id);

    if (index >= 0) {
      content.hiddenSections.splice(index, 1);
    } else {
      content.hiddenSections.push(id);
    }

    window.portfolio.applySectionVisibility(content);
    renderDockGroups();
    markDirty();
  };

  var refreshBlockOwner = function (owner, focusSelector) {
    if (!window.portfolio || !content || !owner) {
      return;
    }

    if (owner.kind === 'custom') {
      content.sectionOrder = getSectionOrder();
      window.portfolio.renderCustomSections(content);
      window.portfolio.applySectionOrder(
        content.sectionOrder,
        content.customSections
      );
      window.portfolio.applySectionVisibility(content);
      renderDockGroups();
    } else if (owner.kind === 'caseStudy') {
      window.portfolio.applyCaseStudy(content);
    }

    decorateAll();

    if (focusSelector) {
      focusEnd(focusSelector);
    }
  };

  var blockContainer = function (owner) {
    var path = blockPathFor(owner);

    return document.querySelector(
      '.content-blocks[data-block-path="' + path + '"]'
    );
  };

  var focusLastBlock = function (owner) {
    var container = blockContainer(owner);

    if (!container) {
      return;
    }

    var blocks = $$('[data-content-block]', container);

    if (!blocks.length) {
      return;
    }

    var target = blocks[blocks.length - 1].querySelector(
      '[data-edit]'
    );

    if (target) {
      target.focus();

      var range = document.createRange();
      range.selectNodeContents(target);
      var selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
    }
  };

  var defaultBlock = function (type) {
    if (type === 'heading') {
      return { type: 'heading', text: 'New heading' };
    }

    if (type === 'image') {
      return { type: 'image', src: '', alt: '', caption: '' };
    }

    if (type === 'video') {
      return {
        type: 'video',
        url: '',
        title: '',
        thumbnail: '',
        caption: ''
      };
    }

    if (type === 'audio') {
      return {
        type: 'audio',
        url: '',
        title: '',
        artist: '',
        caption: ''
      };
    }

    if (type === 'link') {
      return {
        type: 'link',
        url: '',
        title: '',
        description: '',
        thumbnail: ''
      };
    }

    if (type === 'quote') {
      return { type: 'quote', text: '', cite: '' };
    }

    if (type === 'callout') {
      return { type: 'callout', text: '' };
    }

    if (type === 'divider') {
      return { type: 'divider' };
    }

    return { type: 'paragraph', text: '' };
  };

  var addTextBlock = function (owner, type) {
    var blocks = blocksFor(owner);
    blocks.push(defaultBlock(type));
    refreshBlockOwner(owner);
    markDirty();

    if (type !== 'divider') {
      focusLastBlock(owner);
    }
  };

  var closeBlockMenu = function () {
    if (!blockMenu) {
      return;
    }

    blockMenu.remove();
    blockMenu = null;
  };

  var mediaKindLabel = function (kind) {
    if (kind === 'image') {
      return 'image';
    }

    if (kind === 'video') {
      return 'video';
    }

    if (kind === 'audio') {
      return 'audio';
    }

    return 'link';
  };

  var openMediaEditor = function (state) {
    var kind = state.kind;
    var value = state.value || {};
    var fields = [];
    var actions = [];

    if (kind === 'image') {
      fields = [
        {
          name: 'src',
          label: 'image URL',
          type: 'text',
          inputMode: 'url',
          value: value.src || '',
          placeholder: 'https://... or assets/media/...'
        },
        {
          name: 'file',
          label: 'or upload an image',
          type: 'file',
          accept: 'image/*',
          hint: 'Uploads to assets/media via GitHub. The file wins over the URL.'
        },
        {
          name: 'alt',
          label: 'alt text',
          value: value.alt || '',
          placeholder: 'describe the image'
        },
        {
          name: 'caption',
          label: 'caption',
          value: value.caption || '',
          placeholder: 'optional caption'
        }
      ];
    } else if (kind === 'video') {
      fields = [
        {
          name: 'url',
          label: 'video URL',
          type: 'url',
          value: value.url || '',
          placeholder: 'YouTube, Instagram, TikTok, Vimeo, or MP4'
        },
        {
          name: 'title',
          label: 'title',
          value: value.title || '',
          placeholder: 'optional title'
        },
        {
          name: 'thumbnail',
          label: 'thumbnail URL',
          type: 'url',
          value: value.thumbnail || '',
          placeholder: 'auto-filled when possible'
        },
        {
          name: 'caption',
          label: 'caption',
          value: value.caption || '',
          placeholder: 'optional caption'
        }
      ];
      actions.push({
        label: 'fetch thumbnail',
        action: function () {
          return fetchThumbnailFields();
        }
      });
    } else if (kind === 'audio') {
      fields = [
        {
          name: 'url',
          label: 'audio URL',
          type: 'url',
          value: value.url || '',
          placeholder: 'MP3, WAV, OGG, M4A, or Spotify'
        },
        {
          name: 'title',
          label: 'title',
          value: value.title || '',
          placeholder: 'optional title'
        },
        {
          name: 'artist',
          label: 'artist',
          value: value.artist || '',
          placeholder: 'optional artist'
        },
        {
          name: 'caption',
          label: 'caption',
          value: value.caption || '',
          placeholder: 'optional caption'
        }
      ];
    } else {
      fields = [
        {
          name: 'url',
          label: 'link URL',
          type: 'url',
          value: value.url || '',
          placeholder: 'https://...'
        },
        {
          name: 'title',
          label: 'title',
          value: value.title || '',
          placeholder: 'optional title'
        },
        {
          name: 'description',
          label: 'description',
          type: 'textarea',
          value: value.description || '',
          placeholder: 'optional description'
        },
        {
          name: 'thumbnail',
          label: 'thumbnail URL',
          type: 'url',
          value: value.thumbnail || '',
          placeholder: 'optional image'
        },
        {
          name: 'caption',
          label: 'caption',
          value: value.caption || '',
          placeholder: 'optional caption'
        }
      ];
      actions.push({
        label: 'fetch thumbnail',
        action: function () {
          return fetchThumbnailFields();
        }
      });
    }

    if (state.onRemove) {
      actions.push({
        label: 'remove',
        action: function () {
          if (window.confirm('Remove this media?')) {
            state.onRemove();
            closePopover();
          }
        }
      });
    }

    openPopover({
      title: state.title || 'Insert ' + mediaKindLabel(kind),
      fields: fields,
      actions: actions,
      submit: async function (values) {
        if (kind === 'image') {
          var src = String(values.src || '').trim();
          var file = values.file instanceof File ? values.file : null;

          if (file) {
            src = await uploadImage(file);
          }

          if (!src) {
            throw new Error('Add an image URL or choose a file.');
          }

          if (!window.portfolio.safeMediaUrl(src)) {
            throw new Error('Use a valid image URL or upload a file.');
          }

          var image = {
            type: 'image',
            src: src,
            alt: String(values.alt || '').trim(),
            caption: String(values.caption || '').trim()
          };
          state.onSave(image);
          return;
        }

        var url = String(values.url || '').trim();
        var parsed = window.portfolio.parseVideo(url);

        if ((kind === 'video' || kind === 'link') && !url) {
          throw new Error('Add a URL first.');
        }

        if (kind === 'video') {
          if (!parsed || parsed.provider === 'link') {
            throw new Error(
              'Use a YouTube, Instagram, TikTok, Vimeo, or direct video URL.'
            );
          }

          var title = String(values.title || '').trim();
          var thumbnail = String(values.thumbnail || '').trim();

          if (parsed.provider === 'instagram') {
            thumbnail = thumbnail || parsed.thumbnail || '';
            title = title || parsed.label || 'Instagram';
          }

          if (!thumbnail || !title) {
            try {
              var meta = await fetchOembed(url);
              thumbnail =
                thumbnail || meta.thumbnail || parsed.thumbnail || '';
              title = title || meta.title || parsed.label || 'Video';
            } catch (error) {
              thumbnail = thumbnail || parsed.thumbnail || '';
              title = title || parsed.label || 'Video';
            }
          }

          state.onSave({
            type: 'video',
            url: url,
            title: title,
            thumbnail: thumbnail,
            caption: String(values.caption || '').trim(),
            provider: parsed.provider
          });
          return;
        }

        if (kind === 'audio') {
          var audioUrl = String(values.url || '').trim();

          if (!audioUrl) {
            throw new Error('Add an audio URL first.');
          }

          state.onSave({
            type: 'audio',
            url: audioUrl,
            title: String(values.title || '').trim(),
            artist: String(values.artist || '').trim(),
            caption: String(values.caption || '').trim()
          });
          return;
        }

        var linkTitle = String(values.title || '').trim();
        var linkThumb = String(values.thumbnail || '').trim();

        if (!linkTitle || !linkThumb) {
          try {
            var linkMeta = await fetchOembed(url);
            linkTitle = linkTitle || linkMeta.title;
            linkThumb = linkThumb || linkMeta.thumbnail;
          } catch (error) {
            // A link card still works without a thumbnail.
          }
        }

        state.onSave({
          type: 'link',
          url: url,
          title: linkTitle || url,
          description: String(values.description || '').trim(),
          thumbnail: linkThumb,
          caption: String(values.caption || '').trim()
        });
      }
    });
  };

  var fetchOembed = async function (url) {
    var parsed = window.portfolio.parseVideo(url);
    var endpoint =
      'https://noembed.com/embed?url=' + encodeURIComponent(url);

    if (parsed && parsed.provider === 'tiktok') {
      endpoint =
        'https://www.tiktok.com/oembed?url=' +
        encodeURIComponent(url);
    }

    var controller = new AbortController();
    var timer = window.setTimeout(function () {
      controller.abort();
    }, 6000);

    try {
      var response = await fetch(endpoint, {
        signal: controller.signal
      });

      if (!response.ok) {
        throw new Error('Thumbnail lookup failed.');
      }

      var data = await response.json();

      if (!data || data.error) {
        throw new Error('No preview metadata found.');
      }

      return {
        title: data.title || '',
        thumbnail: data.thumbnail_url || ''
      };
    } finally {
      window.clearTimeout(timer);
    }
  };

  var fetchThumbnailFields = async function () {
    var urlInput = popFields.querySelector('[name="url"]');
    var url = urlInput ? urlInput.value.trim() : '';

    if (!url) {
      throw new Error('Paste a video URL first.');
    }

    var parsed = window.portfolio.parseVideo(url);
    var meta = {};

    if (parsed && parsed.provider === 'instagram' && parsed.thumbnail) {
      meta.thumbnail = parsed.thumbnail;
      meta.title = parsed.label || 'Instagram';
    } else {
      try {
        meta = await fetchOembed(url);
      } catch (error) {
        if (!parsed || !parsed.thumbnail) {
          throw error;
        }
      }
    }

    var thumbnail = meta.thumbnail || (parsed && parsed.thumbnail) || '';
    var title = meta.title || '';

    if (thumbnail) {
      var thumbInput = popFields.querySelector('[name="thumbnail"]');

      if (thumbInput) {
        thumbInput.value = thumbnail;
      }
    }

    if (title) {
      var titleInput = popFields.querySelector('[name="title"]');

      if (titleInput && !titleInput.value) {
        titleInput.value = title;
      }
    }

    if (!thumbnail) {
      throw new Error('No thumbnail found. Paste one manually.');
    }
  };

  var openBlockMenu = function (anchor, owner) {
    closeBlockMenu();

    var menu = makeEl('div', 'edit-block-menu');
    menu.setAttribute('role', 'menu');
    menu.setAttribute('aria-label', 'Add a block');
    var items = [
      ['paragraph', '¶', 'text'],
      ['heading', 'H', 'heading'],
      ['image', '▣', 'image'],
      ['video', '▶', 'video'],
      ['audio', '♪', 'audio'],
      ['link', '↗', 'link'],
      ['quote', '“', 'quote'],
      ['callout', '!', 'callout'],
      ['divider', '—', 'divider']
    ];

    items.forEach(function (item) {
      var type = item[0];
      var button = makeEl(
        'button',
        'edit-block-option',
        item[1] + '  ' + item[2]
      );
      button.type = 'button';
      button.setAttribute('role', 'menuitem');
      button.addEventListener('click', function () {
        closeBlockMenu();

        if (
          type === 'image' ||
          type === 'video' ||
          type === 'audio' ||
          type === 'link'
        ) {
          openMediaEditor({
            kind: type,
            title: 'Insert ' + type,
            onSave: function (block) {
              var blocks = blocksFor(owner);
              blocks.push(block);
              refreshBlockOwner(owner);
              markDirty();
              focusLastBlock(owner);
            }
          });
          return;
        }

        addTextBlock(owner, type);
      });
      menu.appendChild(button);
    });

    document.body.appendChild(menu);

    var rect = anchor.getBoundingClientRect();
    var width = Math.max(190, menu.offsetWidth);
    var left = Math.min(rect.left, window.innerWidth - width - 8);
    var top = rect.bottom + 6;

    if (top + menu.offsetHeight > window.innerHeight - 8) {
      top = Math.max(8, rect.top - menu.offsetHeight - 6);
    }

    menu.style.left = Math.max(8, left) + 'px';
    menu.style.top = Math.max(8, top) + 'px';
    blockMenu = menu;

    var first = menu.querySelector('button');

    if (first) {
      first.focus();
    }
  };

  var openWorkCover = function (index) {
    var item = content.work[index];

    if (!item) {
      return;
    }

    openMediaEditor({
      kind: 'image',
      title: 'Project cover',
      value: item.cover || {},
      onRemove: item.cover
        ? function () {
            delete item.cover;
            refreshWork();
            markDirty();
          }
        : null,
      onSave: function (block) {
        item.cover = {
          src: block.src,
          alt: block.alt,
          caption: block.caption
        };
        refreshWork();
        markDirty();
      }
    });
  };

  var openCaseStudyCover = function (workIndex) {
    var item = content.work[workIndex];

    if (!item) {
      return;
    }

    openMediaEditor({
      kind: 'image',
      title: 'Case-study cover',
      value: item.cover || {},
      onRemove: item.cover
        ? function () {
            delete item.cover;
            refreshCaseStudy();
            markDirty();
          }
        : null,
      onSave: function (block) {
        item.cover = {
          src: block.src,
          alt: block.alt,
          caption: block.caption
        };
        refreshCaseStudy();
        markDirty();
      }
    });
  };

  var openBlockMedia = function (path) {
    var block = getPath(content, path);
    var owner = ownerFromPath(path);

    if (!block || !owner) {
      return;
    }

    if (
      block.type !== 'image' &&
      block.type !== 'video' &&
      block.type !== 'audio' &&
      block.type !== 'link'
    ) {
      return;
    }

    openMediaEditor({
      kind: block.type,
      title: 'Edit ' + block.type,
      value: block,
      onSave: function (next) {
        Object.keys(block).forEach(function (key) {
          delete block[key];
        });
        Object.keys(next).forEach(function (key) {
          block[key] = next[key];
        });
        refreshBlockOwner(owner);
        markDirty();
      }
    });
  };

  var removeBlock = function (path) {
    var owner = ownerFromPath(path);
    var block = getPath(content, path);

    if (!owner || !block || !window.confirm('Remove this block?')) {
      return;
    }

    var blocks = blocksFor(owner);
    var index = Number(path.split('.').pop());

    if (Number.isInteger(index)) {
      blocks.splice(index, 1);
    }

    refreshBlockOwner(owner);
    markDirty();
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
    var row = content.focus[index];

    if (!row) {
      return;
    }

    var usedBy = (Array.isArray(content.work) ? content.work : []).filter(
      function (item) {
        return item && item.category === row.label;
      }
    );

    if (usedBy.length) {
      updateUi();
      setEditState(
        'Category "' +
          row.label +
          '" is used by ' +
          usedBy.length +
          ' project(s); reassign first',
        'dirty'
      );
      return;
    }

    if (!window.confirm('Remove this focus row?')) {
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
    if (kind === 'pageSection') {
      var sectionIds = $$(
        '[data-edit-row="pageSection"]',
        container
      ).map(function (row) {
        return row.id;
      });

      if (sectionIds.length < 2) {
        return;
      }

      content.sectionOrder = sectionIds;
      window.portfolio.applySectionOrder(
        sectionIds,
        content.customSections
      );
      renderDockGroups();
      markDirty();
      return;
    }

    if (kind === 'contentBlock') {
      var blockPath = container.getAttribute('data-block-path');
      var original = getPath(content, blockPath);

      if (!Array.isArray(original)) {
        return;
      }

      var blockRows = $$(
        '[data-edit-row="contentBlock"]',
        container
      );
      var blockOrder = blockRows
        .map(function (row) {
          return Number(row.getAttribute('data-edit-index'));
        })
        .filter(function (index) {
          return Number.isInteger(index) && index >= 0;
        });

      if (blockOrder.length < 2) {
        return;
      }

      setPath(
        content,
        blockPath,
        blockOrder.map(function (index) {
          return original[index];
        })
      );

      var blockOwner = ownerFromPath(blockPath);

      if (blockOwner) {
        refreshBlockOwner(blockOwner);
      }

      markDirty();
      return;
    }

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

    var pane = document.querySelector('[data-pane]');

    if (pane) {
      if (event.clientY < 72) {
        pane.scrollTop -= 14;
      } else if (event.clientY > window.innerHeight - 72) {
        pane.scrollTop += 14;
      }
    }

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
        var fallback =
          dragState.container.querySelector('.doc-nav') ||
          dragState.container.querySelector('[data-end-note]');
        dragState.container.insertBefore(
          dragState.row,
          fallback || null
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

      if (
        window.portfolio &&
        typeof window.portfolio.normalizeSectionOrder === 'function'
      ) {
        content.sectionOrder =
          window.portfolio.normalizeSectionOrder(
            content.sectionOrder,
            content.customSections
          );
      } else {
        content.sectionOrder = defaultSectionOrder.slice();
      }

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
    renderDockGroups();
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

    var active = document.activeElement;

    if (
      active &&
      active.matches &&
      active.matches('[data-edit]') &&
      focusLabelIndex(active) >= 0
    ) {
      normalizeFocusLabel(active);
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

    if (Array.isArray(content.customSections)) {
      content.customSections.forEach(function (section) {
        if (!section || typeof section !== 'object') {
          return;
        }

        if (
          !section.title ||
          !String(section.title).trim()
        ) {
          section.title = 'Section';
        }

        if (!Array.isArray(section.blocks)) {
          section.blocks = [];
        }
      });
    }

    content.sectionOrder = getSectionOrder();

    if (Array.isArray(content.hiddenSections)) {
      content.hiddenSections = content.hiddenSections.filter(
        function (key, index, array) {
          return (
            content.sectionOrder.indexOf(key) !== -1 &&
            array.indexOf(key) === index
          );
        }
      );
    }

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

    document.addEventListener('focusin', function (event) {
      var target = event.target.closest
        ? event.target.closest('[data-edit]')
        : null;

      if (!connected || !target || focusLabelIndex(target) < 0) {
        return;
      }

      target.setAttribute('data-old-label', target.textContent.trim());
    });

    document.addEventListener('focusout', function (event) {
      var target = event.target;

      if (!connected || !target || !target.matches || !target.matches('[data-edit]')) {
        return;
      }

      if (normalizeFocusLabel(target)) {
        return;
      }

      normalizeEditable(target);

      if (
        /^customSections\.\d+\.(title|lede)$/.test(
          target.getAttribute('data-edit') || ''
        )
      ) {
        window.portfolio.applySectionVisibility(content);
      }
    });

    document.addEventListener('keydown', function (event) {
      var target = event.target;

      if (event.key === 'Escape') {
        if (blockMenu) {
          event.preventDefault();
          closeBlockMenu();
          return;
        }

        if (categoryMenu) {
          event.preventDefault();
          closeCategoryMenu();
          return;
        }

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
        target &&
        target.matches &&
        target.matches('[data-edit-category]') &&
        (event.key === 'Enter' || event.key === ' ')
      ) {
        event.preventDefault();
        closeCategoryMenu();
        openCategoryMenu(
          target,
          Number(target.getAttribute('data-edit-category'))
        );
        return;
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

      if (
        categoryMenu &&
        !event.target.closest('.edit-category-menu') &&
        !event.target.closest('[data-edit-category]')
      ) {
        closeCategoryMenu();
      }

      if (
        blockMenu &&
        !event.target.closest('.edit-block-menu') &&
        !event.target.closest('[data-edit-add="block"]')
      ) {
        closeBlockMenu();
      }

      var category = event.target.closest('[data-edit-category]');

      if (category) {
        event.preventDefault();
        openCategoryMenu(
          category,
          Number(category.getAttribute('data-edit-category'))
        );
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
        } else if (kind === 'block') {
          openBlockMedia(meta.getAttribute('data-block-path'));
        } else if (kind === 'workCover') {
          openWorkCover(metaIndex);
        } else if (kind === 'caseStudyCover') {
          openCaseStudyCover(
            Number(meta.getAttribute('data-work-index'))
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
        } else if (removeKind === 'contentBlock') {
          removeBlock(remove.getAttribute('data-block-path'));
        }

        return;
      }

      var sectionToggle = event.target.closest('[data-section-toggle]');

      if (sectionToggle) {
        event.preventDefault();
        toggleSectionHidden(sectionToggle.getAttribute('data-section-toggle'));
        return;
      }

      var sectionRemove = event.target.closest('[data-section-remove]');

      if (sectionRemove) {
        event.preventDefault();
        removeCustomSection(
          sectionRemove.getAttribute('data-section-remove')
        );
        return;
      }

      var move = event.target.closest('[data-dock-move]');

      if (move) {
        event.preventDefault();
        moveSection(
          move.getAttribute('data-dock-move'),
          Number(move.getAttribute('data-dock-direction'))
        );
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
        } else if (addKind === 'customSection') {
          addCustomSection();
        } else if (addKind === 'block') {
          openBlockMenu(
            add,
            ownerFromPath(add.getAttribute('data-block-path'))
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

        renderDockGroups();
        decorateAll();
      }
    });
  };

  /* ---------- boot ---------- */

  var boot = function () {
    buildGate();
    buildPopover();
    buildDock();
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
