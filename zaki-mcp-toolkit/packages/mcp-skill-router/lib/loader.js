'use strict';

const fs   = require('fs');
const path = require('path');

/**
 * Parse simple YAML-style frontmatter from a markdown file.
 * Supports: name, description, tags (comma-separated), category, version
 *
 * Example frontmatter:
 *   ---
 *   name: cold-email-writing
 *   description: Write high-converting cold emails using the PAS framework
 *   tags: email, copywriting, outreach, sales
 *   category: writing
 *   ---
 */
function parseFrontmatter(content) {
  const match = content.match(/^---\s*\n([\s\S]*?)\n---\s*\n([\s\S]*)$/);
  if (!match) {
    return { meta: {}, body: content };
  }

  const meta = {};
  for (const line of match[1].split('\n')) {
    const [key, ...rest] = line.split(':');
    if (!key || !rest.length) continue;
    const val = rest.join(':').trim();
    if (key.trim() === 'tags') {
      meta.tags = val.split(',').map(t => t.trim()).filter(Boolean);
    } else {
      meta[key.trim()] = val;
    }
  }

  return { meta, body: match[2].trim() };
}

/**
 * Load all skill files from a directory.
 * Supports .md and .txt files.
 *
 * @param {string} skillsDir  - path to skills directory
 * @returns {object[]}        - array of skill objects
 */
function loadSkills(skillsDir) {
  if (!fs.existsSync(skillsDir)) {
    return [];
  }

  const files = fs.readdirSync(skillsDir)
    .filter(f => f.endsWith('.md') || f.endsWith('.txt'))
    .filter(f => !f.startsWith('_') && !f.startsWith('.'));

  const skills = [];

  for (const file of files) {
    const fullPath = path.join(skillsDir, file);
    const raw = fs.readFileSync(fullPath, 'utf8');
    const { meta, body } = parseFrontmatter(raw);

    const id = path.basename(file, path.extname(file));

    skills.push({
      id,
      name:        meta.name        || id.replace(/-/g, ' '),
      description: meta.description || body.split('\n')[0].replace(/^#+\s*/, '').slice(0, 120),
      tags:        meta.tags        || [],
      category:    meta.category    || 'general',
      version:     meta.version     || '1.0',
      body,
      filePath: fullPath,
      // searchText combines all indexed fields
      searchText: [
        meta.name || id,
        meta.description || '',
        (meta.tags || []).join(' '),
        body,
      ].join(' '),
    });
  }

  return skills;
}

/**
 * Watch a skills directory for changes and call onChange when files are
 * added, modified, or removed. Returns a close function.
 *
 * @param {string}   skillsDir
 * @param {Function} onChange   - called with updated skills array
 * @returns {Function}          - call to stop watching
 */
function watchSkills(skillsDir, onChange) {
  if (!fs.existsSync(skillsDir)) return () => {};

  const watcher = fs.watch(skillsDir, { persistent: false }, () => {
    const skills = loadSkills(skillsDir);
    onChange(skills);
  });

  return () => watcher.close();
}

module.exports = { loadSkills, watchSkills, parseFrontmatter };
