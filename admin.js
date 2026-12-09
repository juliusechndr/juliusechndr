(function () {
  'use strict';

  var OWNER = 'juliusechndr';
  var REPO = 'juliusechndr';
  var BRANCH = 'main';
  var CONTENT_PATH = 'content.json';
  var README_PATH = 'README.md';
  var TOKEN_KEY = 'jcAdminToken';
  var API = 'https://api.github.com';

  var $ = function (selector, root) {
    return (root || document).querySelector(selector);
  };
  var $$ = function (selector, root) {
    return Array.prototype.slice.call(
      (root || document).querySelectorAll(selector)
    );
  };

  var token = '';
  var content = null;
  var readmeText = '';
  var readmeSha = '';
  var readmeLoaded = false;
  var readmeDirty = false;
  var dirty = false;
  var saving = false;
  var activeView = 'overview';
  var rawDirty = false;

  var gate = $('[data-admin-gate]');
  var workspace = $('[data-admin-workspace]');
  var savebar = $('[data-admin-savebar]');
  var authStatus = $('[data-admin-auth]');
  var signoutButton = $('[data-admin-signout]');
  var tokenForm = $('[data-token-form]');
  var tokenInput = $('[data-token-input]');
  var tokenSubmit = $('[data-token-submit]');
  var authError = $('[data-auth-error]');
  var statusEl = $('[data-admin-status]');
  var saveButton = $('[data-admin-save]');
  var reloadButton = $('[data-admin-reload]');
  var workEditor = $('[data-work-editor]');
  var rawTextarea = $('[data-raw-json]');
  var readmeTextarea = $('[data-readme]');
  var newProjectForm = $('[data-new-project]');

  var setStatus = function (message, type) {
    if (!statusEl) {
      return;
    }

    statusEl.textContent = message || '';
    statusEl.classList.toggle('is-ok', type === 'ok');
    statusEl.classList.toggle('is-error', type === 'error');
  };

  var setAuth = function (message, ok) {
    if (!authStatus) {
      return;
    }

    authStatus.textContent = message;
    authStatus.classList.toggle('is-ok', Boolean(ok));
  };

  var updateSaveState = function () {
    if (!saveButton) {
      return;
    }

    saveButton.disabled = saving || !content || (!dirty && !readmeDirty);
    saveButton.textContent = saving ? 'saving…' : 'save to GitHub';
  };

  var markContentDirty = function () {
    dirty = true;
    updateSaveState();

    if (!saving) {
      setStatus('unsaved changes');
    }
  };

  var markReadmeDirty = function () {
    readmeDirty = true;
    updateSaveState();

    if (!saving) {
      setStatus('unsaved README changes');
    }
  };

  var setAuthBusy = function (busy) {
    if (tokenSubmit) {
      tokenSubmit.disabled = busy;
      tokenSubmit.textContent = busy ? 'verifying…' : 'verify & open';
    }
  };

  var showGate = function (message) {
    gate.hidden = false;
    workspace.hidden = true;
    savebar.hidden = true;
    signoutButton.hidden = true;
    setAuth('not connected', false);

    if (message) {
      authError.textContent = message;
    }
  };

  var showWorkspace = function () {
    gate.hidden = true;
    workspace.hidden = false;
    savebar.hidden = false;
    signoutButton.hidden = false;
    setAuth('signed in as ' + OWNER, true);
    authError.textContent = '';
  };

  var errorMessage = function (error) {
    return error && error.message ? error.message : 'Something went wrong.';
  };

  var encodeBase64 = function (text) {
    var bytes = new TextEncoder().encode(text);
    var binary = '';

    bytes.forEach(function (byte) {
      binary += String.fromCharCode(byte);
    });

    return btoa(binary);
  };

  var decodeBase64 = function (value) {
    var binary = atob(String(value || '').replace(/\s/g, ''));
    var bytes = Uint8Array.from(binary, function (character) {
      return character.charCodeAt(0);
    });

    return new TextDecoder().decode(bytes);
  };

  var apiFetch = async function (path, options) {
    var request = options || {};
    var headers = {
      Accept: 'application/vnd.github+json',
      Authorization: 'Bearer ' + token,
      'X-GitHub-Api-Version': '2022-11-28'
    };

    if (request.headers) {
      Object.keys(request.headers).forEach(function (key) {
        headers[key] = request.headers[key];
      });
    }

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
          'GitHub denied the request. Check the token permissions and rate limit.';
      } else if (response.status === 404) {
        message =
          'GitHub could not find the file or repo. Check the token repo access.';
      } else if (response.status === 409) {
        message =
          'The file changed on GitHub. Reload the admin and try again.';
      }

      try {
        var data = await response.json();

        if (data && data.message) {
          message += ' ' + data.message;
        }
      } catch (error) {
        // The status message is enough.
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

  var getFile = async function (path) {
    var response = await apiFetch(
      '/repos/' +
        OWNER +
        '/' +
        REPO +
        '/contents/' +
        path +
        '?ref=' +
        BRANCH
    );
    var data = await response.json();

    return {
      text: decodeBase64(data.content),
      sha: data.sha,
      htmlUrl: data.html_url
    };
  };

  var putFile = async function (path, text, message) {
    var latest = await getFile(path);
    var response = await apiFetch(
      '/repos/' + OWNER + '/' + REPO + '/contents/' + path,
      {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          message: message,
          content: encodeBase64(text),
          sha: latest.sha,
          branch: BRANCH
        })
      }
    );
    var data = await response.json();

    return {
      sha: data.content.sha,
      commitUrl: data.commit.html_url
    };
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
      if (
        !target[keys[i]] ||
        typeof target[keys[i]] !== 'object'
      ) {
        target[keys[i]] = {};
      }

      target = target[keys[i]];
    }

    target[keys[keys.length - 1]] = value;
  };

  var slugify = function (value, fallback) {
    var slug = String(value || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');

    return slug || fallback;
  };

  var validateContent = function (candidate) {
    if (!candidate || typeof candidate !== 'object') {
      return 'Content must be a JSON object.';
    }

    if (!candidate.profile || typeof candidate.profile !== 'object') {
      return 'Missing profile object.';
    }

    if (!candidate.sections || typeof candidate.sections !== 'object') {
      return 'Missing sections object.';
    }

    if (!Array.isArray(candidate.work)) {
      return 'work must be an array.';
    }

    if (!Array.isArray(candidate.focus)) {
      return 'focus must be an array.';
    }

    if (!Array.isArray(candidate.toolkit)) {
      return 'toolkit must be an array.';
    }

    if (!candidate.about || typeof candidate.about !== 'object') {
      return 'Missing about object.';
    }

    if (!candidate.contact || typeof candidate.contact !== 'object') {
      return 'Missing contact object.';
    }

    return '';
  };

  var defaultCaseBody = function () {
    return [
      '## Context',
      'Write the situation here.',
      '',
      '## Approach',
      'Write what you built and the tradeoffs.',
      '',
      '## Results',
      'Write what changed.'
    ].join('\n');
  };

  var parseCaseBody = function (text) {
    var sections = [];
    var current = null;
    var paragraph = [];
    var bullets = [];

    var ensureSection = function (title) {
      current = {
        title: title || 'Case study',
        paragraphs: [],
        bullets: [],
        callout: ''
      };
    };

    var flushParagraph = function () {
      if (current && paragraph.length) {
        current.paragraphs.push(paragraph.join(' '));
        paragraph = [];
      }
    };

    var flushBullets = function () {
      if (current && bullets.length) {
        current.bullets = current.bullets.concat(bullets);
        bullets = [];
      }
    };

    var flushSection = function () {
      if (!current) {
        return;
      }

      flushParagraph();
      flushBullets();

      if (
        current.paragraphs.length ||
        current.bullets.length ||
        current.callout
      ) {
        sections.push(current);
      }

      current = null;
    };

    String(text || '')
      .split(/\r?\n/)
      .forEach(function (line) {
        var trimmed = line.trim();

        if (/^##\s+/.test(trimmed)) {
          flushSection();
          ensureSection(trimmed.replace(/^##\s+/, '').trim());
          return;
        }

        if (!current) {
          ensureSection('Case study');
        }

        if (!trimmed) {
          flushParagraph();
          flushBullets();
          return;
        }

        if (/^-\s+/.test(trimmed)) {
          flushParagraph();
          bullets.push(trimmed.replace(/^-\s+/, '').trim());
          return;
        }

        if (/^>\s?/.test(trimmed)) {
          flushParagraph();
          flushBullets();
          current.callout = trimmed.replace(/^>\s?/, '').trim();
          return;
        }

        flushBullets();
        paragraph.push(trimmed);
      });

    flushSection();

    return sections.map(function (section, index) {
      section.id = slugify(section.title, 'section-' + (index + 1));
      return section;
    });
  };

  var serializeCaseBody = function (sections) {
    return (Array.isArray(sections) ? sections : [])
      .map(function (section) {
        var output = '## ' + (section.title || 'Section') + '\n';

        (Array.isArray(section.paragraphs) ? section.paragraphs : []).forEach(
          function (paragraph) {
            output += '\n' + paragraph + '\n';
          }
        );

        (Array.isArray(section.bullets) ? section.bullets : []).forEach(
          function (bullet) {
            output += '- ' + bullet + '\n';
          }
        );

        if (section.callout) {
          output += '\n> ' + section.callout + '\n';
        }

        return output;
      })
      .join('\n');
  };

  var parseCaseLinks = function (text) {
    return String(text || '')
      .split(/\r?\n/)
      .map(function (line) {
        return line.trim();
      })
      .filter(Boolean)
      .map(function (line) {
        var parts = line.split('|');

        if (parts.length < 2) {
          return null;
        }

        var label = parts[0].trim();
        var url = parts.slice(1).join('|').trim();

        return url ? { label: label || 'link', url: url } : null;
      })
      .filter(Boolean);
  };

  var serializeCaseLinks = function (links) {
    return (Array.isArray(links) ? links : [])
      .map(function (link) {
        return (link.label || 'link') + ' | ' + (link.url || '');
      })
      .join('\n');
  };

  var parseFocus = function (text) {
    return String(text || '')
      .split(/\r?\n/)
      .map(function (line) {
        return line.trim();
      })
      .filter(Boolean)
      .map(function (line) {
        var parts = line.split('|');
        var label = (parts.shift() || '').trim();
        var items = parts
          .join('|')
          .split('·')
          .map(function (item) {
            return item.trim();
          })
          .filter(Boolean);

        if (!label) {
          return null;
        }

        var row = { label: label, items: items };

        if (label.toLowerCase() === 'secure') {
          row.secure = true;
        }

        return row;
      })
      .filter(Boolean);
  };

  var serializeFocus = function (rows) {
    return (Array.isArray(rows) ? rows : [])
      .map(function (row) {
        return (
          row.label +
          ' | ' +
          (Array.isArray(row.items) ? row.items.join(' · ') : '')
        );
      })
      .join('\n');
  };

  var parseToolkit = function (text) {
    return String(text || '')
      .split(/\r?\n/)
      .map(function (line) {
        return line.trim();
      })
      .filter(Boolean)
      .map(function (line) {
        var parts = line.split('|');
        var label = (parts.shift() || '').trim();
        var values = parts
          .join('|')
          .split('·')
          .map(function (value) {
            return value.trim();
          })
          .filter(Boolean);

        return label ? { label: label, values: values } : null;
      })
      .filter(Boolean);
  };

  var serializeToolkit = function (rows) {
    return (Array.isArray(rows) ? rows : [])
      .map(function (row) {
        return (
          row.label +
          ' | ' +
          (Array.isArray(row.values) ? row.values.join(' · ') : '')
        );
      })
      .join('\n');
  };

  var parseParagraphs = function (text) {
    return String(text || '')
      .split(/\n\s*\n/)
      .map(function (paragraph) {
        return paragraph.trim();
      })
      .filter(Boolean);
  };

  var serializeParagraphs = function (paragraphs) {
    return (Array.isArray(paragraphs) ? paragraphs : []).join('\n\n');
  };

  var parseContactLinks = function (text) {
    return String(text || '')
      .split(/\r?\n/)
      .map(function (line) {
        return line.trim();
      })
      .filter(Boolean)
      .map(function (line) {
        var parts = line.split('|').map(function (part) {
          return part.trim();
        });

        if (parts.length < 3) {
          return null;
        }

        return {
          label: parts[0] || 'link',
          value: parts[1],
          url: parts[2]
        };
      })
      .filter(Boolean);
  };

  var serializeContactLinks = function (links) {
    return (Array.isArray(links) ? links : [])
      .map(function (link) {
        return (
          (link.label || 'link') +
          ' | ' +
          (link.value || '') +
          ' | ' +
          (link.url || '')
        );
      })
      .join('\n');
  };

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

  var makeField = function (label, control) {
    var wrapper = makeEl('label', 'admin-field');
    wrapper.appendChild(makeEl('span', null, label));
    wrapper.appendChild(control);
    return wrapper;
  };

  var workInput = function (value, field) {
    var input = document.createElement('input');
    input.type = 'text';
    input.value = value || '';
    input.dataset.workField = field;
    return input;
  };

  var caseInput = function (value, field) {
    var input = document.createElement('input');
    input.type = 'text';
    input.value = value || '';
    input.dataset.caseField = field;
    return input;
  };

  var workTextarea = function (value, field) {
    var textarea = document.createElement('textarea');
    textarea.value = value || '';
    textarea.dataset.workField = field;
    textarea.rows = 2;
    return textarea;
  };

  var renderWork = function () {
    if (!workEditor || !content) {
      return;
    }

    workEditor.textContent = '';

    if (!Array.isArray(content.work)) {
      content.work = [];
    }

    if (!content.work.length) {
      workEditor.appendChild(
        makeEl('p', 'admin-hint', 'No projects yet. Add one.')
      );
      return;
    }

    content.work.forEach(function (item, index) {
      var card = makeEl('article', 'admin-card');
      card.dataset.workIndex = String(index);

      var head = makeEl('div', 'admin-card__head');
      head.appendChild(
        makeEl(
          'span',
          'admin-card__title',
          'Project ' +
            String(index + 1).padStart(2, '0') +
            ' // ' +
            (item.title || 'untitled')
        )
      );

      var remove = makeEl('button', 'admin-mini', 'remove');
      remove.type = 'button';
      remove.dataset.removeWork = '';
      head.appendChild(remove);
      card.appendChild(head);

      var grid = makeEl('div', 'admin-grid');
      grid.appendChild(makeField('slug', workInput(item.slug, 'slug')));
      grid.appendChild(makeField('title', workInput(item.title, 'title')));

      var category = document.createElement('select');
      category.dataset.workField = 'category';
      ['build', 'secure'].forEach(function (value) {
        var option = document.createElement('option');
        option.value = value;
        option.textContent = value;
        category.appendChild(option);
      });
      category.value = item.category === 'secure' ? 'secure' : 'build';
      grid.appendChild(makeField('category', category));
      grid.appendChild(
        makeField('status', workInput(item.status, 'status'))
      );
      grid.appendChild(
        makeField(
          'tags (comma)',
          workInput(Array.isArray(item.tags) ? item.tags.join(', ') : '', 'tags')
        )
      );
      grid.appendChild(
        makeField('repository URL', workInput(item.repoUrl, 'repoUrl'))
      );
      grid.appendChild(
        makeField(
          'custom case-study URL',
          workInput(item.caseStudyUrl, 'caseStudyUrl')
        )
      );
      card.appendChild(grid);

      card.appendChild(
        makeField(
          'work-list summary',
          workTextarea(item.summary, 'summary')
        )
      );

      var toggle = document.createElement('label');
      toggle.className = 'admin-check';
      var checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.dataset.caseToggle = '';
      checkbox.checked = Boolean(item.caseStudy);
      toggle.appendChild(checkbox);
      toggle.appendChild(document.createTextNode(' include case-study page'));
      card.appendChild(toggle);

      var casePanel = makeEl('div', 'admin-case');
      casePanel.hidden = !item.caseStudy;

      if (item.caseStudy) {
        var study = item.caseStudy;
        var caseGrid = makeEl('div', 'admin-grid');
        caseGrid.appendChild(
          makeField(
            'case-study summary',
            caseInput(study.summary, 'summary')
          )
        );
        caseGrid.appendChild(makeField('role', caseInput(study.role, 'role')));
        caseGrid.appendChild(
          makeField('timeline', caseInput(study.timeline, 'timeline'))
        );
        caseGrid.appendChild(makeField('stack', caseInput(study.stack, 'stack')));
        caseGrid.appendChild(
          makeField('case-study status', caseInput(study.status, 'status'))
        );
        casePanel.appendChild(caseGrid);

        var body = document.createElement('textarea');
        body.className = 'admin-lines admin-lines--tall';
        body.value = serializeCaseBody(study.sections || []);
        body.dataset.caseBody = '';
        body.rows = 12;
        body.spellcheck = false;
        casePanel.appendChild(
          makeField(
            'case-study body (## headings, blank lines, - bullets, > callout)',
            body
          )
        );

        var links = document.createElement('textarea');
        links.className = 'admin-lines';
        links.value = serializeCaseLinks(study.links || []);
        links.dataset.caseLinks = '';
        links.rows = 3;
        links.spellcheck = false;
        casePanel.appendChild(
          makeField('links (label | url per line)', links)
        );
      }

      card.appendChild(casePanel);
      workEditor.appendChild(card);
    });
  };

  var renderAll = function () {
    if (!content) {
      return;
    }

    $$('[data-path]').forEach(function (input) {
      var value = getPath(content, input.dataset.path);

      if (input.dataset.list === 'roleParts') {
        input.value = Array.isArray(value) ? value.join(', ') : '';
      } else {
        input.value =
          typeof value === 'string'
            ? value
            : value === undefined || value === null
              ? ''
              : String(value);
      }
    });

    var focus = $('[data-lines="focus"]');
    var toolkit = $('[data-lines="toolkit"]');
    var aboutParagraphs = $('[data-about-paragraphs]');
    var aboutPrinciples = $('[data-about-principles]');
    var contactLinks = $('[data-contact-links]');

    if (focus) {
      focus.value = serializeFocus(content.focus);
    }

    if (toolkit) {
      toolkit.value = serializeToolkit(content.toolkit);
    }

    if (aboutParagraphs) {
      aboutParagraphs.value = serializeParagraphs(
        content.about && content.about.paragraphs
      );
    }

    if (aboutPrinciples) {
      aboutPrinciples.value =
        content.about && Array.isArray(content.about.principles)
          ? content.about.principles.join('\n')
          : '';
    }

    if (contactLinks) {
      contactLinks.value = serializeContactLinks(
        content.contact && content.contact.links
      );
    }

    renderWork();

    if (rawTextarea) {
      rawTextarea.value = JSON.stringify(content, null, 2);
    }

    rawDirty = false;
    updateSaveState();
  };

  var loadContent = async function () {
    var file = await getFile(CONTENT_PATH);
    var parsed;

    try {
      parsed = JSON.parse(file.text);
    } catch (error) {
      throw new Error('content.json is not valid JSON. Fix it on GitHub first.');
    }

    var validation = validateContent(parsed);

    if (validation) {
      throw new Error(validation);
    }

    content = parsed;
    dirty = false;
    readmeDirty = false;
    renderAll();
    setStatus('content.json loaded.', 'ok');
  };

  var loadReadme = async function () {
    var file = await getFile(README_PATH);
    readmeText = file.text;
    readmeSha = file.sha;
    readmeLoaded = true;
    readmeDirty = false;

    if (readmeTextarea) {
      readmeTextarea.value = readmeText;
    }

    updateSaveState();
    setStatus('README loaded.', 'ok');
  };

  var connect = async function (candidate) {
    authError.textContent = '';
    setAuthBusy(true);
    token = candidate;

    try {
      var login = await fetchUser(candidate);

      if (login !== OWNER) {
        throw new Error(
          'This token belongs to ' + login + ', not ' + OWNER + '.'
        );
      }

      var file = await getFile(CONTENT_PATH);
      var parsed;

      try {
        parsed = JSON.parse(file.text);
      } catch (error) {
        throw new Error(
          'content.json is not valid JSON. Fix it on GitHub first.'
        );
      }

      var validation = validateContent(parsed);

      if (validation) {
        throw new Error(validation);
      }

      content = parsed;

      try {
        window.sessionStorage.setItem(TOKEN_KEY, candidate);
      } catch (error) {
        // Storage is optional; the session still works in this tab.
      }

      dirty = false;
      readmeDirty = false;
      readmeLoaded = false;
      readmeText = '';
      readmeSha = '';
      showWorkspace();
      renderAll();
      setStatus('connected. content.json loaded.', 'ok');
    } catch (error) {
      token = '';

      try {
        window.sessionStorage.removeItem(TOKEN_KEY);
      } catch (storageError) {
        // Ignore.
      }

      tokenInput.value = '';
      showGate(errorMessage(error));
    } finally {
      setAuthBusy(false);
    }
  };

  var save = async function () {
    if (!content || saving) {
      return;
    }

    if (activeView === 'raw' && rawTextarea) {
      try {
        var parsed = JSON.parse(rawTextarea.value);
        var validation = validateContent(parsed);

        if (validation) {
          throw new Error(validation);
        }

        content = parsed;
        renderAll();
      } catch (error) {
        setStatus('Invalid JSON: ' + errorMessage(error), 'error');
        return;
      }
    }

    (content.work || []).forEach(function (item) {
      if (!item.slug && item.title) {
        item.slug = slugify(item.title, 'case-study');
      }
    });

    var unnamedProject = (content.work || []).findIndex(function (item) {
      return !item.title || !String(item.title).trim();
    });

    if (unnamedProject !== -1) {
      setStatus(
        'Project ' + (unnamedProject + 1) + ' needs a title.',
        'error'
      );
      return;
    }

    saving = true;
    updateSaveState();
    setStatus('saving content.json…');

    try {
      var contentText = JSON.stringify(content, null, 2) + '\n';
      await putFile(
        CONTENT_PATH,
        contentText,
        'Update portfolio content'
      );
      dirty = false;

      var message =
        'Saved content.json to main. The sync workflow will publish to Pages in ~1–2 min.';

      if (readmeLoaded && readmeTextarea) {
        var nextReadme = readmeTextarea.value;

        if (nextReadme !== readmeText) {
          await putFile(README_PATH, nextReadme, 'Update profile README');
          readmeText = nextReadme;
          message += ' README saved.';
        }

        readmeDirty = false;
      }

      updateSaveState();
      setStatus(message, 'ok');
    } catch (error) {
      setStatus(errorMessage(error), 'error');
    } finally {
      saving = false;
      updateSaveState();
    }
  };

  var signOut = function () {
    if (
      (dirty || readmeDirty) &&
      !window.confirm('Discard unsaved changes and sign out?')
    ) {
      return;
    }

    token = '';

    try {
      window.sessionStorage.removeItem(TOKEN_KEY);
    } catch (error) {
      // Ignore.
    }

    content = null;
    dirty = false;
    readmeDirty = false;
    readmeLoaded = false;
    readmeText = '';
    readmeSha = '';
    rawDirty = false;
    tokenInput.value = '';
    authError.textContent = '';

    if (workEditor) {
      workEditor.textContent = '';
    }

    if (rawTextarea) {
      rawTextarea.value = '';
    }

    if (readmeTextarea) {
      readmeTextarea.value = '';
    }

    setStatus('');
    showGate();
  };

  var switchView = function (view) {
    if (!content) {
      return;
    }

    if (activeView === 'raw' && view !== 'raw' && rawDirty) {
      if (!window.confirm('Discard the unapplied raw JSON changes?')) {
        return;
      }

      rawDirty = false;
    }

    activeView = view;

    $$('[data-view]').forEach(function (button) {
      button.classList.toggle('is-active', button.dataset.view === view);
    });

    $$('[data-admin-view]').forEach(function (section) {
      section.hidden = section.dataset.adminView !== view;
    });

    if (view === 'readme' && !readmeLoaded) {
      loadReadme().catch(function (error) {
        setStatus(errorMessage(error), 'error');
      });
    }

    if (view === 'raw' && rawTextarea) {
      rawTextarea.value = JSON.stringify(content, null, 2);
      rawDirty = false;
    }
  };

  /* ---------- bind static fields ---------- */

  $$('[data-path]').forEach(function (input) {
    input.addEventListener('input', function () {
      if (!content) {
        return;
      }

      var value = input.value;

      if (input.dataset.list === 'roleParts') {
        value = value
          .split(',')
          .map(function (part) {
            return part.trim();
          })
          .filter(Boolean);
      }

      setPath(content, input.dataset.path, value);
      markContentDirty();
    });
  });

  var focusField = $('[data-lines="focus"]');

  if (focusField) {
    focusField.addEventListener('input', function () {
      if (!content) {
        return;
      }

      content.focus = parseFocus(focusField.value);
      markContentDirty();
    });
  }

  var toolkitField = $('[data-lines="toolkit"]');

  if (toolkitField) {
    toolkitField.addEventListener('input', function () {
      if (!content) {
        return;
      }

      content.toolkit = parseToolkit(toolkitField.value);
      markContentDirty();
    });
  }

  var aboutParagraphsField = $('[data-about-paragraphs]');

  if (aboutParagraphsField) {
    aboutParagraphsField.addEventListener('input', function () {
      if (!content) {
        return;
      }

      if (!content.about) {
        content.about = {};
      }

      content.about.paragraphs = parseParagraphs(aboutParagraphsField.value);
      markContentDirty();
    });
  }

  var aboutPrinciplesField = $('[data-about-principles]');

  if (aboutPrinciplesField) {
    aboutPrinciplesField.addEventListener('input', function () {
      if (!content) {
        return;
      }

      if (!content.about) {
        content.about = {};
      }

      content.about.principles = aboutPrinciplesField.value
        .split(/\r?\n/)
        .map(function (line) {
          return line.trim();
        })
        .filter(Boolean);
      markContentDirty();
    });
  }

  var contactLinksField = $('[data-contact-links]');

  if (contactLinksField) {
    contactLinksField.addEventListener('input', function () {
      if (!content) {
        return;
      }

      if (!content.contact) {
        content.contact = {};
      }

      content.contact.links = parseContactLinks(contactLinksField.value);
      markContentDirty();
    });
  }

  /* ---------- work editor ---------- */

  if (workEditor) {
    workEditor.addEventListener('input', function (event) {
      var target = event.target;
      var card = target.closest('[data-work-index]');

      if (!card || !content) {
        return;
      }

      var index = Number(card.dataset.workIndex);
      var item = content.work[index];

      if (!item) {
        return;
      }

      if (target.dataset.workField) {
        var field = target.dataset.workField;
        var value = target.value;

        if (field === 'tags') {
          value = value
            .split(',')
            .map(function (tag) {
              return tag.trim();
            })
            .filter(Boolean);
        }

        item[field] = value;

        if (field === 'title') {
          var titleNode = card.querySelector('.admin-card__title');

          if (titleNode) {
            titleNode.textContent =
              'Project ' +
              String(index + 1).padStart(2, '0') +
              ' // ' +
              (value || 'untitled');
          }
        }

        markContentDirty();
        return;
      }

      if (target.dataset.caseField) {
        if (!item.caseStudy) {
          return;
        }

        item.caseStudy[target.dataset.caseField] = target.value;
        markContentDirty();
        return;
      }

      if (target.dataset.caseBody !== undefined) {
        if (!item.caseStudy) {
          return;
        }

        item.caseStudy.sections = parseCaseBody(target.value);
        markContentDirty();
        return;
      }

      if (target.dataset.caseLinks !== undefined) {
        if (!item.caseStudy) {
          return;
        }

        item.caseStudy.links = parseCaseLinks(target.value);
        markContentDirty();
      }
    });

    workEditor.addEventListener('change', function (event) {
      var target = event.target;

      if (target.dataset.caseToggle === undefined) {
        return;
      }

      var card = target.closest('[data-work-index]');
      var index = card ? Number(card.dataset.workIndex) : -1;
      var item = content && content.work[index];

      if (!item) {
        return;
      }

      if (target.checked) {
        item.caseStudy = {
          summary: item.summary || '',
          role: '',
          timeline: '',
          stack: '',
          status: item.status || '',
          sections: parseCaseBody(defaultCaseBody()),
          links: []
        };
      } else {
        if (
          !window.confirm('Remove the case-study page for this project?')
        ) {
          target.checked = true;
          return;
        }

        delete item.caseStudy;
      }

      renderWork();
      markContentDirty();
    });

    workEditor.addEventListener('click', function (event) {
      var remove = event.target.closest('[data-remove-work]');

      if (!remove || !content) {
        return;
      }

      var card = remove.closest('[data-work-index]');
      var index = card ? Number(card.dataset.workIndex) : -1;

      if (index < 0 || !content.work[index]) {
        return;
      }

      if (!window.confirm('Remove this project?')) {
        return;
      }

      content.work.splice(index, 1);
      renderWork();
      markContentDirty();
    });
  }

  var addWorkButton = $('[data-add-work]');

  if (addWorkButton) {
    addWorkButton.addEventListener('click', function () {
      if (!content) {
        return;
      }

      content.work.push({
        slug: '',
        title: '',
        category: 'build',
        summary: '',
        tags: [],
        status: '',
        repoUrl: '',
        caseStudyUrl: ''
      });
      renderWork();
      markContentDirty();

      var cards = workEditor.querySelectorAll('[data-work-index]');

      if (cards.length) {
        cards[cards.length - 1].scrollIntoView({ block: 'nearest' });
      }
    });
  }

  if (newProjectForm) {
    newProjectForm.addEventListener('submit', function (event) {
      event.preventDefault();

      if (!content) {
        return;
      }

      var data = new FormData(newProjectForm);
      var title = String(data.get('title') || '').trim();

      if (!title) {
        setStatus('A project title is required.', 'error');
        return;
      }

      var summary = String(data.get('summary') || '').trim();
      var status = String(data.get('status') || '').trim();
      var category =
        data.get('category') === 'secure' ? 'secure' : 'build';
      var tags = String(data.get('tags') || '')
        .split(',')
        .map(function (tag) {
          return tag.trim();
        })
        .filter(Boolean);
      var slug =
        String(data.get('slug') || '').trim() ||
        slugify(title, 'case-study');

      var item = {
        slug: slug,
        title: title,
        category: category,
        summary: summary,
        tags: tags,
        status: status,
        repoUrl: String(data.get('repoUrl') || '').trim()
      };

      if (data.get('includeCaseStudy')) {
        var body =
          String(data.get('body') || '').trim() || defaultCaseBody();

        item.caseStudy = {
          summary:
            String(data.get('studySummary') || '').trim() || summary,
          role: String(data.get('role') || '').trim(),
          timeline: String(data.get('timeline') || '').trim(),
          stack: String(data.get('stack') || '').trim(),
          status:
            String(data.get('studyStatus') || '').trim() || status,
          sections: parseCaseBody(body),
          links: []
        };
      }

      content.work.push(item);
      renderWork();
      switchView('work');
      markContentDirty();
      setStatus('project added — save to GitHub.', 'ok');
      newProjectForm.reset();
    });
  }

  /* ---------- README ---------- */

  if (readmeTextarea) {
    readmeTextarea.addEventListener('input', function () {
      readmeDirty = true;
      markReadmeDirty();
    });
  }

  var readmeLoadButton = $('[data-load-readme]');

  if (readmeLoadButton) {
    readmeLoadButton.addEventListener('click', function () {
      if (!token) {
        return;
      }

      loadReadme().catch(function (error) {
        setStatus(errorMessage(error), 'error');
      });
    });
  }

  /* ---------- raw JSON ---------- */

  if (rawTextarea) {
    rawTextarea.addEventListener('input', function () {
      rawDirty = true;
      markContentDirty();
    });
  }

  var applyJsonButton = $('[data-apply-json]');

  if (applyJsonButton) {
    applyJsonButton.addEventListener('click', function () {
      if (!content || !rawTextarea) {
        return;
      }

      try {
        var parsed = JSON.parse(rawTextarea.value);
        var validation = validateContent(parsed);

        if (validation) {
          throw new Error(validation);
        }

        content = parsed;
        renderAll();
        rawDirty = false;
        markContentDirty();
        setStatus('JSON applied — save to GitHub.', 'ok');
      } catch (error) {
        setStatus('Invalid JSON: ' + errorMessage(error), 'error');
      }
    });
  }

  var loadJsonButton = $('[data-load-json]');

  if (loadJsonButton) {
    loadJsonButton.addEventListener('click', function () {
      if (!content || !rawTextarea) {
        return;
      }

      rawTextarea.value = JSON.stringify(content, null, 2);
      rawDirty = false;
      setStatus('raw JSON reset to current content.');
    });
  }

  /* ---------- navigation / save / auth ---------- */

  $$('[data-view]').forEach(function (button) {
    button.addEventListener('click', function () {
      switchView(button.dataset.view);
    });
  });

  if (saveButton) {
    saveButton.addEventListener('click', save);
  }

  if (reloadButton) {
    reloadButton.addEventListener('click', function () {
      if (!token) {
        return;
      }

      if (
        (dirty || readmeDirty) &&
        !window.confirm('Discard unsaved changes and reload from GitHub?')
      ) {
        return;
      }

      setStatus('reloading from GitHub…');

      loadContent()
        .then(function () {
          if (readmeLoaded) {
            return loadReadme();
          }

          return null;
        })
        .catch(function (error) {
          setStatus(errorMessage(error), 'error');
        });
    });
  }

  if (signoutButton) {
    signoutButton.addEventListener('click', signOut);
  }

  if (tokenForm) {
    tokenForm.addEventListener('submit', function (event) {
      event.preventDefault();
      var candidate = tokenInput.value.trim();

      if (!candidate) {
        authError.textContent = 'Paste a GitHub token first.';
        return;
      }

      connect(candidate);
    });
  }

  window.addEventListener('beforeunload', function (event) {
    if (dirty || readmeDirty) {
      event.preventDefault();
      event.returnValue = '';
    }
  });

  /* ---------- boot ---------- */

  var stored = '';

  try {
    stored = window.sessionStorage.getItem(TOKEN_KEY) || '';
  } catch (error) {
    stored = '';
  }

  if (stored) {
    tokenInput.value = stored;
    connect(stored);
  } else {
    showGate();
  }
})();
