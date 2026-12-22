'use strict';

/*
 * Generate static, shareable case-study pages at work/<slug>.html.
 * Only projects with actual case-study content receive a page.
 */

const fs = require('fs');
const path = require('path');

const DEFAULT_SITE_URL = 'https://juliusechndr.github.io/juliusechndr/';

function escapeHtml(value) {
  return String(value === undefined || value === null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeXml(value) {
  return escapeHtml(value).replace(/&#39;/g, '&apos;');
}

function slugify(value, fallback) {
  const slug = String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || fallback || 'section';
}

function safeUrl(value) {
  const raw = String(value || '').trim();

  if (!raw) {
    return '';
  }

  if (/^(?:https?:\/\/|mailto:)/i.test(raw)) {
    return raw;
  }

  if (/^(?:javascript|data|vbscript|file):/i.test(raw)) {
    return '';
  }

  if (/^[a-z][a-z0-9+.-]*:/i.test(raw)) {
    return '';
  }

  if (/^\/\//.test(raw)) {
    return '';
  }

  return raw;
}

function resolveMedia(value) {
  const url = safeUrl(value);

  if (!url) {
    return '';
  }

  if (/^https?:\/\//i.test(url) || url.charAt(0) === '#') {
    return url;
  }

  if (/^\.\.\//.test(url)) {
    return url;
  }

  return '../' + url.replace(/^\.?\//, '');
}

function resolveSocialImage(value, siteUrl) {
  const raw = String(value || '').trim();

  if (!raw) {
    return siteUrl + 'assets/og-image.png';
  }

  if (/^https?:\/\//i.test(raw)) {
    return raw;
  }

  if (/^\/\//.test(raw)) {
    return 'https:' + raw;
  }

  if (/^[a-z][a-z0-9+.-]*:/i.test(raw)) {
    return siteUrl + 'assets/og-image.png';
  }

  return siteUrl + raw.replace(/^\/+/, '');
}

function hasMeaningfulValue(value) {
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
    return Object.keys(value).some(
      (key) =>
        key !== 'type' && key !== 'id' && hasMeaningfulValue(value[key])
    );
  }

  return false;
}

function hasCaseStudyContent(item) {
  const study = item && item.caseStudy;

  if (
    !study ||
    typeof study !== 'object' ||
    !Array.isArray(study.sections)
  ) {
    return false;
  }

  return study.sections.some(
    (section) =>
      section &&
      Array.isArray(section.blocks) &&
      section.blocks.some(
        (block) => Boolean(block) && hasMeaningfulValue(block)
      )
  );
}

function workItems(content) {
  const items = [];

  if (!content || !Array.isArray(content.modules)) {
    return items;
  }

  content.modules.forEach((module) => {
    if (!module || !Array.isArray(module.blocks)) {
      return;
    }

    module.blocks.forEach((block) => {
      if (!block || block.type !== 'workList' || !Array.isArray(block.items)) {
        return;
      }

      block.items.forEach((item) => {
        if (item && typeof item === 'object') {
          items.push(item);
        }
      });
    });
  });

  return items;
}

function hostOf(value) {
  try {
    return new URL(value, 'https://example.invalid/').hostname.replace(
      /^www\./i,
      ''
    );
  } catch (error) {
    return '';
  }
}

function mediaCaption(block) {
  return block.caption
    ? '<figcaption class="content-media__caption">' +
        escapeHtml(block.caption) +
        '</figcaption>'
    : '';
}

function externalAttrs(url) {
  return /^https?:\/\//i.test(url)
    ? ' target="_blank" rel="noreferrer noopener"'
    : '';
}

function renderBlock(block) {
  if (!block || typeof block !== 'object') {
    return '';
  }

  const type = block.type === 'text' ? 'paragraph' : block.type;

  if (type === 'paragraph') {
    const text = String(block.text || '').trim();
    return text ? '<p>' + escapeHtml(text) + '</p>' : '';
  }

  if (type === 'heading') {
    const text = String(block.text || '').trim();
    return text ? '<h3>' + escapeHtml(text) + '</h3>' : '';
  }

  if (type === 'bullets') {
    const items = (Array.isArray(block.items) ? block.items : [])
      .map((item) => String(item || '').trim())
      .filter(Boolean);

    if (!items.length) {
      return '';
    }

    return (
      '<ul>' +
      items.map((item) => '<li>' + escapeHtml(item) + '</li>').join('') +
      '</ul>'
    );
  }

  if (type === 'quote') {
    const text = String(block.text || '').trim();
    const cite = String(block.cite || '').trim();

    if (!text && !cite) {
      return '';
    }

    return (
      '<blockquote><p>' +
      escapeHtml(text) +
      '</p>' +
      (cite ? '<footer>' + escapeHtml(cite) + '</footer>' : '') +
      '</blockquote>'
    );
  }

  if (type === 'callout') {
    const text = String(block.text || '').trim();
    return text
      ? '<div class="callout"><p>' + escapeHtml(text) + '</p></div>'
      : '';
  }

  if (type === 'divider') {
    return '<hr>';
  }

  if (type === 'image') {
    const src = resolveMedia(block.src);

    if (!src) {
      return '';
    }

    return (
      '<figure class="content-media content-media--image">' +
      '<img class="content-media__image" src="' +
      escapeHtml(src) +
      '" alt="' +
      escapeHtml(block.alt || '') +
      '" loading="lazy" decoding="async" referrerpolicy="no-referrer">' +
      mediaCaption(block) +
      '</figure>'
    );
  }

  if (type === 'video') {
    const url = safeUrl(block.url);

    if (!url) {
      return '';
    }

    const isFile = /\.(?:mp4|webm|ogv|ogg|mov|m4v)(?:[?#]|$)/i.test(url);
    const title = block.title || 'Video';

    if (isFile) {
      const src = resolveMedia(url);
      const poster = resolveMedia(block.thumbnail);

      return (
        '<figure class="content-media content-media--video">' +
        '<video class="content-media__video" controls preload="metadata" playsinline src="' +
        escapeHtml(src) +
        '"' +
        (poster ? ' poster="' + escapeHtml(poster) + '"' : '') +
        '></video>' +
        '<p class="content-media__title">' +
        escapeHtml(title) +
        '</p>' +
        mediaCaption(block) +
        '</figure>'
      );
    }

    const thumbnail = resolveMedia(block.thumbnail);

    return (
      '<figure class="content-media content-media--video">' +
      '<a class="content-media__poster" href="' +
      escapeHtml(url) +
      '" target="_blank" rel="noreferrer noopener">' +
      (thumbnail
        ? '<img class="content-media__thumbnail" src="' +
          escapeHtml(thumbnail) +
          '" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">'
        : '') +
      '<span class="content-media__play" aria-hidden="true">&#9654;</span></a>' +
      '<p class="content-media__title">' +
      escapeHtml(title) +
      '</p>' +
      mediaCaption(block) +
      '</figure>'
    );
  }

  if (type === 'audio') {
    const url = safeUrl(block.url);

    if (!url) {
      return '';
    }

    const isFile = /\.(?:mp3|m4a|aac|ogg|oga|wav|flac|opus)(?:[?#]|$)/i.test(
      url
    );

    return (
      '<figure class="content-media content-media--audio">' +
      (block.title
        ? '<p class="content-media__title">' +
          escapeHtml(block.title) +
          '</p>'
        : '') +
      (isFile
        ? '<audio class="content-media__audio" controls preload="metadata" src="' +
          escapeHtml(resolveMedia(url)) +
          '"></audio>'
        : '<a class="content-media__link" href="' +
          escapeHtml(url) +
          '" target="_blank" rel="noreferrer noopener">open audio &#8599;</a>') +
      mediaCaption(block) +
      '</figure>'
    );
  }

  if (type === 'link') {
    const url = safeUrl(block.url);

    if (!url) {
      return '';
    }

    const thumbnail = resolveMedia(block.thumbnail);
    const host = /^https?:\/\//i.test(url) ? hostOf(url) : '';

    return (
      '<figure class="content-link-wrap"><a class="content-link" href="' +
      escapeHtml(url) +
      '" target="_blank" rel="noreferrer noopener">' +
      (thumbnail
        ? '<img class="content-link__thumb" src="' +
          escapeHtml(thumbnail) +
          '" alt="" loading="lazy" referrerpolicy="no-referrer">'
        : '') +
      '<span class="content-link__body">' +
      '<span class="content-link__title">' +
      escapeHtml(block.title || url) +
      '</span>' +
      (block.description
        ? '<span class="content-link__desc">' +
          escapeHtml(block.description) +
          '</span>'
        : '') +
      (host
        ? '<span class="content-link__host">' + escapeHtml(host) + '</span>'
        : '') +
      '</span></a></figure>'
    );
  }

  if (type === 'note') {
    const text = String(block.text || '').trim();
    return text
      ? '<p class="tool-line tool-line--note"><span class="tilde" aria-hidden="true">~</span> ' +
          escapeHtml(text) +
          '</p>'
      : '';
  }

  if (type === 'principles') {
    const items = (Array.isArray(block.items) ? block.items : [])
      .map((item) => String(item || '').trim())
      .filter(Boolean);
    let text = items.join(' · ');

    if (text && !/[.!?]$/.test(text)) {
      text += '.';
    }

    return text
      ? '<p class="principles-line"><span class="prompt-mark" aria-hidden="true">&gt;</span><span> ' +
          escapeHtml(text) +
          '</span></p>'
      : '';
  }

  if (type === 'linkLine') {
    const url = safeUrl(block.url);
    const label = String(block.label || '').trim();

    if (!url || !label) {
      return '';
    }

    return (
      '<p class="tool-line"><span class="arrow" aria-hidden="true">&rarr;</span><a href="' +
      escapeHtml(url) +
      '"' +
      externalAttrs(url) +
      '>' +
      escapeHtml(label) +
      '</a>' +
      (block.note
        ? ' <span class="muted">' + escapeHtml(block.note) + '</span>'
        : '') +
      '</p>'
    );
  }

  return '';
}

function renderSections(study) {
  const sections = Array.isArray(study.sections) ? study.sections : [];
  const usedIds = new Set();

  const sectionList = sections.map((section, index) => {
    const title = (section && section.title) || 'Section ' + (index + 1);
    let id = slugify(
      (section && section.id) || title,
      'section-' + (index + 1)
    );
    const base = id;
    let suffix = 2;

    while (usedIds.has(id)) {
      id = base + '-' + suffix;
      suffix += 1;
    }

    usedIds.add(id);
    return { section, title, id };
  });

  const toc = sectionList.length
    ? '<div class="doc-toc"><span class="doc-toc__label">~ contents</span>' +
      sectionList
        .map(
          (entry) =>
            '<a href="#' +
            escapeHtml(entry.id) +
            '">' +
            escapeHtml(entry.title) +
            '</a>'
        )
        .join('') +
      '</div>'
    : '';

  const body = sectionList
    .map((entry) => {
      const section = entry.section || {};
      const blocks = Array.isArray(section.blocks) ? section.blocks : [];
      const renderedBlocks = blocks
        .map((block) => {
          const content = renderBlock(block);

          if (!content) {
            return '';
          }

          const type =
            block && block.type === 'text' ? 'paragraph' : block.type;
          return (
            '<div class="content-block content-block--' +
            escapeHtml(type || '') +
            '">' +
            content +
            '</div>'
          );
        })
        .filter(Boolean)
        .join('');
      const blocksHtml =
        '<div class="content-blocks">' + renderedBlocks + '</div>';

      return (
        '<section class="chapter" id="' +
        escapeHtml(entry.id) +
        '"><h2>' +
        escapeHtml(entry.title) +
        '</h2>' +
        blocksHtml +
        '</section>'
      );
    })
    .join('');

  return { toc, body };
}

function renderCaseStudy(item, content, options) {
  const study = item.caseStudy;
  const profile = content.profile || {};
  const profileName = profile.name || 'Julius E. Chandra';
  const title = item.title || 'Case study';
  const summary = study.summary || item.summary || '';
  const description =
    summary || 'A case study from ' + profileName + "'s portfolio.";
  const slug = item.slug;
  const pageUrl = options.siteUrl + 'work/' + encodeURIComponent(slug) + '.html';
  const ogImage = resolveSocialImage(
    item.cover && item.cover.src,
    options.siteUrl
  );
  const ogImageAlt =
    (item.cover && item.cover.alt) || title + ' cover image';
  const { toc, body } = renderSections(study);

  const metaRows = [
    ['role', study.role],
    ['timeline', study.timeline],
    ['stack', study.stack],
    ['status', study.status || item.status]
  ]
    .map(
      ([label, value]) =>
        '<div><dt>' +
        escapeHtml(label) +
        '</dt><dd>' +
        escapeHtml(value || '-') +
        '</dd></div>'
    )
    .join('');

  const coverSrc = item.cover && resolveMedia(item.cover.src);
  const cover = coverSrc
    ? '<figure class="doc-cover"><img class="doc-cover__image" src="' +
      escapeHtml(coverSrc) +
      '" alt="' +
      escapeHtml((item.cover && item.cover.alt) || '') +
      '" loading="lazy" decoding="async" referrerpolicy="no-referrer">' +
      (item.cover.caption
        ? '<figcaption>' + escapeHtml(item.cover.caption) + '</figcaption>'
        : '') +
      '</figure>'
    : '';

  const links = (Array.isArray(study.links) ? study.links : [])
    .map((link) => {
      if (!link || !link.url) {
        return '';
      }

      const url = safeUrl(link.url);

      if (!url) {
        return '';
      }

      return (
        '<span class="arrow" aria-hidden="true">&rarr;</span><a href="' +
        escapeHtml(url) +
        '"' +
        externalAttrs(url) +
        '>' +
        escapeHtml(link.label || link.url) +
        '</a>'
      );
    })
    .filter(Boolean)
    .join('');

  const linksLine = links ? '<p class="tool-line">' + links + '</p>' : '';
  const year = new Date().getFullYear();

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">

  <title>${escapeHtml(title)} - ${escapeHtml(profileName)}</title>
  <meta name="description" content="${escapeHtml(description)}">
  <meta name="author" content="${escapeHtml(profileName)}">
  <meta name="robots" content="index, follow, noai, noimageai">
  <link rel="canonical" href="${escapeHtml(pageUrl)}">

  <meta property="og:type" content="article">
  <meta property="og:title" content="${escapeHtml(title)} - ${escapeHtml(profileName)}">
  <meta property="og:description" content="${escapeHtml(description)}">
  <meta property="og:url" content="${escapeHtml(pageUrl)}">
  <meta property="og:image" content="${escapeHtml(ogImage)}">
  <meta property="og:image:alt" content="${escapeHtml(ogImageAlt)}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${escapeHtml(title)} - ${escapeHtml(profileName)}">
  <meta name="twitter:description" content="${escapeHtml(description)}">
  <meta name="twitter:image" content="${escapeHtml(ogImage)}">

  <meta name="theme-color" content="#012456" media="(prefers-color-scheme: light)">
  <meta name="theme-color" content="#060a08" media="(prefers-color-scheme: dark)">
  <meta name="color-scheme" content="dark">

  <link rel="icon" href="../assets/favicon-powershell.svg" type="image/svg+xml">
  <link rel="icon" href="../assets/favicon-terminal.svg" type="image/svg+xml" media="(prefers-color-scheme: dark)">
  <link rel="apple-touch-icon" href="../assets/apple-touch-icon.png">

  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600;700&display=swap" rel="stylesheet">

  <script>
    (function () {
      document.documentElement.classList.add('js');
      try {
        var theme = window.localStorage.getItem('jcTheme');
        if (theme === 'terminal' || theme === 'powershell') {
          document.documentElement.dataset.theme = theme;
        }
      } catch (error) {}
    })();
  </script>

  <link rel="stylesheet" href="../styles.css">
</head>
<body class="static-doc-page">
  <a class="skip-link" href="#terminal-main">Skip to content</a>
  <div class="static-doc-shell">
    <header class="static-topbar">
      <a href="../index.html#work">&larr; selected work</a>
      <span class="static-topbar__path">~/julius/work/${escapeHtml(slug)}</span>
      <a href="../resume.html">r&eacute;sum&eacute; &#8599;</a>
    </header>

    <main class="static-doc" id="terminal-main">
      <article class="doc">
        <header class="doc-head">
          <h1>${escapeHtml(title)}</h1>
          ${summary ? `<p class="doc-head__summary">${escapeHtml(summary)}</p>` : ''}
          ${cover}
          <dl class="doc-meta">${metaRows}</dl>
          ${linksLine}
          ${toc}
        </header>
        ${body}
        <nav class="doc-nav" aria-label="Case study navigation">
          <a href="../index.html#work">&larr; back to selected work</a>
          <a href="../index.html#contact">discuss this project &rarr;</a>
        </nav>
      </article>
      <p class="static-doc-footer">&copy; ${year} ${escapeHtml(profileName)}. All rights reserved.</p>
    </main>
  </div>
</body>
</html>
`;
}

function buildCaseStudyPages(content, outDir, options) {
  const opts = options || {};
  const siteUrl = String(opts.siteUrl || process.env.SITE_URL || DEFAULT_SITE_URL)
    .replace(/\/+$/, '') + '/';
  const items = workItems(content).filter(
    (item) => item.slug && hasCaseStudyContent(item)
  );
  const usedSlugs = new Set();
  const pages = [];

  items.forEach((item) => {
    const slug = String(item.slug || '');

    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
      throw new Error('Case study slug is invalid: ' + slug);
    }

    if (usedSlugs.has(slug)) {
      throw new Error('Duplicate case study slug: ' + slug);
    }

    usedSlugs.add(slug);
    const file = path.join(outDir, 'work', slug + '.html');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(
      file,
      renderCaseStudy(item, content, { siteUrl }),
      'utf8'
    );
    pages.push({
      slug,
      title: item.title || 'Case study',
      url: siteUrl + 'work/' + encodeURIComponent(slug) + '.html'
    });
  });

  if (pages.length) {
    const sitemapFile = path.join(outDir, 'sitemap.xml');

    if (fs.existsSync(sitemapFile)) {
      let sitemap = fs.readFileSync(sitemapFile, 'utf8');
      sitemap = sitemap.replace(
        /\n?<!-- case-studies:start -->[\s\S]*?<!-- case-studies:end -->\n?/g,
        '\n'
      );
      const block =
        '\n  <!-- case-studies:start -->\n' +
        pages
          .map(
            (page) =>
              '  <url><loc>' +
              escapeXml(page.url) +
              '</loc><changefreq>monthly</changefreq><priority>0.8</priority></url>'
          )
          .join('\n') +
        '\n  <!-- case-studies:end -->\n';

      if (sitemap.includes('</urlset>')) {
        sitemap = sitemap.replace('</urlset>', block + '</urlset>');
      } else {
        sitemap += block;
      }

      fs.writeFileSync(sitemapFile, sitemap, 'utf8');
    }
  }

  return pages;
}

module.exports = {
  buildCaseStudyPages,
  hasCaseStudyContent,
  renderCaseStudy
};
