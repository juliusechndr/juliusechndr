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
  var DRAFT_KEY = 'jcEditDraft';
  var API = 'https://api.github.com';
  var isCaseStudyPage = document.body.dataset.page === 'case-study';

  var token = '';
  var baseSha = '';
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

    if (!Array.isArray(candidate.modules)) {
      return 'content.json modules must be an array.';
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

  var readDraft = function () {
    try {
      var raw = window.localStorage.getItem(DRAFT_KEY);

      if (!raw) {
        return null;
      }

      var draft = JSON.parse(raw);

      if (
        draft &&
        typeof draft === 'object' &&
        draft.content &&
        typeof draft.content === 'object'
      ) {
        return draft;
      }
    } catch (error) {
      // Draft storage is optional.
    }

    return null;
  };

  var writeDraft = function () {
    if (!content) {
      return;
    }

    try {
      window.localStorage.setItem(
        DRAFT_KEY,
        JSON.stringify({
          baseSha: baseSha,
          content: content,
          savedAt: Date.now()
        })
      );
    } catch (error) {
      // Draft storage is optional.
    }
  };

  var clearDraft = function () {
    try {
      window.localStorage.removeItem(DRAFT_KEY);
    } catch (error) {
      // Ignore storage failures.
    }
  };

  var markDirty = function () {
    dirty = true;
    writeDraft();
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
      body: request.body,
      cache: 'no-store'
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
      },
      cache: 'no-store'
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
        BRANCH +
        '&_=' +
        Date.now()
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
  var model = window.portfolioModel;

  var modules = function () {
    return content && Array.isArray(content.modules)
      ? content.modules
      : [];
  };

  var moduleAt = function (index) {
    return modules()[index];
  };

  var moduleIndexById = function (id) {
    return modules().findIndex(function (module) {
      return module && module.id === id;
    });
  };

  var modulePath = function (index) {
    return 'modules.' + index;
  };

  var blockPathFor = function (path) {
    return path || '';
  };

  var ownerFromPath = function (path) {
    return path ? { path: path } : null;
  };

  var blocksFor = function (owner) {
    var path = blockPathFor(owner && owner.path);
    var blocks = getPath(content, path);

    if (!Array.isArray(blocks)) {
      blocks = [];
      setPath(content, path, blocks);
    }

    return blocks;
  };

  var uniqueModuleId = function (base) {
    var used = {};

    modules().forEach(function (module) {
      if (module && module.id) {
        used[module.id] = true;
      }
    });

    var id = model.slugify(base || 'section', 'section');
    var suffix = 2;

    while (used[id]) {
      id = model.slugify(base || 'section', 'section') + '-' + suffix;
      suffix += 1;
    }

    return id;
  };

  var refreshHome = function (focusSelector) {
    if (!window.portfolio || !content) {
      return;
    }

    window.portfolio.applySiteContent(content);
    decorateAll();
    renderDockGroups();

    if (focusSelector) {
      focusEnd(focusSelector);
    }
  };

  var refreshPathOwner = function (path, focusSelector) {
    if (!path) {
      return;
    }

    if (/\.caseStudy\.sections\./.test(path)) {
      refreshCaseStudy(focusSelector);
      return;
    }

    refreshHome(focusSelector);
  };

  var addModule = function () {
    var id = uniqueModuleId('section');
    modules().push({
      id: id,
      title: 'New section',
      lede: '',
      hidden: false,
      blocks: [{ type: 'paragraph', text: '' }]
    });
    refreshHome('[data-module="' + id + '"] h2');
    markDirty();
  };

  var duplicateModule = function (index) {
    var source = moduleAt(index);

    if (!source) {
      return;
    }

    var copy = JSON.parse(JSON.stringify(source));
    copy.id = uniqueModuleId(source.id + '-copy');
    copy.title = (source.title || 'Section') + ' copy';
    copy.hidden = false;
    modules().splice(index + 1, 0, copy);
    refreshHome();
    markDirty();
  };

  var removeModule = function (index) {
    var module = moduleAt(index);

    if (!module || !window.confirm('Remove this section and its blocks?')) {
      return;
    }

    modules().splice(index, 1);
    refreshHome();
    markDirty();
  };

  var toggleModuleHidden = function (index) {
    var module = moduleAt(index);

    if (!module) {
      return;
    }

    module.hidden = !module.hidden;
    refreshHome();
    markDirty();
  };

  var moveModule = function (id, direction) {
    var index = moduleIndexById(id);
    var list = modules();

    if (index < 0) {
      return;
    }

    var next = index + direction;

    if (next < 0 || next >= list.length) {
      return;
    }

    var module = list.splice(index, 1)[0];
    list.splice(next, 0, module);
    refreshHome();
    markDirty();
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

    if (!options.noMove && key !== 'profile' && key !== 'caseStudy') {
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

      addDockGroup(
        'resume',
        'Résumé',
        [
          {
            label: 'edit résumé',
            attributes: { 'data-edit-meta': 'resume' }
          }
        ],
        'Experience, education, certifications, and optional PDF link. Changes do not add sections to the homepage.',
        { noMove: true }
      );

      modules().forEach(function (module, index) {
        var actions = [];
        var note =
          'Use + block for text, media, or a portfolio component.';

        actions.push({
          label: '+ block',
          attributes: {
            'data-edit-add': 'block',
            'data-block-path': modulePath(index) + '.blocks'
          }
        });
        actions.push({
          label: module.hidden ? 'show' : 'hide',
          attributes: {
            'data-module-toggle': String(index)
          }
        });
        actions.push({
          label: 'copy',
          attributes: {
            'data-module-duplicate': String(index)
          }
        });
        actions.push({
          label: 'remove',
          className: 'edit-button--danger',
          attributes: {
            'data-module-remove': String(index)
          }
        });

        addDockGroup(
          module.id,
          module.title || 'Section',
          actions,
          note,
          {
            hidden: module.hidden
          }
        );
      });

      var newSection = makeEl('div', 'edit-dock__new-section');
      newSection.appendChild(
        dockButton('+ section', {
          'data-module-add': ''
        })
      );
      newSection.appendChild(
        makeEl(
          'p',
          'edit-dock__note',
          'Every section is a module. It can hold any block, including Work, Focus, Toolkit, Contact, and media.'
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
            'data-case-add': 'section',
            'data-work-path': caseStudy.path
          }
        });
        actions.push({
          label: '+ link',
          attributes: {
            'data-case-add': 'link',
            'data-work-path': caseStudy.path
          }
        });
        actions.push({
          label: 'cover',
          attributes: {
            'data-edit-meta': 'caseStudyCover',
            'data-work-path': caseStudy.path
          }
        });
      }

      addDockGroup(
        'caseStudy',
        'Case study',
        actions,
        'Use + block in a section for any text or media block.'
      );
    }

    dockGroups.scrollTop = scrollTop;
  };

  var moveSection = function (key, direction) {
    moveModule(key, direction);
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

      clearDraft();
      window.location.reload();
    });
    exitButton.addEventListener('click', function () {
      if (dirty && !window.confirm('Discard unsaved changes and exit edit mode?')) {
        return;
      }

      clearDraft();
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
      var listPath = element.getAttribute('data-work-list-path');
      var item =
        listPath &&
        getPath(content, listPath + '.items.' + index);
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

    var moduleTitle = /^modules\.(\d+)\.title$/.exec(path);

    if (moduleTitle && dockGroups) {
      var module = moduleAt(Number(moduleTitle[1]));
      var dockHeading =
        module &&
        dockGroups.querySelector(
          '[data-dock-group="' + module.id + '"] h3'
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

    model.focusRows(content).forEach(function (entry) {
      var row = entry.row;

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
    });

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

  var applyCategory = function (listPath, index, label) {
    var item = getPath(content, listPath + '.items.' + index);

    if (!item) {
      return;
    }

    item.category = label;

    var focusRow = model.focusRows(content).filter(function (entry) {
      return entry.row && entry.row.label === label;
    })[0];
    var secure =
      Boolean(focusRow && focusRow.row.secure) ||
      label.toLowerCase() === 'secure';

    $$(
      '[data-edit-category="' +
        index +
        '"][data-work-list-path="' +
        listPath +
        '"]'
    ).forEach(function (chip) {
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

  var openCategoryMenu = function (chip, listPath, index) {
    closeCategoryMenu();

    var item = getPath(content, listPath + '.items.' + index);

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
        applyCategory(listPath, index, option.label);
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

  var focusLabelPath = function (element) {
    var path = element.getAttribute('data-edit') || '';
    var match = /^(modules\.\d+\.blocks\.\d+\.rows\.\d+)\.label$/.exec(
      path
    );
    return match ? match[1] : '';
  };

  var normalizeFocusLabel = function (element) {
    var rowPath = focusLabelPath(element);

    if (!rowPath) {
      return false;
    }

    var row = getPath(content, rowPath);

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

    var duplicate = model.focusRows(content).some(function (entry) {
      return (
        entry.path !== rowPath &&
        entry.row &&
        String(entry.row.label || '').trim().toLowerCase() ===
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
      model.workItems(content).forEach(function (entry) {
        if (entry.item.category === oldLabel) {
          entry.item.category = label;
        }
      });
      refreshHome();
    }

    element.setAttribute('data-old-label', label);
    markDirty();
    return true;
  };

  /* ---------- row tools / drag ---------- */

  var addRowTools = function (row, kind, index, listPath, metaKind) {
    if (row.querySelector(':scope > .edit-row-tools')) {
      return;
    }

    var tools = makeEl('div', 'edit-row-tools');
    tools.appendChild(
      makeButton('::', 'edit-tool--grip', {
        'data-drag-handle': kind,
        'data-edit-index': String(index),
        'data-list-path': listPath,
        'aria-label': 'Drag to reorder'
      })
    );

    if (metaKind) {
      tools.appendChild(
        makeButton('⋯', '', {
          'data-edit-meta': metaKind,
          'data-edit-index': String(index),
          'data-list-path': listPath,
          'aria-label': 'Edit properties'
        })
      );
    }

    tools.appendChild(
      makeButton('×', 'edit-tool--danger', {
        'data-edit-remove': kind,
        'data-edit-index': String(index),
        'data-list-path': listPath,
        'aria-label': 'Remove'
      })
    );

    row.appendChild(tools);
  };

  var decorateWorkLists = function () {
    $$('[data-work-list]').forEach(function (list) {
      var listPath = list.getAttribute('data-block-path');

      if (!listPath) {
        return;
      }

      $$('.work-item[data-edit-row="work"]', list).forEach(function (
        card
      ) {
        var index = Number(card.getAttribute('data-edit-index'));
        addRowTools(card, 'work', index, listPath, 'work');
        var tools = card.querySelector(':scope > .edit-row-tools');

        if (
          tools &&
          !tools.querySelector('[data-edit-meta="workCover"]')
        ) {
          tools.insertBefore(
            makeButton('▣', '', {
              'data-edit-meta': 'workCover',
              'data-edit-index': String(index),
              'data-list-path': listPath,
              'aria-label': 'Edit project cover',
              title: 'Project cover'
            }),
            tools.children[1] || null
          );
        }

        var item = getPath(content, listPath + '.items.' + index);
        var metaRow = card.querySelector('.work-item__meta');

        if (
          item &&
          metaRow &&
          !metaRow.querySelector('[data-edit-case-study]')
        ) {
          metaRow.appendChild(
            makeButton(
              item.caseStudy ? 'edit case study' : 'write case study',
              'edit-case-action',
              {
                'data-edit-case-study': '',
                'data-edit-index': String(index),
                'data-list-path': listPath,
                'aria-label':
                  (item.caseStudy
                    ? 'Edit case study for '
                    : 'Write case study for ') + item.title
              }
            )
          );
        }
      });

      if (!list.querySelector(':scope > .edit-add')) {
        list.appendChild(
          makeButton('+ project', 'edit-add', {
            'data-work-add': listPath,
            'aria-label': 'Add project'
          })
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

  var decorateKvLists = function (kind) {
    $$('[data-' + kind + '-list]').forEach(function (list) {
      var container = prepareKvList(list);
      var listPath = container && container.getAttribute('data-block-path');

      if (!container || !listPath) {
        return;
      }

      $$('.kv-row[data-edit-row="' + kind + '"]', container).forEach(
        function (row) {
          addRowTools(
            row,
            kind,
            Number(row.getAttribute('data-edit-index')),
            listPath
          );
        }
      );

      if (!container.querySelector(':scope > .edit-add')) {
        var addAttributes = {
          'aria-label':
            kind === 'focus' ? 'Add focus row' : 'Add toolkit row'
        };
        addAttributes['data-add-' + kind] = listPath;
        container.appendChild(
          makeButton(
            '+ ' + (kind === 'focus' ? 'focus' : 'row'),
            'edit-add',
            addAttributes
          )
        );
      }
    });
  };

  var decorateContactCards = function () {
    $$('[data-contact-card]').forEach(function (card) {
      var listPath = card.getAttribute('data-block-path');

      $$('.contact-line[data-edit-row="contactLinks"]', card).forEach(
        function (row) {
          addRowTools(
            row,
            'contactLinks',
            Number(row.getAttribute('data-edit-index')),
            listPath,
            'contactLink'
          );
        }
      );

      var github = $('[data-contact-github-path]', card);

      if (
        github &&
        !github.parentNode.querySelector('[data-edit-meta="contactGithub"]')
      ) {
        var tools = makeEl('span', 'edit-inline-tools');
        tools.appendChild(
          makeButton('url', '', {
            'data-edit-meta': 'contactGithub',
            'data-contact-path': listPath,
            'aria-label': 'Edit GitHub URL'
          })
        );
        github.parentNode.insertBefore(tools, github.nextSibling);
      }

      if (!card.querySelector(':scope > .edit-add')) {
        card.appendChild(
          makeButton('+ link', 'edit-add', {
            'data-contact-add': listPath,
            'aria-label': 'Add contact link'
          })
        );
      }
    });
  };

  var decorateBulletLists = function () {
    $$('[data-bullet-list]').forEach(function (list) {
      var listPath = list.getAttribute('data-block-path');

      $$('li', list).forEach(function (row, index) {
        if (row.classList.contains('content-blocks__empty')) {
          return;
        }

        row.setAttribute('data-edit-row', 'bullet');
        row.setAttribute('data-edit-index', String(index));
        addRowTools(row, 'bullet', index, listPath);
      });

      if (!list.parentNode.querySelector('.edit-bullet-add')) {
        list.parentNode.insertBefore(
          makeButton('+ bullet', 'edit-add edit-bullet-add', {
            'data-bullet-add': listPath,
            'aria-label': 'Add bullet'
          }),
          list.nextSibling
        );
      }
    });
  };

  var decorateLinkLines = function () {
    $$('[data-link-line-path]').forEach(function (line) {
      var path = line.getAttribute('data-link-line-path');

      if (!path) {
        return;
      }

      var anchor = $('a[data-edit]', line);

      if (
        anchor &&
        (!anchor.nextElementSibling ||
          !anchor.nextElementSibling.classList.contains('edit-inline-tools'))
      ) {
        var tools = makeEl('span', 'edit-inline-tools');
        tools.appendChild(
          makeButton('url', '', {
            'data-edit-meta': 'linkLine',
            'data-link-line-path': path,
            'aria-label': 'Edit link URL'
          })
        );
        anchor.parentNode.insertBefore(tools, anchor.nextSibling);
      }
    });
  };

  var addCaseStudyLinkTools = function (line) {
    $$('a[data-edit]', line).forEach(function (anchor) {
      var path = anchor.getAttribute('data-edit') || '';
      var linkPath = path.replace(/\.label$/, '');
      var tools = makeEl('span', 'edit-inline-tools');

      tools.appendChild(
        makeButton('url', '', {
          'data-edit-meta': 'caseStudyLink',
          'data-link-path': linkPath,
          'aria-label': 'Edit link URL'
        })
      );
      tools.appendChild(
        makeButton('×', 'edit-tool--danger', {
          'data-edit-remove': 'caseStudyLink',
          'data-link-path': linkPath,
          'aria-label': 'Remove link'
        })
      );
      anchor.parentNode.insertBefore(tools, anchor.nextSibling);
    });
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

    $$('.chapter[data-edit-row="caseStudySections"]', container).forEach(
      function (section) {
        if (section.querySelector(':scope > .edit-section-tools')) {
          return;
        }

        var workPath = section.getAttribute('data-work-path');
        var sectionIndex = section.getAttribute('data-edit-index');
        var tools = makeEl('div', 'edit-section-tools');

        tools.appendChild(
          makeButton('::', 'edit-tool--grip', {
            'data-drag-handle': 'caseStudySections',
            'data-edit-index': sectionIndex,
            'data-work-path': workPath,
            'aria-label': 'Drag section'
          })
        );
        tools.appendChild(
          makeButton('×', 'edit-tool--danger', {
            'data-edit-remove': 'caseStudySection',
            'data-edit-index': sectionIndex,
            'data-work-path': workPath,
            'aria-label': 'Remove section'
          })
        );
        section.appendChild(tools);
      }
    );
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

  var decorateModuleSections = function () {
    if (isCaseStudyPage) {
      return;
    }

    $$('[data-modules] > section.chapter[data-module]').forEach(
      function (section, index) {
        section.setAttribute('data-edit-row', 'module');
        section.setAttribute('data-edit-index', String(index));
        section.classList.add('edit-page-section');

        if (section.querySelector(':scope > .edit-section-grip')) {
          return;
        }

        var heading = section.querySelector('h2');
        var label =
          (heading && heading.textContent.trim()) ||
          section.id;
        var grip = makeButton('::', 'edit-tool--grip edit-section-grip', {
          'data-drag-handle': 'module',
          'data-module-id': section.getAttribute('data-module-id'),
          'data-edit-index': String(index),
          'aria-label': 'Drag ' + label + ' section'
        });
        section.appendChild(grip);
      }
    );
  };

  var decorateAll = function () {
    decorateModuleSections();
    decorateWorkLists();
    decorateKvLists('focus');
    decorateKvLists('toolkit');
    decorateContactCards();
    decorateBulletLists();
    decorateLinkLines();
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

  var refreshCaseStudy = function (focusSelector) {
    if (!window.portfolio || !content) {
      return;
    }

    window.portfolio.applyCaseStudy(content);
    decorateAll();
    renderDockGroups();

    if (focusSelector) {
      focusEnd(focusSelector);
    }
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

  var currentCaseStudy = function () {
    if (!content) {
      return null;
    }

    var entry = model.findWorkItem(
      content,
      params.get('slug') || ''
    );

    if (!entry) {
      return null;
    }

    return {
      item: entry.item,
      path: entry.path,
      list: entry.list,
      index: entry.index
    };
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
          blocks: [{ type: 'paragraph', text: '' }]
        },
        {
          id: 'approach',
          title: 'Approach',
          blocks: [{ type: 'paragraph', text: '' }]
        },
        {
          id: 'results',
          title: 'Results',
          blocks: [{ type: 'paragraph', text: '' }]
        }
      ],
      links: []
    };
  };

  var openCaseStudyEditor = async function (listPath, index) {
    var item = getPath(content, listPath + '.items.' + index);

    if (!item) {
      return;
    }

    if (!item.slug) {
      item.slug = window.portfolio.slugify(
        item.title,
        'case-study'
      );
    }

    if (!item.caseStudy) {
      item.caseStudy = caseStudyTemplate(item);
      refreshPathOwner(listPath);
      markDirty();

      if (!(await save())) {
        return;
      }
    }

    window.location.href =
      'work/case-study.html?slug=' +
      encodeURIComponent(item.slug) +
      '&edit=1';
  };

  var openWorkMeta = function (listPath, index) {
    var item = getPath(content, listPath + '.items.' + index);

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
          refreshPathOwner(listPath);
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
          refreshPathOwner(listPath);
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
        refreshPathOwner(listPath);
        markDirty();
      }
    });
  };

  var parseResumeEntries = function (text, kind) {
    var entries = [];
    var blocks = String(text || '')
      .replace(/\r/g, '')
      .split(/\n\s*\n/);

    blocks.forEach(function (block) {
      var lines = block
        .split('\n')
        .map(function (line) {
          return line.trim();
        })
        .filter(Boolean);

      if (!lines.length) {
        return;
      }

      var head = lines
        .shift()
        .split('|')
        .map(function (part) {
          return part.trim();
        });
      var details = lines.join('\n').trim();
      var entry;

      if (kind === 'experience') {
        entry = {
          title: head[0] || '',
          organization: head[1] || '',
          dates: head[2] || '',
          details: details
        };
      } else if (kind === 'education') {
        entry = {
          degree: head[0] || '',
          institution: head[1] || '',
          dates: head[2] || '',
          details: details
        };
      } else {
        entry = {
          name: head[0] || '',
          issuer: head[1] || '',
          date: head[2] || '',
          details: details
        };
      }

      if (
        entry.title ||
        entry.degree ||
        entry.name ||
        entry.organization ||
        entry.institution ||
        entry.issuer ||
        entry.dates ||
        entry.date ||
        entry.details
      ) {
        entries.push(entry);
      }
    });

    return entries;
  };

  var formatResumeEntries = function (entries, kind) {
    return (Array.isArray(entries) ? entries : [])
      .map(function (raw) {
        var entry = raw && typeof raw === 'object' ? raw : {};
        var head;

        if (kind === 'experience') {
          head = [
            entry.title || entry.role || '',
            entry.organization || entry.company || '',
            entry.dates || entry.date || ''
          ];
        } else if (kind === 'education') {
          head = [
            entry.degree || entry.title || '',
            entry.institution || entry.school || '',
            entry.dates || entry.date || ''
          ];
        } else {
          head = [
            entry.name || entry.title || '',
            entry.issuer || entry.organization || '',
            entry.date || entry.dates || ''
          ];
        }

        head = head.map(function (part) {
          return String(part || '').trim();
        });

        while (head.length && !head[head.length - 1]) {
          head.pop();
        }

        var line = head.join(' | ');
        var details = String(entry.details || entry.summary || '').trim();

        return line + (details ? '\n' + details : '');
      })
      .filter(function (block) {
        return block.replace(/\|/g, '').trim();
      })
      .join('\n\n');
  };

  var openResumeMeta = function () {
    var resume =
      content.resume && typeof content.resume === 'object'
        ? content.resume
        : {};

    openPopover({
      title: 'Résumé details',
      fields: [
        {
          name: 'resumeUrl',
          label: 'PDF URL (optional)',
          type: 'text',
          inputMode: 'url',
          value: (content.profile && content.profile.resumeUrl) || '',
          placeholder: 'assets/resume.pdf or https://...',
          hint: 'Shown as Download PDF on the résumé page. Leave empty to use the print-ready view.'
        },
        {
          name: 'experience',
          label: 'Experience',
          type: 'textarea',
          rows: 7,
          value: formatResumeEntries(resume.experience, 'experience'),
          placeholder:
            'Security Analyst | Company | Jan 2025 - Present\nDescribe the role and outcomes.\n\nSecond role | Organization | Dates\nDetails.',
          hint: 'One role per block. First line: Role | Organization | Dates. Following lines: details. Separate roles with a blank line.'
        },
        {
          name: 'education',
          label: 'Education',
          type: 'textarea',
          rows: 4,
          value: formatResumeEntries(resume.education, 'education'),
          placeholder:
            'Degree | Institution | Dates\nAdditional details.',
          hint: 'One entry per block. First line: Degree | Institution | Dates.'
        },
        {
          name: 'certifications',
          label: 'Certifications',
          type: 'textarea',
          rows: 4,
          value: formatResumeEntries(
            resume.certifications,
            'certifications'
          ),
          placeholder: 'Certification name | Issuer | Date',
          hint: 'One certification per block. First line: Name | Issuer | Date.'
        }
      ],
      submit: function (values) {
        content.resume = {
          experience: parseResumeEntries(
            values.experience,
            'experience'
          ),
          education: parseResumeEntries(values.education, 'education'),
          certifications: parseResumeEntries(
            values.certifications,
            'certifications'
          )
        };
        content.profile = content.profile || {};
        content.profile.resumeUrl = values.resumeUrl.trim();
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

  var openContactGithub = function (path) {
    var card = getPath(content, path);

    if (!card) {
      return;
    }

    openPopover({
      title: 'GitHub contact',
      fields: [
        {
          name: 'github',
          label: 'GitHub URL',
          type: 'url',
          value: card.github || '',
          placeholder: 'https://github.com/juliusechndr'
        }
      ],
      submit: function (values) {
        card.github = values.github.trim();
        refreshPathOwner(path);
        markDirty();
      }
    });
  };

  var openContactLink = function (path, index) {
    var block = getPath(content, path);
    var link = block && block.links && block.links[index];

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
        refreshPathOwner(path);
        markDirty();
      }
    });
  };

  var openNewContactLink = function (path) {
    var block = getPath(content, path);

    if (!block) {
      return;
    }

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
        block.links = Array.isArray(block.links) ? block.links : [];
        block.links.push({
          label: values.label.trim() || 'link',
          value: values.value.trim() || values.url.trim(),
          url: values.url.trim()
        });
        refreshPathOwner(path);
        markDirty();
      }
    });
  };

  var openCaseStudyLink = function (linkPath) {
    var link = getPath(content, linkPath);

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

  var openLinkLine = function (path) {
    var block = getPath(content, path);

    if (!block) {
      return;
    }

    openPopover({
      title: 'Link line',
      fields: [
        {
          name: 'url',
          label: 'URL',
          type: 'url',
          value: block.url || '',
          placeholder: 'https://...'
        }
      ],
      submit: function (values) {
        block.url = values.url.trim();
        refreshPathOwner(path);
        markDirty();
      }
    });
  };

  var openNewCaseStudyLink = function (workPath) {
    var study = getPath(content, workPath + '.caseStudy');

    if (!study) {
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
        study.links = Array.isArray(study.links) ? study.links : [];
        study.links.push({
          label: values.label.trim() || 'link',
          url: values.url.trim()
        });
        refreshCaseStudy();
        markDirty();
      }
    });
  };

  /* ---------- actions ---------- */

  var addProject = function (listPath) {
    var items = getPath(content, listPath + '.items');

    if (!Array.isArray(items)) {
      items = [];
      setPath(content, listPath + '.items', items);
    }

    var firstFocus = model.focusRows(content).filter(function (entry) {
      return entry.row && entry.row.label;
    })[0];
    var defaultCategory = firstFocus
      ? firstFocus.row.label
      : 'build';

    items.push({
      slug: '',
      title: 'Untitled project',
      category: defaultCategory,
      summary: '',
      tags: [],
      status: '',
      repoUrl: ''
    });
    refreshPathOwner(listPath);
    markDirty();
    focusEnd(
      '[data-work-list][data-block-path="' +
        listPath +
        '"] .work-item h3'
    );
  };

  var addFocus = function (listPath) {
    var rows = getPath(content, listPath + '.rows');

    if (!Array.isArray(rows)) {
      rows = [];
      setPath(content, listPath + '.rows', rows);
    }

    var seen = {};
    var base = 'new focus';
    var label = base;
    var suffix = 2;

    model.focusRows(content).forEach(function (entry) {
      if (entry.row && entry.row.label) {
        seen[String(entry.row.label).trim().toLowerCase()] = true;
      }
    });

    while (seen[label.toLowerCase()]) {
      label = base + ' ' + suffix;
      suffix += 1;
    }

    rows.push({ label: label, items: [] });
    refreshPathOwner(listPath);
    markDirty();
    focusEnd(
      '[data-focus-list][data-block-path="' +
        listPath +
        '"] .edit-kv-key'
    );
  };

  var addToolkit = function (listPath) {
    var rows = getPath(content, listPath + '.rows');

    if (!Array.isArray(rows)) {
      rows = [];
      setPath(content, listPath + '.rows', rows);
    }

    rows.push({ label: 'new row', values: [] });
    refreshPathOwner(listPath);
    markDirty();
    focusEnd(
      '[data-toolkit-list][data-block-path="' +
        listPath +
        '"] .edit-kv-key'
    );
  };

  var addCaseStudySection = function (workPath) {
    var study = getPath(content, workPath + '.caseStudy');

    if (!study) {
      return;
    }

    study.sections = Array.isArray(study.sections)
      ? study.sections
      : [];

    var existing = {};
    study.sections.forEach(function (section) {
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

    study.sections.push({
      id: id,
      title: 'New section',
      blocks: [{ type: 'paragraph', text: '' }]
    });
    refreshCaseStudy();
    markDirty();
    focusEnd('[data-case-study] .chapter h2');
  };

  var addCaseStudyBullet = function () {};
  var addCaseStudyParagraph = function () {};
  var addCaseStudyCallout = function () {};

  /* ---------- blocks / media ---------- */

  var refreshBlockOwner = function (owner, focusSelector) {
    if (!owner || !owner.path) {
      return;
    }

    refreshPathOwner(owner.path, focusSelector);
  };

  var blockContainer = function (owner) {
    var path = owner && owner.path;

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
        thumbnail: '',
        caption: ''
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

    if (type === 'bullets') {
      return { type: 'bullets', items: [] };
    }

    if (type === 'workList') {
      return { type: 'workList', items: [] };
    }

    if (type === 'focusList') {
      return { type: 'focusList', rows: [] };
    }

    if (type === 'toolkitList') {
      return { type: 'toolkitList', rows: [] };
    }

    if (type === 'contactCard') {
      return {
        type: 'contactCard',
        email: '',
        github: '',
        githubLabel: '',
        status: '',
        links: []
      };
    }

    if (type === 'principles') {
      return { type: 'principles', items: [] };
    }

    if (type === 'note') {
      return { type: 'note', text: '' };
    }

    if (type === 'linkLine') {
      return { type: 'linkLine', label: 'link', url: '', note: '' };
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
      ['bullets', '•', 'bullets'],
      ['image', '▣', 'image'],
      ['video', '▶', 'video'],
      ['audio', '♪', 'audio'],
      ['link', '↗', 'link'],
      ['quote', '“', 'quote'],
      ['callout', '!', 'callout'],
      ['divider', '—', 'divider'],
      ['note', '~', 'note'],
      ['linkLine', '→', 'link line'],
      ['workList', '▦', 'work list'],
      ['focusList', '≡', 'focus list'],
      ['toolkitList', '⌘', 'toolkit list'],
      ['contactCard', '@', 'contact card'],
      ['principles', '>', 'principles']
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

  var openWorkCover = function (listPath, index) {
    var item = getPath(content, listPath + '.items.' + index);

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
            refreshPathOwner(listPath);
            markDirty();
          }
        : null,
      onSave: function (block) {
        item.cover = {
          src: block.src,
          alt: block.alt,
          caption: block.caption
        };
        refreshPathOwner(listPath);
        markDirty();
      }
    });
  };

  var openCaseStudyCover = function (workPath) {
    var item = getPath(content, workPath);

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

  var removeWork = function (listPath, index) {
    var item = getPath(content, listPath + '.items.' + index);

    if (!item || !window.confirm('Remove this project?')) {
      return;
    }

    var items = getPath(content, listPath + '.items');
    items.splice(index, 1);
    refreshPathOwner(listPath);
    markDirty();
  };

  var removeFocus = function (listPath, index) {
    var row = getPath(content, listPath + '.rows.' + index);

    if (!row) {
      return;
    }

    var usedBy = model.workItems(content).filter(function (entry) {
      return entry.item && entry.item.category === row.label;
    });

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

    var rows = getPath(content, listPath + '.rows');
    rows.splice(index, 1);
    refreshPathOwner(listPath);
    markDirty();
  };

  var removeToolkit = function (listPath, index) {
    var rows = getPath(content, listPath + '.rows');

    if (
      !rows ||
      !rows[index] ||
      !window.confirm('Remove this toolkit row?')
    ) {
      return;
    }

    rows.splice(index, 1);
    refreshPathOwner(listPath);
    markDirty();
  };

  var removeContactLink = function (path, index) {
    var block = getPath(content, path);

    if (
      !block ||
      !block.links ||
      !block.links[index] ||
      !window.confirm('Remove this contact link?')
    ) {
      return;
    }

    block.links.splice(index, 1);
    refreshPathOwner(path);
    markDirty();
  };

  var addBullet = function (listPath) {
    var items = getPath(content, listPath + '.items');

    if (!Array.isArray(items)) {
      items = [];
      setPath(content, listPath + '.items', items);
    }

    items.push('');
    refreshPathOwner(listPath);
    markDirty();
    focusEnd(
      '[data-bullet-list][data-block-path="' +
        listPath +
        '"] li:last-child span[data-edit]'
    );
  };

  var removeBullet = function (listPath, index) {
    var items = getPath(content, listPath + '.items');

    if (
      !Array.isArray(items) ||
      !window.confirm('Remove this bullet?')
    ) {
      return;
    }

    items.splice(index, 1);
    refreshPathOwner(listPath);
    markDirty();
  };

  var removeCaseStudySection = function (workPath, sectionIndex) {
    var study = getPath(content, workPath + '.caseStudy');

    if (
      !study ||
      !study.sections ||
      !study.sections[sectionIndex] ||
      !window.confirm('Remove this section?')
    ) {
      return;
    }

    study.sections.splice(sectionIndex, 1);
    refreshCaseStudy();
    markDirty();
  };

  var removeCaseStudyLink = function (linkPath) {
    var link = getPath(content, linkPath);
    var parentPath = linkPath.replace(/\.\d+$/, '');
    var index = Number(linkPath.split('.').pop());

    if (!link || !window.confirm('Remove this case-study link?')) {
      return;
    }

    var links = getPath(content, parentPath);

    if (Array.isArray(links)) {
      links.splice(index, 1);
    }

    refreshCaseStudy();
    markDirty();
  };

  var addCaseStudyParagraph = function () {};
  var addCaseStudyBullet = function () {};
  var addCaseStudyCallout = function () {};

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

    if (kind === 'module') {
      content.modules = order.map(function (index) {
        return modules()[index];
      });
      refreshHome();
      markDirty();
      return;
    }

    if (kind === 'contentBlock') {
      var blockPath = container.getAttribute('data-block-path');
      var original = getPath(content, blockPath);

      if (!Array.isArray(original)) {
        return;
      }

      setPath(
        content,
        blockPath,
        order.map(function (index) {
          return original[index];
        })
      );
      refreshPathOwner(blockPath);
      markDirty();
      return;
    }

    if (kind === 'caseStudySections') {
      var workPath = rows[0] && rows[0].getAttribute('data-work-path');
      var study = workPath ? getPath(content, workPath + '.caseStudy') : null;

      if (!study || !Array.isArray(study.sections)) {
        return;
      }

      study.sections = order.map(function (index) {
        return study.sections[index];
      });
      refreshCaseStudy();
      markDirty();
      return;
    }

    var listPath = container.getAttribute('data-block-path');

    if (!listPath) {
      return;
    }

    if (kind === 'work') {
      var items = getPath(content, listPath + '.items');
      setPath(
        content,
        listPath + '.items',
        order.map(function (index) {
          return items[index];
        })
      );
      refreshPathOwner(listPath);
    } else if (kind === 'focus' || kind === 'toolkit') {
      var kvRows = getPath(content, listPath + '.rows');
      setPath(
        content,
        listPath + '.rows',
        order.map(function (index) {
          return kvRows[index];
        })
      );
      refreshPathOwner(listPath);
    } else if (kind === 'contactLinks') {
      var block = getPath(content, listPath);
      var links = block && block.links;

      if (!Array.isArray(links)) {
        return;
      }

      block.links = order.map(function (index) {
        return links[index];
      });
      refreshPathOwner(listPath);
    } else if (kind === 'bullet') {
      var bulletItems = getPath(content, listPath + '.items');

      if (!Array.isArray(bulletItems)) {
        return;
      }

      setPath(
        content,
        listPath + '.items',
        order.map(function (index) {
          return bulletItems[index];
        })
      );
      refreshPathOwner(listPath);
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

      parsed = model.normalizeContent(parsed);

      var invalid = validateContent(parsed);

      if (invalid) {
        throw new Error(invalid);
      }

      baseSha = file.sha || '';
      var restoredDraft = false;
      var draft = readDraft();

      if (draft) {
        if (draft.baseSha === baseSha) {
          var draftContent = model.normalizeContent(draft.content);
          var draftInvalid = validateContent(draftContent);

          if (
            !draftInvalid &&
            window.confirm(
              'Restore unsaved edits from this browser before connecting?'
            )
          ) {
            parsed = draftContent;
            restoredDraft = true;
          } else {
            clearDraft();
          }
        } else {
          clearDraft();
        }
      }

      try {
        window.sessionStorage.setItem(TOKEN_KEY, candidate);
      } catch (storageError) {
        // The editor still works in this tab.
      }

      content = parsed;
      connected = true;
      dirty = restoredDraft;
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
  };

  var save = async function () {
    if (!content || !connected || saving) {
      return false;
    }

    var active = document.activeElement;

    if (
      active &&
      active.matches &&
      active.matches('[data-edit]') &&
      focusLabelPath(active)
    ) {
      normalizeFocusLabel(active);
    }

    content = model.normalizeContent(content);

    var workEntries = model.workItems(content);
    var missingWork = workEntries.filter(function (entry) {
      return !entry.item.title || !String(entry.item.title).trim();
    })[0];

    if (missingWork) {
      updateUi();
      setEditState('every project needs a title', 'dirty');
      return false;
    }

    var seen = {};

    workEntries.forEach(function (entry) {
      var item = entry.item;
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

    content.schemaVersion = 2;
    saving = true;
    updateUi();
    setEditState('saving…', '');

    try {
      var result = await putContent(
        JSON.stringify(content, null, 2) + '\n'
      );

      if (result && result.content && result.content.sha) {
        baseSha = result.content.sha;
      }

      clearDraft();
      dirty = false;
      saving = false;
      updateUi();
      setEditState('saved - publishing in ~1-2 min', 'saved');
      return true;
    } catch (error) {
      saving = false;
      updateUi();
      setEditState(errorMessage(error), 'dirty');
      return false;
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

      if (!connected || !target || !focusLabelPath(target)) {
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
        /^modules\.\d+\.(title|lede)$/.test(
          target.getAttribute('data-edit') || ''
        ) &&
        window.portfolio.refreshNavigation
      ) {
        window.portfolio.refreshNavigation(content);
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
          target.getAttribute('data-work-list-path'),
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

      var caseStudyAction = event.target.closest(
        '[data-edit-case-study]'
      );

      if (caseStudyAction) {
        event.preventDefault();
        openCaseStudyEditor(
          caseStudyAction.getAttribute('data-list-path'),
          Number(caseStudyAction.getAttribute('data-edit-index'))
        );
        return;
      }

      var category = event.target.closest('[data-edit-category]');

      if (category) {
        event.preventDefault();
        openCategoryMenu(
          category,
          category.getAttribute('data-work-list-path'),
          Number(category.getAttribute('data-edit-category'))
        );
        return;
      }

      var meta = event.target.closest('[data-edit-meta]');

      if (meta) {
        event.preventDefault();
        var kind = meta.getAttribute('data-edit-meta');
        var metaIndex = Number(meta.getAttribute('data-edit-index'));
        var listPath = meta.getAttribute('data-list-path');

        if (kind === 'work') {
          openWorkMeta(listPath, metaIndex);
        } else if (kind === 'profile') {
          openProfileMeta();
        } else if (kind === 'resume') {
          openResumeMeta();
        } else if (kind === 'contactGithub') {
          openContactGithub(meta.getAttribute('data-contact-path'));
        } else if (kind === 'contactLink') {
          openContactLink(listPath, metaIndex);
        } else if (kind === 'caseStudyLink') {
          openCaseStudyLink(meta.getAttribute('data-link-path'));
        } else if (kind === 'linkLine') {
          openLinkLine(meta.getAttribute('data-link-line-path'));
        } else if (kind === 'block') {
          openBlockMedia(meta.getAttribute('data-block-path'));
        } else if (kind === 'workCover') {
          openWorkCover(listPath, metaIndex);
        } else if (kind === 'caseStudyCover') {
          openCaseStudyCover(meta.getAttribute('data-work-path'));
        }

        return;
      }

      var remove = event.target.closest('[data-edit-remove]');

      if (remove) {
        event.preventDefault();
        var removeKind = remove.getAttribute('data-edit-remove');
        var removeIndex = Number(remove.getAttribute('data-edit-index'));
        var removeListPath = remove.getAttribute('data-list-path');

        if (removeKind === 'work') {
          removeWork(removeListPath, removeIndex);
        } else if (removeKind === 'focus') {
          removeFocus(removeListPath, removeIndex);
        } else if (removeKind === 'toolkit') {
          removeToolkit(removeListPath, removeIndex);
        } else if (removeKind === 'contactLinks') {
          removeContactLink(removeListPath, removeIndex);
        } else if (removeKind === 'bullet') {
          removeBullet(removeListPath, removeIndex);
        } else if (removeKind === 'caseStudySection') {
          removeCaseStudySection(
            remove.getAttribute('data-work-path'),
            Number(remove.getAttribute('data-edit-index'))
          );
        } else if (removeKind === 'caseStudyLink') {
          removeCaseStudyLink(
            remove.getAttribute('data-link-path')
          );
        } else if (removeKind === 'contentBlock') {
          removeBlock(remove.getAttribute('data-block-path'));
        }

        return;
      }

      var moduleToggle = event.target.closest('[data-module-toggle]');

      if (moduleToggle) {
        event.preventDefault();
        toggleModuleHidden(
          Number(moduleToggle.getAttribute('data-module-toggle'))
        );
        return;
      }

      var moduleDuplicate = event.target.closest(
        '[data-module-duplicate]'
      );

      if (moduleDuplicate) {
        event.preventDefault();
        duplicateModule(
          Number(moduleDuplicate.getAttribute('data-module-duplicate'))
        );
        return;
      }

      var moduleRemove = event.target.closest('[data-module-remove]');

      if (moduleRemove) {
        event.preventDefault();
        removeModule(
          Number(moduleRemove.getAttribute('data-module-remove'))
        );
        return;
      }

      var moduleAdd = event.target.closest('[data-module-add]');

      if (moduleAdd) {
        event.preventDefault();
        addModule();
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

      var workAdd = event.target.closest('[data-work-add]');

      if (workAdd) {
        event.preventDefault();
        addProject(workAdd.getAttribute('data-work-add'));
        return;
      }

      var focusAdd = event.target.closest('[data-add-focus]');

      if (focusAdd) {
        event.preventDefault();
        addFocus(focusAdd.getAttribute('data-add-focus'));
        return;
      }

      var toolkitAdd = event.target.closest('[data-add-toolkit]');

      if (toolkitAdd) {
        event.preventDefault();
        addToolkit(toolkitAdd.getAttribute('data-add-toolkit'));
        return;
      }

      var contactAdd = event.target.closest('[data-contact-add]');

      if (contactAdd) {
        event.preventDefault();
        openNewContactLink(contactAdd.getAttribute('data-contact-add'));
        return;
      }

      var bulletAdd = event.target.closest('[data-bullet-add]');

      if (bulletAdd) {
        event.preventDefault();
        addBullet(bulletAdd.getAttribute('data-bullet-add'));
        return;
      }

      var caseAdd = event.target.closest('[data-case-add]');

      if (caseAdd) {
        event.preventDefault();

        if (caseAdd.getAttribute('data-case-add') === 'section') {
          addCaseStudySection(caseAdd.getAttribute('data-work-path'));
        } else {
          openNewCaseStudyLink(caseAdd.getAttribute('data-work-path'));
        }

        return;
      }

      var add = event.target.closest('[data-edit-add]');

      if (add) {
        event.preventDefault();

        if (add.getAttribute('data-edit-add') === 'block') {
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
