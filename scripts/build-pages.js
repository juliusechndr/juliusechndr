'use strict';

const fs = require('fs');
const path = require('path');
const { buildCaseStudyPages } = require('./build-case-studies');

const root = path.resolve(__dirname, '..');
const out = path.join(root, '_site');
let contentObject = null;

const ignoredAtRoot = new Set([
  '.git',
  '.github',
  '.gitignore',
  '_site',
  'node_modules',
  'scripts',
  'content.json',
  'README.md'
]);

function copyEntry(source, target) {
  if (source.toLowerCase().endsWith('.md')) {
    return;
  }

  const stats = fs.statSync(source);

  if (stats.isDirectory()) {
    fs.mkdirSync(target, { recursive: true });

    for (const name of fs.readdirSync(source)) {
      copyEntry(path.join(source, name), path.join(target, name));
    }

    return;
  }

  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.copyFileSync(source, target);
}

function listFiles(directory) {
  const files = [];

  for (const name of fs.readdirSync(directory)) {
    const file = path.join(directory, name);

    if (fs.statSync(file).isDirectory()) {
      files.push(...listFiles(file));
    } else {
      files.push(file);
    }
  }

  return files;
}

function readContent() {
  const source = path.join(root, 'content.json');
  let content;

  try {
    content = JSON.parse(fs.readFileSync(source, 'utf8'));
  } catch (error) {
    throw new Error('content.json is not valid JSON: ' + error.message);
  }

  if (!content || typeof content !== 'object' || Array.isArray(content)) {
    throw new Error('content.json must contain a JSON object.');
  }

  contentObject = content;

  return JSON.stringify(content)
    .replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

function injectContent(file, serialized) {
  let html = fs.readFileSync(file, 'utf8');

  if (!html.includes('data-content-url')) {
    return false;
  }

  if (html.includes('__PORTFOLIO_CONTENT__')) {
    return false;
  }

  const pattern =
    /([ \t]*)<script src="([^"]*(?:script|resume)\.js)" defer><\/script>/;

  if (!pattern.test(html)) {
    throw new Error('Could not find script.js or resume.js in ' + file);
  }

  const inline =
    '<script>window.__PORTFOLIO_CONTENT__ = ' + serialized + ';</script>';

  html = html.replace(
    pattern,
    '$1' + inline + '\n$1<script src="$2" defer></script>'
  );

  fs.writeFileSync(file, html);
  return true;
}

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

for (const name of fs.readdirSync(root)) {
  if (ignoredAtRoot.has(name)) {
    continue;
  }

  copyEntry(path.join(root, name), path.join(out, name));
}

const serialized = readContent();
const htmlFiles = listFiles(out).filter((file) => file.endsWith('.html'));
let injected = 0;

for (const file of htmlFiles) {
  if (injectContent(file, serialized)) {
    injected += 1;
  }
}

if (injected === 0) {
  throw new Error('No HTML page with data-content-url was found.');
}

if (fs.existsSync(path.join(out, 'content.json'))) {
  throw new Error('content.json must not be copied into _site.');
}

if (fs.existsSync(path.join(out, 'README.md'))) {
  throw new Error('README.md must not be copied into _site.');
}

const caseStudies = buildCaseStudyPages(contentObject, out);

caseStudies.forEach((page) => {
  const file = path.join(out, 'work', page.slug + '.html');

  if (!fs.existsSync(file)) {
    throw new Error('Case study page was not generated: ' + page.slug);
  }
});

console.log(
  'Built _site with ' +
    htmlFiles.length +
    ' HTML files, inlined content into ' +
    injected +
    ' page(s), and generated ' +
    caseStudies.length +
    ' static case study page(s).'
);
