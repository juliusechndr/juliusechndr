(function () {
  'use strict';

  var SECTION_KEYS = ['work', 'focus', 'toolkit', 'about', 'contact'];

  var slugify = function (value, fallback) {
    var slug = String(value || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    return slug || fallback || 'section';
  };

  var uniqueId = function (base, used) {
    var id = slugify(base, 'section');
    var suffix = 2;

    while (used[id]) {
      id = slugify(base, 'section') + '-' + suffix;
      suffix += 1;
    }

    used[id] = true;
    return id;
  };

  var paragraphBlocks = function (paragraphs) {
    return (Array.isArray(paragraphs) ? paragraphs : []).map(function (
      text
    ) {
      return { type: 'paragraph', text: text || '' };
    });
  };

  var normalizeCaseStudySection = function (section) {
    if (!section || typeof section !== 'object') {
      return;
    }

    var blocks = Array.isArray(section.blocks)
      ? section.blocks
      : [];

    if (Array.isArray(section.paragraphs)) {
      blocks = paragraphBlocks(section.paragraphs).concat(blocks);
      delete section.paragraphs;
    }

    if (Array.isArray(section.bullets)) {
      if (section.bullets.length) {
        blocks.push({ type: 'bullets', items: section.bullets });
      }
      delete section.bullets;
    }

    if (typeof section.callout !== 'undefined') {
      if (section.callout) {
        blocks.push({ type: 'callout', text: section.callout });
      }
      delete section.callout;
    }

    section.blocks = blocks;
  };

  var normalizeCaseStudy = function (study) {
    if (!study || typeof study !== 'object') {
      return;
    }

    if (Array.isArray(study.sections)) {
      study.sections.forEach(function (section) {
        normalizeCaseStudySection(section);

        if (section && !section.id) {
          section.id = slugify(section.title, 'section');
        }

        if (section && !section.title) {
          section.title = 'Section';
        }
      });
    }
  };

  var normalizeModule = function (module, index, usedIds) {
    var id = uniqueId(module.id || module.title, usedIds);
    module.id = id;

    if (!module.title || !String(module.title).trim()) {
      module.title = 'Section';
    }

    if (typeof module.lede !== 'string') {
      module.lede = '';
    }

    module.hidden = module.hidden === true;

    if (!Array.isArray(module.blocks)) {
      module.blocks = [];
    }

    module.blocks.forEach(function (block) {
      if (!block || typeof block !== 'object') {
        return;
      }

      if (block.type === 'workList') {
        if (!Array.isArray(block.items)) {
          block.items = [];
        }

        block.items.forEach(function (item) {
          if (item && item.caseStudy) {
            normalizeCaseStudy(item.caseStudy);
          }
        });
      } else if (block.type === 'focusList') {
        if (!Array.isArray(block.rows)) {
          block.rows = [];
        }
      } else if (block.type === 'toolkitList') {
        if (!Array.isArray(block.rows)) {
          block.rows = [];
        }
      } else if (block.type === 'contactCard') {
        if (!Array.isArray(block.links)) {
          block.links = [];
        }
      } else if (block.type === 'principles') {
        if (!Array.isArray(block.items)) {
          block.items = [];
        }
      } else if (block.type === 'bullets') {
        if (!Array.isArray(block.items)) {
          block.items = [];
        }
      }
    });
  };

  var normalizeModules = function (content) {
    if (!Array.isArray(content.modules)) {
      content.modules = [];
    }

    var used = {};
    content.modules = content.modules.filter(function (module) {
      return module && typeof module === 'object';
    });

    content.modules.forEach(function (module, index) {
      normalizeModule(module, index, used);
    });

    return content;
  };

  var migrateLegacy = function (content) {
    var sections = content.sections && typeof content.sections === 'object'
      ? content.sections
      : {};
    var order = Array.isArray(content.sectionOrder)
      ? content.sectionOrder.slice()
      : [];
    var hidden = Array.isArray(content.hiddenSections)
      ? content.hiddenSections
      : [];
    var custom = Array.isArray(content.customSections)
      ? content.customSections
      : [];
    var modules = [];
    var byId = {};
    var contact = content.contact && typeof content.contact === 'object'
      ? content.contact
      : {};
    var notes = content.notes && typeof content.notes === 'object'
      ? content.notes
      : {};

    var addModule = function (id, title, lede, blocks) {
      var index = modules.length;
      var module = {
        id: id,
        title: title || 'Section',
        lede: lede || '',
        hidden: hidden.indexOf(id) !== -1,
        blocks: blocks || []
      };
      modules.push(module);
      byId[id] = module;
      return index;
    };

    SECTION_KEYS.forEach(function (key) {
      if (!sections[key]) {
        return;
      }

      var section = sections[key];
      var blocks = [];

      if (key === 'work') {
        blocks.push({
          type: 'workList',
          items: Array.isArray(content.work) ? content.work : []
        });

        if (contact.github) {
          blocks.push({
            type: 'linkLine',
            label: contact.githubLabel || contact.github,
            url: contact.github,
            note: 'code and experiments'
          });
        }
      } else if (key === 'focus') {
        blocks.push({
          type: 'focusList',
          rows: Array.isArray(content.focus) ? content.focus : []
        });

        if (notes.focus) {
          blocks.push({ type: 'note', text: notes.focus });
        }
      } else if (key === 'toolkit') {
        blocks.push({
          type: 'toolkitList',
          rows: Array.isArray(content.toolkit) ? content.toolkit : []
        });
      } else if (key === 'about') {
        var about = content.about || {};
        paragraphBlocks(about.paragraphs).forEach(function (block) {
          blocks.push(block);
        });
        blocks.push({
          type: 'principles',
          items: Array.isArray(about.principles)
            ? about.principles
            : []
        });
      } else if (key === 'contact') {
        blocks.push({
          type: 'contactCard',
          email: contact.email || '',
          github: contact.github || '',
          githubLabel: contact.githubLabel || '',
          status: contact.status || '',
          links: Array.isArray(contact.links) ? contact.links : []
        });
      }

      addModule(
        key,
        (section && section.title) || key,
        (section && section.lede) || '',
        blocks
      );
    });

    custom.forEach(function (section) {
      if (!section || typeof section !== 'object') {
        return;
      }

      var id = slugify(section.id || section.title, 'section');
      var target = addModule(
        id,
        section.title || 'Section',
        section.lede || '',
        Array.isArray(section.blocks) ? section.blocks : []
      );
      modules[target].hidden = section.hidden === true || hidden.indexOf(id) !== -1;
    });

    var ordered = [];
    var seen = {};

    order.forEach(function (id) {
      if (byId[id] && !seen[id]) {
        seen[id] = true;
        ordered.push(byId[id]);
      }
    });

    modules.forEach(function (module) {
      if (!seen[module.id]) {
        seen[module.id] = true;
        ordered.push(module);
      }
    });

    content.modules = ordered;
    delete content.sections;
    delete content.sectionOrder;
    delete content.hiddenSections;
    delete content.work;
    delete content.focus;
    delete content.toolkit;
    delete content.about;
    delete content.contact;
    delete content.customSections;

    if (content.notes && typeof content.notes === 'object') {
      delete content.notes.focus;
    }

    content.schemaVersion = 2;

    content.modules.forEach(function (module) {
      module.blocks.forEach(function (block) {
        if (block && block.type === 'workList' && Array.isArray(block.items)) {
          block.items.forEach(function (item) {
            if (item && item.caseStudy) {
              normalizeCaseStudy(item.caseStudy);
            }
          });
        }
      });
    });

    return content;
  };

  var normalizeContent = function (content) {
    if (!content || typeof content !== 'object') {
      return content;
    }

    if (!Array.isArray(content.modules)) {
      migrateLegacy(content);
    }

    normalizeModules(content);
    content.schemaVersion = 2;

    return content;
  };

  var moduleList = function (content) {
    if (!content || !Array.isArray(content.modules)) {
      return [];
    }

    return content.modules.map(function (module, index) {
      return {
        module: module,
        index: index,
        id: module.id,
        title: module.title || 'Section',
        lede: module.lede || '',
        hidden: module.hidden === true
      };
    });
  };

  var blockPath = function (moduleIndex, blockIndex) {
    return 'modules.' + moduleIndex + '.blocks.' + blockIndex;
  };

  var itemPath = function (moduleIndex, blockIndex, itemIndex) {
    return blockPath(moduleIndex, blockIndex) + '.items.' + itemIndex;
  };

  var workLists = function (content) {
    var lists = [];

    moduleList(content).forEach(function (entry) {
      entry.module.blocks.forEach(function (block, blockIndex) {
        if (block && block.type === 'workList') {
          lists.push({
            module: entry.module,
            moduleIndex: entry.index,
            block: block,
            blockIndex: blockIndex,
            path: blockPath(entry.index, blockIndex),
            items: Array.isArray(block.items) ? block.items : []
          });
        }
      });
    });

    return lists;
  };

  var workItems = function (content) {
    var items = [];

    workLists(content).forEach(function (list) {
      list.items.forEach(function (item, index) {
        items.push({
          item: item,
          list: list,
          listPath: list.path,
          path: itemPath(list.moduleIndex, list.blockIndex, index),
          index: index
        });
      });
    });

    return items;
  };

  var focusRows = function (content) {
    var rows = [];

    moduleList(content).forEach(function (entry) {
      entry.module.blocks.forEach(function (block, blockIndex) {
        if (!block || block.type !== 'focusList') {
          return;
        }

        (Array.isArray(block.rows) ? block.rows : []).forEach(function (
          row,
          index
        ) {
          rows.push({
            row: row,
            block: block,
            module: entry.module,
            moduleIndex: entry.index,
            blockIndex: blockIndex,
            blockPath: blockPath(entry.index, blockIndex),
            index: index,
            path:
              blockPath(entry.index, blockIndex) +
              '.rows.' +
              index
          });
        });
      });
    });

    return rows;
  };

  var findWorkItem = function (content, requested) {
    var requestedSlug = String(requested || '');
    var found = null;

    workItems(content).forEach(function (entry) {
      if (!found) {
        var item = entry.item;

        if (
          item &&
          ((item.slug && item.slug === requestedSlug) ||
            slugify(item.title, '') === requestedSlug)
        ) {
          found = entry;
        }
      }
    });

    return found;
  };

  window.portfolioModel = {
    normalizeContent: normalizeContent,
    moduleList: moduleList,
    blockPath: blockPath,
    itemPath: itemPath,
    workLists: workLists,
    workItems: workItems,
    focusRows: focusRows,
    findWorkItem: findWorkItem,
    slugify: slugify
  };
})();
