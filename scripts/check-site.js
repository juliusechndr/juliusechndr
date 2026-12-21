'use strict';

const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const ignored = new Set(['.git', '.github', '_site', 'node_modules', 'scripts']);
const errors = [];

function walk(directory) {
  const files = [];

  for (const name of fs.readdirSync(directory)) {
    if (ignored.has(name)) {
      continue;
    }

    const file = path.join(directory, name);

    if (fs.statSync(file).isDirectory()) {
      files.push(...walk(file));
    } else {
      files.push(file);
    }
  }

  return files;
}

function isLocal(value) {
  return !/^(?:[a-z]+:|\/\/|#)/i.test(value);
}

function checkReference(file, value) {
  const clean = value.split('#')[0].split('?')[0];

  if (!clean || clean.startsWith('/')) {
    return;
  }

  let decoded = clean;

  try {
    decoded = decodeURIComponent(clean);
  } catch (error) {
    errors.push(
      path.relative(root, file) + ' has an invalid encoded URL: ' + value
    );
    return;
  }

  const target = path.resolve(path.dirname(file), decoded);

  if (!fs.existsSync(target)) {
    errors.push(path.relative(root, file) + ' links to missing ' + value);
  }
}

function checkHtml(file) {
  const content = fs.readFileSync(file, 'utf8');
  const pattern = /(?:href|src|srcset)="([^"]+)"/g;
  let match;

  while ((match = pattern.exec(content))) {
    for (const part of match[1].split(',')) {
      const value = part.trim().split(/\s+/)[0];

      if (value && isLocal(value)) {
        checkReference(file, value);
      }
    }
  }
}

function checkCss(file) {
  const content = fs.readFileSync(file, 'utf8');
  const pattern = /url\((['"]?)([^'")]+)\1\)/g;
  let match;

  while ((match = pattern.exec(content))) {
    const value = match[2].trim();

    if (value && isLocal(value)) {
      checkReference(file, value);
    }
  }
}

function checkContent() {
  const file = path.join(root, 'content.json');
  let content;

  try {
    content = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    errors.push('content.json is not valid JSON: ' + error.message);
    return;
  }

  if (!content.profile || typeof content.profile !== 'object') {
    errors.push('content.json is missing a profile object.');
  }

  if (!Array.isArray(content.modules)) {
    errors.push('content.json is missing a modules array.');
  }

  const serialized = JSON.stringify(content);
  const placeholders = [
    [/\bhello@example\.(?:com|org|net)\b/i, 'example email address'],
    [/@example\.(?:com|org|net)\b/i, 'example email domain'],
    [/replace this summary/i, 'template summary copy'],
    [/write the (?:situation|what you built|what changed) here/i, 'template case-study copy'],
    [/idk what you expect here/i, 'removed placeholder section'],
    [/never gonna give you up|dQw4w9WgXcQ/i, 'removed joke video']
  ];

  placeholders.forEach(([pattern, label]) => {
    if (pattern.test(serialized)) {
      errors.push('content.json contains a ' + label + '.');
    }
  });

  content.modules.forEach((module, moduleIndex) => {
    if (!module || !Array.isArray(module.blocks)) {
      return;
    }

    module.blocks.forEach((block) => {
      if (!block || block.type !== 'contactCard') {
        return;
      }

      const email = typeof block.email === 'string' ? block.email.trim() : '';

      if (
        email &&
        (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) ||
          /(^|\.)example\.(?:com|org|net)$/i.test(email.split('@').pop()))
      ) {
        errors.push(
          'content.json modules.' + moduleIndex + ' has an invalid contact email.'
        );
      }
    });
  });
}

const files = walk(root);
const htmlFiles = files.filter((file) => file.endsWith('.html'));
const cssFiles = files.filter((file) => file.endsWith('.css'));

htmlFiles.forEach(checkHtml);
cssFiles.forEach(checkCss);
checkContent();

if (errors.length) {
  console.error('Site check failed:');
  errors.forEach((error) => console.error('  - ' + error));
  process.exit(1);
}

console.log(
  'Site check passed: ' +
    htmlFiles.length +
    ' HTML files, ' +
    cssFiles.length +
    ' CSS files, and content.json are valid.'
);
