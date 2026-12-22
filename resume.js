(function () {
  'use strict';

  var container = document.querySelector('[data-resume]');
  var printButton = document.querySelector('[data-resume-print]');
  var toolbarActions = document.querySelector('.resume-toolbar__actions');
  var contentUrl = document.body.dataset.contentUrl || '';
  var model = window.portfolioModel || null;

  if (!container) {
    return;
  }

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

  var clear = function (node) {
    while (node.firstChild) {
      node.removeChild(node.firstChild);
    }
  };

  var safeUrl = function (value, protocols) {
    if (typeof value !== 'string' || !value.trim()) {
      return '';
    }

    try {
      var url = new URL(value.trim(), window.location.href);

      if ((protocols || ['http:', 'https:']).indexOf(url.protocol) === -1) {
        return '';
      }

      return url.href;
    } catch (error) {
      return '';
    }
  };

  var cleanUrl = function (value) {
    var href = safeUrl(value);

    if (!href) {
      return String(value || '').replace(/^https?:\/\//i, '').replace(/\/$/, '');
    }

    var url = new URL(href);
    return (url.hostname.replace(/^www\./i, '') + url.pathname)
      .replace(/\/+$/g, '');
  };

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
        return (
          key !== 'type' && key !== 'id' && hasMeaningfulValue(value[key])
        );
      });
    }

    return false;
  };

  var hasStudyContent = function (item) {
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

  var getContact = function (content) {
    var contact = {
      email: '',
      github: '',
      githubLabel: '',
      links: []
    };

    if (!model || !model.moduleList) {
      return contact;
    }

    model.moduleList(content).forEach(function (entry) {
      entry.module.blocks.forEach(function (block) {
        if (!block || block.type !== 'contactCard') {
          return;
        }

        if (!contact.email) {
          contact.email = String(block.email || '').trim();
        }

        if (!contact.github) {
          contact.github = String(block.github || '').trim();
        }

        if (!contact.githubLabel) {
          contact.githubLabel = String(block.githubLabel || '').trim();
        }

        if (Array.isArray(block.links)) {
          block.links.forEach(function (link) {
            if (link && link.url) {
              contact.links.push(link);
            }
          });
        }
      });
    });

    return contact;
  };

  var getAboutBlocks = function (content) {
    var result = {
      paragraph: '',
      principles: []
    };

    if (!model || !model.moduleList) {
      return result;
    }

    model.moduleList(content).forEach(function (entry) {
      entry.module.blocks.forEach(function (block) {
        if (!block) {
          return;
        }

        if (
          block.type === 'paragraph' &&
          !result.paragraph &&
          String(block.text || '').trim()
        ) {
          result.paragraph = String(block.text).trim();
        }

        if (
          block.type === 'principles' &&
          !result.principles.length &&
          Array.isArray(block.items)
        ) {
          result.principles = block.items
            .map(function (item) {
              return String(item || '').trim();
            })
            .filter(Boolean);
        }
      });
    });

    return result;
  };

  var getFocusRows = function (content) {
    var rows = [];

    if (!model || !model.moduleList) {
      return rows;
    }

    model.moduleList(content).forEach(function (entry) {
      entry.module.blocks.forEach(function (block) {
        if (!block || block.type !== 'focusList' || !Array.isArray(block.rows)) {
          return;
        }

        block.rows.forEach(function (row) {
          if (row && row.label) {
            rows.push(row);
          }
        });
      });
    });

    return rows;
  };

  var getToolkitRows = function (content) {
    var rows = [];

    if (!model || !model.moduleList) {
      return rows;
    }

    model.moduleList(content).forEach(function (entry) {
      entry.module.blocks.forEach(function (block) {
        if (!block || block.type !== 'toolkitList' || !Array.isArray(block.rows)) {
          return;
        }

        block.rows.forEach(function (row) {
          if (row && row.label) {
            rows.push(row);
          }
        });
      });
    });

    return rows;
  };

  var addLink = function (parent, href, label) {
    var link = make('a', null, label);
    link.href = href;

    if (/^https?:/i.test(href)) {
      link.target = '_blank';
      link.rel = 'noreferrer noopener';
    }

    parent.appendChild(link);
    return link;
  };

  var section = function (title) {
    var node = make('section', 'resume-section');
    node.appendChild(make('h2', null, title));
    return node;
  };

  var renderProjects = function (content) {
    if (!model || !model.workItems) {
      return null;
    }

    var projects = model.workItems(content).filter(function (entry) {
      return entry.item && entry.item.title;
    });

    if (!projects.length) {
      return null;
    }

    var node = section('Selected Projects');

    projects.forEach(function (entry) {
      var item = entry.item;
      var article = make('article', 'resume-project');
      article.appendChild(make('h3', null, item.title));

      if (item.summary) {
        article.appendChild(
          make('p', 'resume-project__summary', item.summary)
        );
      }

      var tags = Array.isArray(item.tags)
        ? item.tags
            .map(function (tag) {
              return String(tag || '').trim();
            })
            .filter(Boolean)
        : [];
      var metaParts = tags.slice();

      if (item.status) {
        metaParts.push(String(item.status).trim());
      }

      if (metaParts.length) {
        var meta = make('p', 'resume-project__meta');

        metaParts.forEach(function (part) {
          meta.appendChild(make('span', null, part));
        });

        article.appendChild(meta);
      }

      var links = make('div', 'resume-project__links');
      var repoUrl = safeUrl(item.repoUrl);

      if (repoUrl) {
        addLink(links, repoUrl, cleanUrl(repoUrl));
      }

      var caseStudyUrl = safeUrl(item.caseStudyUrl);

      if (!caseStudyUrl && hasStudyContent(item)) {
        var slug = item.slug || (model.slugify ? model.slugify(item.title, 'case-study') : 'case-study');
        caseStudyUrl = new URL(
          'work/' + encodeURIComponent(slug) + '.html',
          window.location.href
        ).href;
      }

      if (caseStudyUrl) {
        addLink(links, caseStudyUrl, 'Case study');
      }

      if (links.children.length) {
        article.appendChild(links);
      }

      node.appendChild(article);
    });

    return node;
  };

  var renderHistory = function (title, entries, kind) {
    if (!Array.isArray(entries) || !entries.length) {
      return null;
    }

    var node = section(title);
    var count = 0;

    entries.forEach(function (entry) {
      if (!entry || typeof entry !== 'object') {
        return;
      }

      var heading =
        kind === 'education'
          ? String(entry.degree || entry.title || '').trim()
          : kind === 'certifications'
            ? String(entry.name || entry.title || '').trim()
            : String(entry.title || entry.role || '').trim();
      var organization =
        kind === 'education'
          ? String(entry.institution || entry.school || '').trim()
          : kind === 'certifications'
            ? String(entry.issuer || entry.organization || '').trim()
            : String(entry.organization || entry.company || '').trim();
      var dates = String(
        kind === 'certifications'
          ? entry.date || entry.dates || ''
          : entry.dates || entry.date || ''
      ).trim();
      var details = String(entry.details || entry.summary || '').trim();

      if (!heading && !organization && !dates && !details) {
        return;
      }

      var article = make('article', 'resume-entry');
      count += 1;

      if (heading) {
        article.appendChild(make('h3', null, heading));
      }

      var metaParts = [organization, dates].filter(Boolean);

      if (metaParts.length) {
        article.appendChild(
          make('p', 'resume-entry__meta', metaParts.join(' · '))
        );
      }

      if (details) {
        article.appendChild(
          make('p', 'resume-entry__details', details)
        );
      }

      node.appendChild(article);
    });

    return count ? node : null;
  };

  var renderFocus = function (rows) {
    if (!rows.length) {
      return null;
    }

    var node = section('Focus');
    var columns = make('div', 'resume-columns');

    rows.forEach(function (row) {
      var items = Array.isArray(row.items) ? row.items : [];
      var text = items.length
        ? ''
        : String(row.text || '').trim();

      if (!items.length && !text) {
        return;
      }

      var group = make('div', 'resume-focus');
      group.appendChild(make('h3', null, row.label));

      if (items.length) {
        var list = make('ul', 'resume-list');

        items.forEach(function (item) {
          if (String(item || '').trim()) {
            list.appendChild(make('li', null, String(item).trim()));
          }
        });

        group.appendChild(list);
      } else {
        group.appendChild(make('p', null, text));
      }

      columns.appendChild(group);
    });

    if (!columns.children.length) {
      return null;
    }

    node.appendChild(columns);
    return node;
  };

  var renderToolkit = function (rows) {
    if (!rows.length) {
      return null;
    }

    var node = section('Toolkit');
    var list = make('dl', 'resume-skills');

    rows.forEach(function (row) {
      var values = Array.isArray(row.values)
        ? row.values
        : String(row.values || '').split(' · ');
      var cleanValues = values
        .map(function (value) {
          return String(value || '').trim();
        })
        .filter(Boolean);

      if (!cleanValues.length) {
        return;
      }

      var group = make('div', 'resume-skill-row');
      group.appendChild(make('dt', null, row.label));
      group.appendChild(make('dd', null, cleanValues.join(' · ')));
      list.appendChild(group);
    });

    if (!list.children.length) {
      return null;
    }

    node.appendChild(list);
    return node;
  };

  var renderPrinciples = function (items) {
    if (!items.length) {
      return null;
    }

    var node = section('Principles');
    var list = make('ul', 'resume-principles');

    items.forEach(function (item) {
      list.appendChild(make('li', null, item));
    });

    node.appendChild(list);
    return node;
  };

  var showError = function (message) {
    clear(container);
    container.appendChild(make('p', 'resume-loading', message));
  };

  var renderResume = function (raw) {
    var content = raw;
    var profile;
    var contact;
    var about;
    var focusRows;
    var toolkitRows;
    var resume = {};
    var portfolioUrl = '';
    var canonical = document.querySelector('link[rel="canonical"]');

    if (!content || typeof content !== 'object') {
      showError('The résumé could not be loaded.');
      return;
    }

    try {
      if (model && model.normalizeContent) {
        content = model.normalizeContent(content);
      }
    } catch (error) {
      // Render what was supplied if normalization is unavailable.
    }

    profile = content.profile || {};
    contact = getContact(content);
    about = getAboutBlocks(content);
    focusRows = getFocusRows(content);
    toolkitRows = getToolkitRows(content);
    resume =
      content.resume && typeof content.resume === 'object'
        ? content.resume
        : {};

    if (canonical && canonical.href) {
      try {
        portfolioUrl = new URL('./', canonical.href).href;
      } catch (error) {
        portfolioUrl = '';
      }
    }

    var name = profile.name || 'Julius E. Chandra';
    var role =
      profile.role ||
      (Array.isArray(profile.roleParts) ? profile.roleParts.join(' · ') : '');
    var summary =
      String(profile.lede || '').trim() ||
      about.paragraph ||
      String(profile.tagline || '').trim();

    clear(container);

    var head = make('header', 'resume-head');
    head.appendChild(make('p', 'resume-kicker', 'Résumé'));
    head.appendChild(make('h1', null, name));

    if (role) {
      head.appendChild(make('p', 'resume-role', role));
    }

    var meta = make('div', 'resume-meta');

    if (profile.status) {
      meta.appendChild(make('span', 'resume-status', profile.status));
    }

    var github = safeUrl(contact.github);

    if (github) {
      addLink(meta, github, contact.githubLabel || cleanUrl(github));
    }

    var email = looksLikeEmail(contact.email);

    if (email) {
      addLink(meta, 'mailto:' + email, email);
    }

    if (portfolioUrl) {
      addLink(meta, portfolioUrl, cleanUrl(portfolioUrl));
    }

    contact.links.forEach(function (link) {
      var url = safeUrl(link.url);

      if (url) {
        addLink(meta, url, String(link.label || link.value || cleanUrl(url)).trim());
      }
    });

    if (meta.children.length) {
      head.appendChild(meta);
    }

    container.appendChild(head);

    if (summary) {
      var summarySection = section('Summary');
      summarySection.appendChild(make('p', 'resume-summary', summary));
      container.appendChild(summarySection);
    }

    var experienceNode = renderHistory(
      'Experience',
      resume.experience,
      'experience'
    );

    if (experienceNode) {
      container.appendChild(experienceNode);
    }

    var projectsNode = renderProjects(content);

    if (projectsNode) {
      container.appendChild(projectsNode);
    }

    var educationNode = renderHistory(
      'Education',
      resume.education,
      'education'
    );

    if (educationNode) {
      container.appendChild(educationNode);
    }

    var certificationsNode = renderHistory(
      'Certifications',
      resume.certifications,
      'certifications'
    );

    if (certificationsNode) {
      container.appendChild(certificationsNode);
    }

    var focusNode = renderFocus(focusRows);

    if (focusNode) {
      container.appendChild(focusNode);
    }

    var toolkitNode = renderToolkit(toolkitRows);

    if (toolkitNode) {
      container.appendChild(toolkitNode);
    }

    var principlesNode = renderPrinciples(about.principles);

    if (principlesNode) {
      container.appendChild(principlesNode);
    }

    var footer = make('footer', 'resume-footer');
    footer.appendChild(make('span', null, name + ' · Résumé'));
    footer.appendChild(
      make(
        'span',
        null,
        portfolioUrl ? 'Portfolio: ' + cleanUrl(portfolioUrl) : 'Portfolio'
      )
    );
    container.appendChild(footer);

    document.title = 'Résumé — ' + name;

    if (printButton) {
      printButton.disabled = false;
    }

    if (toolbarActions) {
      var existingPdf = toolbarActions.querySelector('[data-resume-pdf]');

      if (existingPdf) {
        existingPdf.remove();
      }

      var resumeUrl = safeUrl(profile.resumeUrl, [
        'http:',
        'https:',
        'file:'
      ]);

      if (resumeUrl) {
        var pdf = make('a', null, 'Download PDF');
        pdf.href = resumeUrl;
        pdf.target = '_blank';
        pdf.rel = 'noreferrer noopener';
        pdf.setAttribute('data-resume-pdf', '');
        toolbarActions.insertBefore(pdf, printButton || null);
      }
    }
  };

  if (printButton) {
    printButton.addEventListener('click', function () {
      window.print();
    });
  }

  if (window.__PORTFOLIO_CONTENT__) {
    renderResume(window.__PORTFOLIO_CONTENT__);
    return;
  }

  if (!contentUrl) {
    showError('The résumé could not be loaded.');
    return;
  }

  fetch(contentUrl, { cache: 'no-cache' })
    .then(function (response) {
      if (!response.ok) {
        throw new Error('Content request failed');
      }

      return response.json();
    })
    .then(renderResume)
    .catch(function () {
      showError('The résumé could not be loaded right now. Please try again shortly.');
    });
})();
