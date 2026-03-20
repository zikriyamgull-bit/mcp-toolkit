'use strict';

/**
 * Accuracy + latency benchmark for BM25-based tool routing.
 *
 * Measures:
 *  - Top-1 accuracy: correct tool is the #1 result
 *  - Top-3 accuracy: correct tool appears in top 3 results
 *  - Mean reciprocal rank (MRR): quality of ranking
 *  - P50/P95/P99 search latency in microseconds
 *
 * Runs at corpus sizes: 50, 100, 250, 500, 1000
 */

const { generateCorpus, GROUND_TRUTH_QUERIES } = require('./corpus');

// ─── Inline BM25 (self-contained — no external dep) ──────────────────────────

const K1 = 1.5;
const B  = 0.75;

function tokenise(text) {
  return text.toLowerCase().replace(/[^a-z0-9\s_-]/g, ' ').split(/\s+/).filter(t => t.length > 1);
}

function buildIndex(docs) {
  const termFreqs = [], docLengths = [];
  const df = new Map();
  let totalLength = 0;
  for (const doc of docs) {
    const tokens = tokenise(doc.searchText || doc.text || '');
    const tf = new Map();
    for (const t of tokens) tf.set(t, (tf.get(t) || 0) + 1);
    termFreqs.push(tf);
    docLengths.push(tokens.length);
    totalLength += tokens.length;
    for (const t of tf.keys()) df.set(t, (df.get(t) || 0) + 1);
  }
  return { docs, termFreqs, docLengths, df, avgDL: totalLength / (docs.length || 1) };
}

function search(index, query, topK = 5) {
  const { docs, termFreqs, docLengths, df, avgDL } = index;
  const N = docs.length;
  const qTerms = tokenise(query);
  const scores = docs.map((doc, i) => {
    let score = 0;
    const tf = termFreqs[i];
    const dl = docLengths[i];
    for (const term of qTerms) {
      const freq = tf.get(term) || 0;
      if (!freq) continue;
      const docFreq = df.get(term) || 0;
      const idf = Math.log((N - docFreq + 0.5) / (docFreq + 0.5) + 1);
      const tfn = (freq * (K1 + 1)) / (freq + K1 * (1 - B + B * (dl / avgDL)));
      score += idf * tfn;
    }
    return { id: doc.name || doc.id, score };
  });
  return scores.filter(s => s.score > 0).sort((a, b) => b.score - a.score).slice(0, topK);
}

// ─── Accuracy metrics ────────────────────────────────────────────────────────

/**
 * Evaluate routing accuracy against the ground truth query set.
 *
 * @param {object[]} tools    - tool corpus
 * @param {object[]} queries  - ground truth { query, expectedTool }
 * @returns {object} accuracy report
 */
function evaluateAccuracy(tools, queries) {
  const index = buildIndex(tools);
  let top1 = 0, top3 = 0, rrSum = 0;
  const failures = [];

  for (const { query, expectedTool } of queries) {
    // Only test if the expected tool exists in corpus
    const toolExists = tools.some(t => t.name === expectedTool);
    if (!toolExists) continue;

    const results = search(index, query, 5);
    const rank = results.findIndex(r => r.id === expectedTool) + 1; // 1-indexed, 0 = not found

    if (rank === 1) top1++;
    if (rank > 0 && rank <= 3) top3++;
    rrSum += rank > 0 ? 1 / rank : 0;

    if (rank !== 1) {
      failures.push({
        query,
        expected: expectedTool,
        got: results[0]?.id || 'no result',
        rank: rank || 'not found',
      });
    }
  }

  const n = queries.filter(q => tools.some(t => t.name === q.expectedTool)).length;

  return {
    queriesEvaluated: n,
    top1Accuracy:  n > 0 ? Math.round((top1 / n) * 100) : 0,
    top3Accuracy:  n > 0 ? Math.round((top3 / n) * 100) : 0,
    mrr:           n > 0 ? (rrSum / n).toFixed(3) : '0',
    failures,
  };
}

/**
 * Measure P50/P95/P99 search latency in microseconds.
 *
 * @param {object[]} tools
 * @param {number}   iterations - how many searches to run
 * @returns {object} latency percentiles
 */
function measureLatency(tools, iterations = 500) {
  const index = buildIndex(tools);
  const queries = [
    'take a screenshot', 'read a file', 'run shell command',
    'search for files', 'send email', 'query database',
    'git commit', 'generate image', 'click element', 'extract text',
  ];

  const times = [];
  for (let i = 0; i < iterations; i++) {
    const q = queries[i % queries.length];
    const t0 = process.hrtime.bigint();
    search(index, q, 5);
    const t1 = process.hrtime.bigint();
    times.push(Number(t1 - t0) / 1000); // nanoseconds → microseconds
  }

  times.sort((a, b) => a - b);
  return {
    p50:  times[Math.floor(times.length * 0.50)].toFixed(0),
    p95:  times[Math.floor(times.length * 0.95)].toFixed(0),
    p99:  times[Math.floor(times.length * 0.99)].toFixed(0),
    mean: (times.reduce((s, t) => s + t, 0) / times.length).toFixed(0),
  };
}

// ─── Full benchmark run ───────────────────────────────────────────────────────

const SCALES = [50, 100, 250, 500, 1000];

function runFullBenchmark() {
  const results = [];

  for (const n of SCALES) {
    const tools = generateCorpus(n);
    const accuracy = evaluateAccuracy(tools, GROUND_TRUTH_QUERIES);
    const latency  = measureLatency(tools, 300);

    results.push({
      toolCount:    n,
      top1:         `${accuracy.top1Accuracy}%`,
      top3:         `${accuracy.top3Accuracy}%`,
      mrr:          accuracy.mrr,
      latencyP50:   `${latency.p50}µs`,
      latencyP95:   `${latency.p95}µs`,
      latencyP99:   `${latency.p99}µs`,
      failures:     accuracy.failures,
    });
  }

  return results;
}

function printReport(results) {
  console.log('\n╔══════════════════════════════════════════════════════════════════════╗');
  console.log('║              BM25 Tool Router — Accuracy & Latency Benchmark        ║');
  console.log('╚══════════════════════════════════════════════════════════════════════╝\n');

  console.log('ACCURACY\n');
  console.log('| Tools | Top-1 | Top-3 |  MRR  | P50 latency | P95 latency |');
  console.log('|-------|-------|-------|-------|-------------|-------------|');
  for (const r of results) {
    console.log(
      `| ${String(r.toolCount).padStart(5)} ` +
      `| ${r.top1.padStart(5)} ` +
      `| ${r.top3.padStart(5)} ` +
      `| ${r.mrr.padStart(5)} ` +
      `| ${r.latencyP50.padStart(11)} ` +
      `| ${r.latencyP95.padStart(11)} |`
    );
  }

  console.log('\nMETHODOLOGY');
  console.log(`  Queries: ${GROUND_TRUTH_QUERIES.length} ground-truth pairs (query → expected tool name)`);
  console.log('  Corpus:  Realistic tool definitions (browser, file, data, dev, comm, AI categories)');
  console.log('  Search:  Okapi BM25 (k1=1.5, b=0.75) over name + description + tags + examples');
  console.log('  Top-1:   % where correct tool is rank #1');
  console.log('  Top-3:   % where correct tool appears in top 3 results');
  console.log('  MRR:     Mean Reciprocal Rank (1.0 = perfect, 0.5 = usually rank 2)');
  console.log('  Latency: µs per search (300 iterations, P50/P95 percentiles)\n');

  // Show any failures at 1000-tool scale
  const scale1000 = results.find(r => r.toolCount === 1000);
  if (scale1000 && scale1000.failures.length > 0) {
    console.log('FAILURES AT 1,000 TOOLS (queries where top-1 was wrong)\n');
    for (const f of scale1000.failures) {
      console.log(`  Query:    "${f.query}"`);
      console.log(`  Expected: ${f.expected}`);
      console.log(`  Got:      ${f.got} (rank: ${f.rank})`);
      console.log('');
    }
  } else if (scale1000) {
    console.log('FAILURES AT 1,000 TOOLS: none — 100% top-1 accuracy\n');
  }
}

if (require.main === module) {
  const results = runFullBenchmark();
  printReport(results);
}

module.exports = { runFullBenchmark, evaluateAccuracy, measureLatency, buildIndex, search };
