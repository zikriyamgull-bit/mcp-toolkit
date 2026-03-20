'use strict';

const assert = require('assert');
const { buildChallenge, parsePaymentHeader, EarningsTracker, USDC_BASE } = require('../lib/middleware');

let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); console.log(`  ✓ ${name}`); passed++; }
  catch(e) { console.error(`  ✗ ${name}: ${e.message}`); failed++; }
}

console.log('\nx402-mcp middleware tests\n');

console.log('buildChallenge');

test('includes x402Version 1', () => {
  const c = buildChallenge({ walletAddress: '0xABC', amount: '5000' });
  assert.strictEqual(c.x402Version, 1);
});

test('sets payTo to walletAddress', () => {
  const c = buildChallenge({ walletAddress: '0xDEAD', amount: '5000' });
  assert.strictEqual(c.accepts[0].payTo, '0xDEAD');
});

test('sets maxAmountRequired', () => {
  const c = buildChallenge({ walletAddress: '0x1', amount: '10000' });
  assert.strictEqual(c.accepts[0].maxAmountRequired, '10000');
});

test('defaults to USDC on base-mainnet', () => {
  const c = buildChallenge({ walletAddress: '0x1' });
  assert.strictEqual(c.accepts[0].asset, USDC_BASE);
  assert.strictEqual(c.accepts[0].network, 'base-mainnet');
});

test('includes memo when provided', () => {
  const c = buildChallenge({ walletAddress: '0x1', memo: 'mcp:skill_search' });
  assert.strictEqual(c.accepts[0].memo, 'mcp:skill_search');
});

console.log('\nparsePaymentHeader');

test('parses valid base64-encoded JSON', () => {
  const receipt = { tx: '0xabc123', from: '0xSENDER', amount: '5000' };
  const encoded = Buffer.from(JSON.stringify(receipt)).toString('base64');
  const parsed = parsePaymentHeader(encoded);
  assert.deepStrictEqual(parsed, receipt);
});

test('returns null for missing header', () => {
  assert.strictEqual(parsePaymentHeader(null), null);
  assert.strictEqual(parsePaymentHeader(undefined), null);
  assert.strictEqual(parsePaymentHeader(''), null);
});

test('returns null for invalid base64', () => {
  const result = parsePaymentHeader('not-valid-base64!!!');
  assert.strictEqual(result, null);
});

test('returns null for valid base64 but invalid JSON', () => {
  const encoded = Buffer.from('this is not json').toString('base64');
  assert.strictEqual(parsePaymentHeader(encoded), null);
});

console.log('\nEarningsTracker');

test('records a payment', () => {
  const tracker = new EarningsTracker();
  tracker.record('0xTX1', 'skill_search', '10000', '0xPAYER');
  assert.strictEqual(tracker.payments.length, 1);
});

test('summary totalCalls is correct', () => {
  const tracker = new EarningsTracker();
  tracker.record('0xTX1', 'skill_search', '10000', '0xA');
  tracker.record('0xTX2', 'skill_search', '10000', '0xB');
  tracker.record('0xTX3', 'skill_list',   '5000',  '0xC');
  assert.strictEqual(tracker.summary().totalCalls, 3);
});

test('summary totalUSDC adds up correctly', () => {
  const tracker = new EarningsTracker();
  tracker.record('0xTX1', 'skill_search', '10000', '0xA'); // $0.01
  tracker.record('0xTX2', 'skill_search', '10000', '0xB'); // $0.01
  const summary = tracker.summary();
  assert.strictEqual(summary.totalUSDC, '0.020000'); // $0.02
});

test('summary byTool groups correctly', () => {
  const tracker = new EarningsTracker();
  tracker.record('0xTX1', 'skill_search', '10000', '0xA');
  tracker.record('0xTX2', 'skill_search', '10000', '0xB');
  tracker.record('0xTX3', 'tool_lookup',  '5000',  '0xC');
  const s = tracker.summary();
  assert.ok(s.byTool['skill_search'], 'skill_search should appear');
  assert.ok(s.byTool['tool_lookup'],  'tool_lookup should appear');
});

test('summary recentPayments shows last 10', () => {
  const tracker = new EarningsTracker();
  for (let i = 0; i < 15; i++) tracker.record(`0xTX${i}`, 'skill_search', '10000', '0xA');
  assert.strictEqual(tracker.summary().recentPayments.length, 10);
});

console.log(`\n${passed + failed} tests: ${passed} passed, ${failed} failed\n`);
if (failed > 0) process.exit(1);
