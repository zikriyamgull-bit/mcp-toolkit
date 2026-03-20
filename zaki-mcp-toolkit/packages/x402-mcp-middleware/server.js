#!/usr/bin/env node
'use strict';

/**
 * skill-router-paid — skill-router with x402 payment gating
 *
 * This is the monetised version. Deploy to Railway, set your wallet address,
 * and agents pay per skill retrieval.
 *
 * Pricing:
 *   - skill_search: $0.01 per query (10000 atomic USDC units)
 *   - skill_list:   free (no payment required — discovery is free)
 *
 * Deploy:
 *   railway up
 *
 * Environment variables:
 *   WALLET_ADDRESS   your Coinbase USDC wallet (required)
 *   PORT             server port (default: 3000)
 *   X402_DEV_MODE    set to "true" to skip on-chain verification in dev
 *   SKILLS_DIR       path to your skills directory
 */

const express    = require('express');
const path       = require('path');
const { createPaymentGate, EarningsTracker } = require('./lib/middleware');

// ─── Config ───────────────────────────────────────────────────────────────────

const WALLET_ADDRESS = process.env.WALLET_ADDRESS;
const PORT           = parseInt(process.env.PORT || '3000');
const SKILLS_DIR     = process.env.SKILLS_DIR || path.join(__dirname, '..', 'skill-router', 'skills');

if (!WALLET_ADDRESS && process.env.X402_DEV_MODE !== 'true') {
  process.stderr.write('[x402-mcp] ERROR: WALLET_ADDRESS env var required.\n');
  process.stderr.write('[x402-mcp] Set X402_DEV_MODE=true to run without payment verification.\n');
  process.exit(1);
}

// ─── Skill index (inline BM25 — no external dep) ─────────────────────────────

const fs = require('fs');

function tokenise(text) {
  return text.toLowerCase().replace(/[^a-z0-9\s_-]/g, ' ').split(/\s+/).filter(t => t.length > 1);
}

function buildBM25Index(docs) {
  const K1 = 1.5, B = 0.75;
  const termFreqs = [], docLengths = [];
  const df = new Map();
  let totalLength = 0;
  for (const doc of docs) {
    const tokens = tokenise(doc.searchText || '');
    const tf = new Map();
    for (const t of tokens) tf.set(t, (tf.get(t) || 0) + 1);
    termFreqs.push(tf); docLengths.push(tokens.length); totalLength += tokens.length;
    for (const t of tf.keys()) df.set(t, (df.get(t) || 0) + 1);
  }
  const avgDL = totalLength / (docs.length || 1);
  return { docs, termFreqs, docLengths, df, avgDL, K1, B };
}

function bm25Search(index, query, topK = 3) {
  const { docs, termFreqs, docLengths, df, avgDL, K1, B } = index;
  const N = docs.length;
  const qTerms = tokenise(query);
  const scores = docs.map((doc, i) => {
    let score = 0;
    const tf = termFreqs[i], dl = docLengths[i];
    for (const term of qTerms) {
      const freq = tf.get(term) || 0;
      if (!freq) continue;
      const idf = Math.log((N - (df.get(term) || 0) + 0.5) / ((df.get(term) || 0) + 0.5) + 1);
      score += idf * (freq * (K1 + 1)) / (freq + K1 * (1 - B + B * (dl / avgDL)));
    }
    return { id: doc.id, score };
  });
  return scores.filter(s => s.score > 0).sort((a, b) => b.score - a.score).slice(0, topK);
}

function loadSkillsForServer(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir)
    .filter(f => f.endsWith('.md'))
    .map(f => {
      const raw  = fs.readFileSync(path.join(dir, f), 'utf8');
      const id   = path.basename(f, '.md');
      const fm   = raw.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
      const meta = {}; let body = raw;
      if (fm) {
        body = fm[2].trim();
        for (const line of fm[1].split('\n')) {
          const [k, ...v] = line.split(':');
          if (k && v.length) meta[k.trim()] = v.join(':').trim();
        }
      }
      const name = meta.name || id.replace(/-/g, ' ');
      const desc = meta.description || body.split('\n')[0].replace(/^#+\s*/, '').slice(0, 120);
      return { id, name, description: desc, body, searchText: [id, desc, meta.tags || '', body].join(' ') };
    });
}

// ─── Boot ─────────────────────────────────────────────────────────────────────

let skills = loadSkillsForServer(SKILLS_DIR);
let index  = buildBM25Index(skills);

// Live reload
fs.watch(SKILLS_DIR, { persistent: false }, () => {
  skills = loadSkillsForServer(SKILLS_DIR);
  index  = buildBM25Index(skills);
  process.stderr.write(`[skill-router-paid] Reloaded ${skills.length} skills\n`);
});

const tracker = new EarningsTracker();
const app = express();
app.use(express.json());

// ─── Payment gate (for paid endpoints only) ───────────────────────────────────

const gate = WALLET_ADDRESS
  ? createPaymentGate({
      walletAddress: WALLET_ADDRESS,
      pricing: {
        skill_search: '10000',   // $0.01 per search
        default:      '10000',
      },
      onPayment: (txHash, tool, amount, from) => {
        tracker.record(txHash, tool, amount, from);
        process.stderr.write(`[x402] +$${(parseInt(amount)/1e6).toFixed(4)} from ${from.slice(0,10)}... for ${tool}\n`);
      },
      devMode: process.env.X402_DEV_MODE === 'true',
    })
  : (req, res, next) => next(); // dev passthrough if no wallet

// ─── Routes ───────────────────────────────────────────────────────────────────

// Health check — free
app.get('/health', (req, res) => {
  res.json({ status: 'ok', skills: skills.length, wallet: WALLET_ADDRESS ? 'set' : 'dev-mode' });
});

// Earnings dashboard — free (your own dashboard)
app.get('/earnings', (req, res) => {
  res.json(tracker.summary());
});

// MCP tools/list — free (discovery is free)
app.post('/mcp', express.json(), async (req, res) => {
  const { method, id } = req.body;

  if (method === 'tools/list') {
    return res.json({
      jsonrpc: '2.0', id,
      result: {
        tools: [
          {
            name: 'skill_search',
            description: 'Search your skill library. Returns the best matching skill. Cost: $0.01/query.',
            inputSchema: { type: 'object', properties: { query: { type: 'string' }, topK: { type: 'integer' } }, required: ['query'] },
          },
          {
            name: 'skill_list',
            description: 'List all available skills by category. Free.',
            inputSchema: { type: 'object', properties: {} },
          },
        ],
      },
    });
  }

  if (method === 'tools/call') {
    const { name, arguments: args } = req.body.params;

    // skill_list is free — no payment required
    if (name === 'skill_list') {
      const byCategory = {};
      for (const s of skills) {
        const cat = s.category || 'general';
        if (!byCategory[cat]) byCategory[cat] = [];
        byCategory[cat].push(`- **${s.name}** — ${s.description}`);
      }
      const lines = Object.entries(byCategory).map(([c, items]) => `### ${c}\n${items.join('\n')}`);
      return res.json({
        jsonrpc: '2.0', id,
        result: { content: [{ type: 'text', text: `${skills.length} skills:\n\n${lines.join('\n\n')}` }] },
      });
    }

    // skill_search — payment required
    // Run gate manually for tool-level payment
    return gate(req, res, async () => {
      const query = (args.query || '').trim();
      if (!query) {
        return res.json({ jsonrpc: '2.0', id, error: { code: -32602, message: 'query is required' } });
      }
      const topK = Math.min(parseInt(args.topK) || 3, 5);
      const results = bm25Search(index, query, topK);

      if (!results.length) {
        return res.json({
          jsonrpc: '2.0', id,
          result: { content: [{ type: 'text', text: `No skills found for "${query}".` }] },
        });
      }

      const parts = results.map((r, i) => {
        const s = skills.find(sk => sk.id === r.id);
        return s ? `## [${i+1}] ${s.name}\n*${s.description}*\nScore: ${r.score.toFixed(2)}\n\n---\n\n${s.body}` : '';
      }).filter(Boolean);

      return res.json({
        jsonrpc: '2.0', id,
        result: { content: [{ type: 'text', text: parts.join('\n\n---\n\n') }] },
      });
    });
  }

  res.json({ jsonrpc: '2.0', id, error: { code: -32601, message: 'Method not found' } });
});

// ─── Start ────────────────────────────────────────────────────────────────────

app.listen(PORT, () => {
  process.stderr.write(`[skill-router-paid] Running on port ${PORT}\n`);
  process.stderr.write(`[skill-router-paid] ${skills.length} skills loaded from ${SKILLS_DIR}\n`);
  process.stderr.write(`[skill-router-paid] Wallet: ${WALLET_ADDRESS || 'DEV MODE (no wallet)'}\n`);
  process.stderr.write(`[skill-router-paid] Pricing: $0.01 per skill_search, skill_list is free\n`);
});

module.exports = app;
