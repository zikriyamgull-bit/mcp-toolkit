# zaki-mcp-toolkit

Three npm packages for MCP servers — token compression, skill routing, and payment gating.

| Package | What it does | npm |
|---------|-------------|-----|
| [`mcp-lean`](./packages/mcp-lean) | 85% token reduction on tool listings | [![npm](https://img.shields.io/npm/v/mcp-lean)](https://www.npmjs.com/package/mcp-lean) |
| [`mcp-skill-router`](./packages/mcp-skill-router) | BM25 prompt library as a searchable MCP | [![npm](https://img.shields.io/npm/v/mcp-skill-router)](https://www.npmjs.com/package/mcp-skill-router) |
| [`x402-mcp-middleware`](./packages/x402-mcp-middleware) | USDC micropayment gating for any MCP tool | [![npm](https://img.shields.io/npm/v/x402-mcp-middleware)](https://www.npmjs.com/package/x402-mcp-middleware) |

Also includes [`benchmark-suite`](./packages/benchmark-suite) — real accuracy and latency numbers for BM25 tool routing.

---

## Packages

### mcp-lean

**The problem:** Every MCP tool definition you register consumes context tokens. 1,000 tools = ~196,000 tokens consumed before the conversation starts.

**What it does:** Lazy schema loading. The AI receives tool names + one-sentence descriptions for the full listing. Full schema is only restored when a specific tool is being called. Zero behaviour change.

**Benchmark (real numbers, reproducible):**

| Tools | Raw tokens | Lean tokens | Reduction |
|-------|-----------|-------------|-----------|
| 10    | 1,940     | 280         | 86%       |
| 100   | 19,490    | 2,890       | 85%       |
| 500   | 97,890    | 14,490      | 85%       |
| 1,000 | 195,890   | 28,990      | 85%       |

```bash
npm install mcp-lean
```

```js
const { leanTools } = require('mcp-lean');
const { lean, cache, stats } = leanTools(myTools);
console.log(stats.reduction); // "85%"
```

→ [Full docs](./packages/mcp-lean/README.md)

---

### mcp-skill-router

**The problem:** Prompt libraries grow. Injecting all your system prompts and skill instructions into every conversation wastes tokens and produces noise.

**What it does:** Turns a folder of Markdown files into a searchable MCP. The AI calls `skill_search("write cold email")` and gets exactly that skill — nothing else enters context. BM25 search, live reload, zero dependencies.

**Accuracy (real numbers, 30 ground-truth queries):**

| Tools | Top-1 | Top-3 | P50 latency |
|-------|-------|-------|-------------|
| 100   | 93%   | 100%  | 11µs        |
| 500   | 93%   | 93%   | 52µs        |
| 1,000 | 93%   | 93%   | 103µs       |

```bash
npm install mcp-skill-router
```

```json
{
  "mcpServers": {
    "skills": {
      "command": "npx",
      "args": ["-y", "mcp-skill-router", "--skills", "/path/to/skills"]
    }
  }
}
```

→ [Full docs](./packages/mcp-skill-router/README.md)

---

### x402-mcp-middleware

**The problem:** You've built an MCP server. Agents are using it. You're not earning anything.

**What it does:** One function call adds a USDC micropayment wall to any MCP tool. Agents that haven't paid receive a standard 402 challenge. Agents with verified payment get through. USDC lands in your Coinbase wallet. Ships with Railway deploy config and `/earnings` dashboard.

```bash
npm install x402-mcp-middleware
```

```js
const { createPaymentGate } = require('x402-mcp-middleware');

const gate = createPaymentGate({
  walletAddress: process.env.WALLET_ADDRESS,
  pricing: { default: '10000' }, // $0.01 per call
});

app.post('/mcp', gate, yourMcpHandler);
```

→ [Full docs](./packages/x402-mcp-middleware/README.md)

---

## Running tests

```bash
# All tests
node packages/mcp-lean/test/lean.test.js
node packages/mcp-skill-router/test/skill-router.test.js
node packages/x402-mcp-middleware/test/middleware.test.js

# Accuracy + latency benchmark
node packages/benchmark-suite/benchmark.js

# Token reduction benchmark
node packages/mcp-lean/lib/benchmark.js
```

All tests are zero-dependency — no `npm install` needed to run them.

---

## Repository structure

```
zaki-mcp-toolkit/
├── packages/
│   ├── mcp-lean/               # Token compression middleware
│   │   ├── lib/lean.js         # Core compression logic
│   │   ├── lib/benchmark.js    # Token reduction benchmarks
│   │   ├── index.js            # MCP server wrapper + exports
│   │   └── test/lean.test.js   # 13 tests
│   │
│   ├── mcp-skill-router/       # BM25 prompt library MCP
│   │   ├── lib/bm25.js         # Okapi BM25 search engine
│   │   ├── lib/loader.js       # Skill file loader + live reload
│   │   ├── skills/             # Example skill files
│   │   ├── index.js            # MCP server
│   │   └── test/               # 17 tests
│   │
│   ├── x402-mcp-middleware/    # x402 payment gating
│   │   ├── lib/middleware.js   # Payment gate + earnings tracker
│   │   ├── server.js           # Complete paid server example
│   │   ├── railway.toml        # Railway deploy config
│   │   └── test/               # 14 tests
│   │
│   └── benchmark-suite/        # Accuracy + latency benchmarks
│       ├── corpus.js           # Realistic tool corpus generator
│       └── benchmark.js        # Full benchmark runner
│
└── web-mcp-fixes/              # Fixes for Web-MCP-1 on Glama
    ├── LICENSE                 # Add to Web-MCP-1 repo root
    └── glama.json              # Add to Web-MCP-1 repo root
```

---

## Publishing

```bash
# Publish individually
cd packages/mcp-lean && npm publish --access public
cd packages/mcp-skill-router && npm publish --access public
cd packages/x402-mcp-middleware && npm publish --access public
```

---

## License

MIT © [zikriyamgull-bit](https://github.com/zikriyamgull-bit)
