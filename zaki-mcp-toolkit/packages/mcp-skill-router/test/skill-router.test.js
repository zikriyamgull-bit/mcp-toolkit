'use strict';

const assert = require('assert');
const path   = require('path');
const { buildIndex, search, tokenise } = require('../lib/bm25');
const { loadSkills, parseFrontmatter }  = require('../lib/loader');

let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    console.log(`  ✓ ${name}`);
    passed++;
  } catch (e) {
    console.error(`  ✗ ${name}: ${e.message}`);
    failed++;
  }
}

console.log('\nskill-router test suite\n');

// ─── BM25 ────────────────────────────────────────────────────────────────────
console.log('BM25 search');

const docs = [
  { id: 'cold-email',    text: 'cold email writing outreach sales conversion copywriting' },
  { id: 'code-review',   text: 'code review pull request engineering quality security checklist' },
  { id: 'market-research', text: 'market research analysis competitors TAM SAM SOM strategy business' },
  { id: 'seo-writing',   text: 'SEO content writing keywords search engine blog articles' },
  { id: 'data-analysis', text: 'data analysis statistics pandas python excel csv spreadsheet' },
];

const idx = buildIndex(docs);

test('finds exact match', () => {
  const results = search(idx, 'cold email', 3);
  assert.ok(results.length > 0, 'should return results');
  assert.strictEqual(results[0].id, 'cold-email', `expected cold-email, got ${results[0].id}`);
});

test('ranks relevant result above irrelevant', () => {
  const results = search(idx, 'code review security', 5);
  const codeIdx = results.findIndex(r => r.id === 'code-review');
  const emailIdx = results.findIndex(r => r.id === 'cold-email');
  assert.ok(codeIdx !== -1, 'code-review should appear');
  assert.ok(emailIdx === -1 || codeIdx < emailIdx, 'code-review should rank above cold-email');
});

test('returns empty array for no matches', () => {
  const results = search(idx, 'xyzzy nonexistent gibberish', 5);
  assert.strictEqual(results.length, 0);
});

test('respects topK limit', () => {
  const results = search(idx, 'writing analysis', 2);
  assert.ok(results.length <= 2);
});

test('all results have score > 0', () => {
  const results = search(idx, 'market research', 5);
  for (const r of results) {
    assert.ok(r.score > 0, `score should be positive, got ${r.score}`);
  }
});

test('results are sorted descending by score', () => {
  const results = search(idx, 'writing email content', 5);
  for (let i = 1; i < results.length; i++) {
    assert.ok(results[i].score <= results[i-1].score, 'scores should be descending');
  }
});

test('results have rank field starting at 1', () => {
  const results = search(idx, 'email', 3);
  assert.ok(results.length > 0);
  assert.strictEqual(results[0].rank, 1);
});

// ─── tokenise ────────────────────────────────────────────────────────────────
console.log('\ntokenise');

test('lowercases text', () => {
  const tokens = tokenise('Hello World');
  assert.ok(tokens.includes('hello'));
  assert.ok(tokens.includes('world'));
});

test('strips punctuation', () => {
  const tokens = tokenise('hello, world! foo.bar');
  assert.ok(!tokens.some(t => t.includes(',')));
});

test('filters single-char tokens', () => {
  const tokens = tokenise('a b c the cat');
  assert.ok(!tokens.includes('a'));
  assert.ok(!tokens.includes('b'));
});

// ─── parseFrontmatter ────────────────────────────────────────────────────────
console.log('\nparseFrontmatter');

test('parses name and description', () => {
  const content = `---
name: my-skill
description: Does something useful
tags: foo, bar, baz
category: writing
---

# Body content here`;
  const { meta, body } = parseFrontmatter(content);
  assert.strictEqual(meta.name, 'my-skill');
  assert.strictEqual(meta.description, 'Does something useful');
  assert.deepStrictEqual(meta.tags, ['foo', 'bar', 'baz']);
  assert.strictEqual(meta.category, 'writing');
  assert.ok(body.includes('Body content'));
});

test('handles file with no frontmatter', () => {
  const content = '# Just a heading\n\nSome content here.';
  const { meta, body } = parseFrontmatter(content);
  assert.deepStrictEqual(meta, {});
  assert.strictEqual(body, content);
});

// ─── loadSkills ──────────────────────────────────────────────────────────────
console.log('\nloadSkills');

const SKILLS_DIR = path.join(__dirname, '..', 'skills');

test('loads skills from directory', () => {
  const skills = loadSkills(SKILLS_DIR);
  assert.ok(skills.length > 0, 'should load at least one skill');
});

test('each skill has required fields', () => {
  const skills = loadSkills(SKILLS_DIR);
  for (const s of skills) {
    assert.ok(s.id, `skill missing id`);
    assert.ok(s.name, `${s.id} missing name`);
    assert.ok(s.body, `${s.id} missing body`);
    assert.ok(s.searchText, `${s.id} missing searchText`);
  }
});

test('returns empty array for missing directory', () => {
  const skills = loadSkills('/nonexistent/path/to/skills');
  assert.deepStrictEqual(skills, []);
});

test('cold email skill is findable by query', () => {
  const skills = loadSkills(SKILLS_DIR);
  const idx2 = buildIndex(skills.map(s => ({ id: s.id, text: s.searchText })));
  const results = search(idx2, 'write a cold email for outreach', 3);
  assert.ok(results.length > 0, 'should find results');
  assert.ok(
    results[0].id === 'cold-email-writing',
    `expected cold-email-writing to rank first, got ${results[0].id}`
  );
});

test('code review skill is findable by query', () => {
  const skills = loadSkills(SKILLS_DIR);
  const idx2 = buildIndex(skills.map(s => ({ id: s.id, text: s.searchText })));
  const results = search(idx2, 'review pull request code quality', 3);
  assert.ok(results.length > 0);
  assert.strictEqual(results[0].id, 'code-review');
});

// ─── Summary ─────────────────────────────────────────────────────────────────
console.log(`\n${passed + failed} tests: ${passed} passed, ${failed} failed\n`);
if (failed > 0) process.exit(1);
