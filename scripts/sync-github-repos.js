'use strict';

/*
 * Import public GitHub repositories into the Selected work list.
 *
 * - Adds missing repositories and refreshes only githubMeta (language,
 *   pushedAt) on linked entries; manual fields are never modified.
 * - Excludes the portfolio repository and any repository carrying the
 *   "portfolio-hidden" topic. Add names to EXCLUDED_REPOS to hide more.
 * - Run with --dry-run to preview additions without writing content.json.
 */

const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const contentFile = path.join(root, 'content.json');
const currentRepository = String(process.env.GITHUB_REPOSITORY || '').trim();
const owner = String(
  process.env.GITHUB_OWNER ||
    (currentRepository ? currentRepository.split('/')[0] : '') ||
    'juliusechndr'
).trim();
const apiRoot = String(
  process.env.GITHUB_API_URL || 'https://api.github.com'
).replace(/\/+$/, '');
const token = String(process.env.GITHUB_TOKEN || '').trim();
const args = new Set(process.argv.slice(2));
const dryRun = args.has('--dry-run');
const strict = args.has('--strict');
const EXCLUDED_REPOS = ['juliusechndr'];
const HIDDEN_TOPIC = 'portfolio-hidden';

const excludedNames = new Set(
  EXCLUDED_REPOS.map((name) => String(name).toLowerCase())
);

if (currentRepository.indexOf('/') !== -1) {
  excludedNames.add(currentRepository.split('/')[1].toLowerCase());
}

function slugify(value, fallback) {
  const slug = String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || fallback || 'repo';
}

function humanizeTitle(name) {
  const cleaned = String(name || '')
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) {
    return String(name || 'Untitled repository');
  }

  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

function normalizeRepoUrl(value) {
  const raw = String(value || '').trim();

  if (!raw) {
    return '';
  }

  try {
    const url = new URL(raw);
    return (url.hostname + url.pathname)
      .replace(/\/+$/g, '')
      .replace(/\.git$/i, '')
      .toLowerCase();
  } catch (error) {
    return raw.replace(/\/+$/g, '').replace(/\.git$/i, '').toLowerCase();
  }
}

function findWorkList(content) {
  if (!content || !Array.isArray(content.modules)) {
    return null;
  }

  for (const module of content.modules) {
    if (!module || !Array.isArray(module.blocks)) {
      continue;
    }

    for (const block of module.blocks) {
      if (block && block.type === 'workList') {
        if (!Array.isArray(block.items)) {
          block.items = [];
        }
        return block;
      }
    }
  }

  return null;
}

function matchesExisting(item, repo) {
  if (!item || typeof item !== 'object') {
    return false;
  }

  const fullName = String(repo.full_name || '').toLowerCase();
  const repoUrl = normalizeRepoUrl(repo.html_url);
  const tracked = item.githubRepo;

  if (tracked && typeof tracked === 'object') {
    if (Number(tracked.id) === Number(repo.id)) {
      return true;
    }

    if (String(tracked.fullName || '').toLowerCase() === fullName) {
      return true;
    }
  }

  if (item.repoUrl && normalizeRepoUrl(item.repoUrl) === repoUrl) {
    return true;
  }

  if (
    !tracked &&
    !item.repoUrl &&
    item.slug &&
    String(item.slug) === slugify(repo.name, 'repo')
  ) {
    return true;
  }

  return false;
}

function isCandidate(repo) {
  if (!repo || repo.private || repo.fork) {
    return false;
  }

  const name = String(repo.name || '').toLowerCase();

  if (!name || excludedNames.has(name)) {
    return false;
  }

  const topics = Array.isArray(repo.topics)
    ? repo.topics.map((topic) => String(topic).toLowerCase())
    : [];

  return topics.indexOf(HIDDEN_TOPIC) === -1;
}

async function fetchPublicRepos() {
  const repos = [];
  let url =
    apiRoot +
    '/users/' +
    encodeURIComponent(owner) +
    '/repos?type=owner&sort=updated&per_page=100&page=1';

  while (url) {
    const headers = {
      Accept: 'application/vnd.github+json',
      'User-Agent': 'juliusechndr-portfolio-sync'
    };

    if (token) {
      headers.Authorization = 'Bearer ' + token;
    }

    const response = await fetch(url, { headers });

    if (!response.ok) {
      throw new Error(
        'GitHub API returned ' + response.status + ' ' + response.statusText
      );
    }

    const page = await response.json();

    if (!Array.isArray(page)) {
      throw new Error('GitHub API returned an unexpected response.');
    }

    repos.push(...page);

    const link = response.headers.get('link') || '';
    const next = link
      .split(',')
      .map((part) => part.trim())
      .find((part) => /rel="next"/.test(part));
    url = next ? (next.match(/<([^>]+)>/) || [])[1] || null : null;
  }

  return repos;
}

function repoMeta(repo) {
  return {
    language: String(repo.language || '').trim(),
    pushedAt: String(repo.pushed_at || '').trim()
  };
}

function makeItem(repo, slug) {
  const description = String(repo.description || '')
    .replace(/\s+/g, ' ')
    .trim();

  return {
    slug,
    title: humanizeTitle(repo.name),
    summary: description || 'A public repository on GitHub.',
    repoUrl: repo.html_url || 'https://github.com/' + owner + '/' + repo.name,
    githubRepo: {
      id: repo.id,
      fullName: repo.full_name || owner + '/' + repo.name
    },
    githubMeta: repoMeta(repo)
  };
}

async function main() {
  let content;

  try {
    content = JSON.parse(fs.readFileSync(contentFile, 'utf8'));
  } catch (error) {
    throw new Error('content.json is not valid JSON: ' + error.message);
  }

  const workList = findWorkList(content);

  if (!workList) {
    console.log('GitHub sync skipped: no workList block found in content.json.');
    return;
  }

  let repos;

  try {
    repos = await fetchPublicRepos();
  } catch (error) {
    console.warn('GitHub sync skipped: ' + error.message);

    if (strict) {
      process.exitCode = 1;
    }

    return;
  }

  const candidates = repos
    .filter(isCandidate)
    .sort((first, second) => {
      const firstPushed = Date.parse(first.pushed_at || '') || 0;
      const secondPushed = Date.parse(second.pushed_at || '') || 0;

      return (
        secondPushed - firstPushed ||
        String(first.full_name || '').localeCompare(String(second.full_name || ''))
      );
    });

  const metadataUpdated = [];

  workList.items.forEach((item) => {
    if (!item || !item.githubRepo || typeof item.githubRepo !== 'object') {
      return;
    }

    const tracked = item.githubRepo;
    const repo = repos.find((candidate) => {
      if (!candidate) {
        return false;
      }

      if (
        tracked.id !== undefined &&
        tracked.id !== null &&
        Number(candidate.id) === Number(tracked.id)
      ) {
        return true;
      }

      return (
        Boolean(tracked.fullName) &&
        String(candidate.full_name || '').toLowerCase() ===
          String(tracked.fullName).toLowerCase()
      );
    });

    if (!repo) {
      return;
    }

    const nextMeta = repoMeta(repo);
    const currentMeta =
      item.githubMeta && typeof item.githubMeta === 'object'
        ? item.githubMeta
        : {};

    if (
      String(currentMeta.language || '') !== nextMeta.language ||
      String(currentMeta.pushedAt || '') !== nextMeta.pushedAt
    ) {
      item.githubMeta = nextMeta;
      metadataUpdated.push(item.slug || item.title || 'project');
    }
  });

  const usedSlugs = new Set(
    workList.items
      .map((item) => (item && item.slug ? String(item.slug) : ''))
      .filter(Boolean)
  );
  const additions = [];

  candidates.forEach((repo) => {
    const alreadyListed = workList.items.some((item) =>
      matchesExisting(item, repo)
    );

    if (alreadyListed) {
      return;
    }

    const base = slugify(repo.name, 'repo');
    let slug = base;
    let suffix = 2;

    while (usedSlugs.has(slug)) {
      slug = base + '-' + suffix;
      suffix += 1;
    }

    usedSlugs.add(slug);
    additions.push(makeItem(repo, slug));
  });

  if (!additions.length && !metadataUpdated.length) {
    console.log('GitHub sync: up to date.');
    return;
  }

  additions.forEach((item) => {
    console.log((dryRun ? 'would add: ' : 'add: ') + item.slug + ' — ' + item.title);
  });

  metadataUpdated.forEach((slug) => {
    console.log((dryRun ? 'would refresh: ' : 'refresh: ') + slug + ' githubMeta');
  });

  if (dryRun) {
    console.log(
      'Dry run: ' +
        additions.length +
        ' addition(s), ' +
        metadataUpdated.length +
        ' metadata refresh(es) not written.'
    );
    return;
  }

  workList.items.push(...additions);
  fs.writeFileSync(contentFile, JSON.stringify(content, null, 2) + '\n', 'utf8');
  console.log(
    'GitHub sync: added ' +
      additions.length +
      ' listing(s), refreshed ' +
      metadataUpdated.length +
      ' metadata record(s).'
  );
}

main().catch((error) => {
  console.error('GitHub sync failed: ' + error.message);
  process.exitCode = 1;
});
