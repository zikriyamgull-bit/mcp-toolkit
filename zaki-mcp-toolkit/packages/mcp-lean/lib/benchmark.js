'use strict';

const { leanTools, countTokens } = require('./lean');

/**
 * Generate a synthetic tool definition that resembles real MCP tools.
 * Used for benchmarking at various scales.
 */
function makeTool(i) {
  return {
    name: `tool_action_${i}`,
    description: `Performs the ${i}th specialised operation. Handles edge cases including null inputs, network timeouts, and partial results. Returns a structured object with status, data, and metadata fields. Use this when you need to execute operation number ${i} in the pipeline.`,
    inputSchema: {
      type: 'object',
      properties: {
        target:  { type: 'string',  description: 'The target resource identifier' },
        options: { type: 'object',  description: 'Optional configuration overrides' },
        timeout: { type: 'integer', description: 'Timeout in milliseconds', default: 5000 },
        dryRun:  { type: 'boolean', description: 'If true, validate but do not execute' },
      },
      required: ['target'],
    },
    examples: [
      `run tool_action_${i} on resource-abc`,
      `execute operation ${i} with timeout 3000`,
    ],
  };
}

/**
 * Run benchmarks at multiple tool-count scales.
 * Returns a results table suitable for README display.
 *
 * @param {number[]} scales  - array of tool counts to test
 * @returns {object[]}       - array of result rows
 */
function runBenchmark(scales = [10, 50, 100, 250, 500, 1000]) {
  return scales.map(n => {
    const tools = Array.from({ length: n }, (_, i) => makeTool(i));
    const { lean, stats } = leanTools(tools);

    // Simulate what an LLM context actually receives
    const rawContext  = JSON.stringify(tools);
    const leanContext = JSON.stringify(lean);

    return {
      toolCount:    n,
      rawTokens:    stats.tokensBefore,
      leanTokens:   stats.tokensAfter,
      reduction:    stats.reduction,
      rawChars:     rawContext.length,
      leanChars:    leanContext.length,
    };
  });
}

/**
 * Print benchmark results as a markdown table (for README generation).
 */
function printTable(results) {
  console.log('| Tools | Raw tokens | Lean tokens | Reduction |');
  console.log('|-------|-----------|-------------|-----------|');
  for (const r of results) {
    console.log(`| ${r.toolCount.toLocaleString().padStart(5)} | ${r.rawTokens.toLocaleString().padStart(9)} | ${r.leanTokens.toLocaleString().padStart(11)} | ${r.reduction.padStart(9)} |`);
  }
}

if (require.main === module) {
  console.log('\nmcp-lean benchmark\n');
  const results = runBenchmark();
  printTable(results);
  console.log('\nNote: token counts use 4-char heuristic. Real LLM tokenisers vary ±15%.\n');
}

module.exports = { runBenchmark, makeTool, printTable };
