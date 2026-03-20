'use strict';

const assert = require('assert');
const { leanTools, compressTool, restoreTool, countTokens } = require('../lib/lean');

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

console.log('\nmcp-lean test suite\n');

// ─── compressTool ────────────────────────────────────────────────────────────

console.log('compressTool');

test('preserves tool name', () => {
  const cache = new Map();
  const tool = { name: 'read_file', description: 'Read a file.', inputSchema: { type: 'object', properties: { path: { type: 'string' } } } };
  const lean = compressTool(tool, cache);
  assert.strictEqual(lean.name, 'read_file');
});

test('trims description to first sentence', () => {
  const cache = new Map();
  const tool = { name: 'x', description: 'First sentence. Second sentence with more detail. Even more detail here.' };
  const lean = compressTool(tool, cache);
  assert.strictEqual(lean.description, 'First sentence.');
});

test('handles description with no period', () => {
  const cache = new Map();
  const tool = { name: 'x', description: 'Short description without period' };
  const lean = compressTool(tool, cache);
  assert.ok(lean.description.length <= 80);
});

test('strips inputSchema properties', () => {
  const cache = new Map();
  const tool = {
    name: 'x',
    description: 'Does something.',
    inputSchema: { type: 'object', properties: { a: { type: 'string' }, b: { type: 'number' } }, required: ['a'] }
  };
  const lean = compressTool(tool, cache);
  assert.ok(!lean.inputSchema.properties, 'properties should be stripped');
  assert.ok(!lean.inputSchema.required, 'required should be stripped');
  assert.strictEqual(lean.inputSchema.type, 'object');
});

test('caches full original tool', () => {
  const cache = new Map();
  const tool = { name: 'cached_tool', description: 'Full description with properties.', inputSchema: { type: 'object', properties: { x: { type: 'string' } } } };
  compressTool(tool, cache);
  const restored = cache.get('cached_tool');
  assert.deepStrictEqual(restored, tool);
});

// ─── restoreTool ─────────────────────────────────────────────────────────────

console.log('\nrestoreTool');

test('restores full schema from cache', () => {
  const cache = new Map();
  const tool = { name: 'my_tool', description: 'Full. Extra detail.', inputSchema: { type: 'object', properties: { path: { type: 'string' } }, required: ['path'] } };
  compressTool(tool, cache);
  const restored = restoreTool('my_tool', cache);
  assert.deepStrictEqual(restored, tool);
  assert.ok(restored.inputSchema.properties, 'properties restored');
  assert.ok(restored.inputSchema.required, 'required restored');
});

test('returns null for unknown tool', () => {
  const cache = new Map();
  const result = restoreTool('nonexistent', cache);
  assert.strictEqual(result, null);
});

// ─── leanTools ───────────────────────────────────────────────────────────────

console.log('\nleanTools');

test('returns lean array same length as input', () => {
  const tools = [
    { name: 'a', description: 'Tool A. Extra.', inputSchema: { type: 'object', properties: { x: { type: 'string' } } } },
    { name: 'b', description: 'Tool B. More info.', inputSchema: { type: 'object', properties: { y: { type: 'number' } } } },
  ];
  const { lean } = leanTools(tools);
  assert.strictEqual(lean.length, 2);
});

test('stats.reduction is a percentage string', () => {
  const tools = [
    { name: 'a', description: 'Tool A. Extra detail that adds tokens. More and more tokens here.', inputSchema: { type: 'object', properties: { x: { type: 'string' }, y: { type: 'number' }, z: { type: 'boolean' } } } },
  ];
  const { stats } = leanTools(tools);
  assert.ok(stats.reduction.endsWith('%'), `Expected percentage, got: ${stats.reduction}`);
});

test('lean tokens are fewer than raw tokens', () => {
  const tools = Array.from({ length: 10 }, (_, i) => ({
    name: `tool_${i}`,
    description: `This tool does operation ${i}. It has detailed behaviour. Multiple sentences of context.`,
    inputSchema: {
      type: 'object',
      properties: {
        input:  { type: 'string',  description: 'The input value' },
        config: { type: 'object',  description: 'Optional config' },
        debug:  { type: 'boolean', description: 'Enable debug mode' },
      },
      required: ['input'],
    },
    examples: [`use tool ${i} for this`, `run operation ${i}`],
  }));
  const { stats } = leanTools(tools);
  assert.ok(stats.tokensAfter < stats.tokensBefore, 'lean tokens should be fewer');
});

test('achieves at least 50% reduction on typical tools', () => {
  const tools = Array.from({ length: 20 }, (_, i) => ({
    name: `do_something_${i}`,
    description: `Performs operation ${i} on the target resource. Handles edge cases including timeouts. Returns structured result.`,
    inputSchema: {
      type: 'object',
      properties: {
        target:  { type: 'string' },
        options: { type: 'object' },
        timeout: { type: 'integer' },
      },
      required: ['target'],
    },
    examples: [`run operation ${i}`, `do something ${i} with target-abc`],
  }));
  const { stats } = leanTools(tools);
  const reductionPct = parseInt(stats.reduction);
  assert.ok(reductionPct >= 50, `Expected ≥50% reduction, got ${stats.reduction}`);
});

// ─── countTokens ─────────────────────────────────────────────────────────────

console.log('\ncountTokens');

test('returns integer', () => {
  const count = countTokens({ foo: 'bar', baz: 123 });
  assert.strictEqual(typeof count, 'number');
  assert.strictEqual(count, Math.floor(count));
});

test('larger object has more tokens', () => {
  const small = countTokens({ a: 'x' });
  const large = countTokens({ a: 'x'.repeat(1000) });
  assert.ok(large > small);
});

// ─── Summary ─────────────────────────────────────────────────────────────────

console.log(`\n${passed + failed} tests: ${passed} passed, ${failed} failed\n`);
if (failed > 0) process.exit(1);
