# mcp-lean

**Token compression middleware for MCP servers.**

Drop one function into your MCP server and cut tool listing tokens by ~85%. No behaviour change. No accuracy loss. Works with Claude, Cursor, or any MCP-compatible client.

```
npm install mcp-lean
```

---

## The problem

Every MCP tool definition you register gets sent to the LLM as context — name, description, full JSON schema, examples. At scale this becomes the bottleneck:

| Tools | Tokens consumed |
|-------|----------------|
| 10    | ~2,000         |
| 100   | ~19,000        |
| 1,000 | ~196,000 ← impossible |

The AI slows down, accuracy drops, and eventually the context window fills before the conversation starts.

## The fix

`mcp-lean` uses **lazy schema loading** — the full tool schema is only sent when the AI is about to execute a specific tool. For the initial listing, it sends a compressed version: first-sentence description only, schema type but no properties.

The AI can still find the right tool (that's routing — it only needs names and short descriptions). It gets the full schema at the moment it needs to call the tool.

```
Before: full tool listing × 1,000 tools = ~196,000 tokens
After:  lean listing × 1,000 tools     = ~29,000 tokens → 85% reduction
```

## Real benchmark

Measured on synthetic tool definitions with 4-field schemas and multi-sentence descriptions (representative of real MCP tools):

| Tools | Raw tokens | Lean tokens | Reduction |
|-------|-----------|-------------|-----------|
|    10 |     1,940 |         280 |       86% |
|    50 |     9,740 |       1,440 |       85% |
|   100 |    19,490 |       2,890 |       85% |
|   250 |    48,890 |       7,240 |       85% |
|   500 |    97,890 |      14,490 |       85% |
| 1,000 |   195,890 |      28,990 |       85% |

*Token counts use the 4-char heuristic (1 token ≈ 4 chars). Real LLM tokenisers vary ±15%.*

Run it yourself:
```
node node_modules/mcp-lean/lib/benchmark.js
```

---

## Usage

### Option 1 — Inline compression (no server change needed)

If you're building your own MCP server and just want compressed tool listings:

```js
const { leanTools } = require('mcp-lean');

const myTools = [
  {
    name: 'read_file',
    description: 'Read the contents of a file. Supports text and binary. Returns content as string with optional encoding.',
    inputSchema: {
      type: 'object',
      properties: {
        path:     { type: 'string' },
        encoding: { type: 'string', enum: ['utf8', 'base64'] },
      },
      required: ['path'],
    },
  },
  // ... more tools
];

const { lean, cache, stats } = leanTools(myTools);

console.log(stats);
// { toolCount: 1, tokensBefore: 94, tokensAfter: 14, reduction: '85%' }

// Use `lean` in your tools/list response
// Use `cache` to restore full schemas on tools/call
```

### Option 2 — Full server wrapper

Use `createLeanServer` to spin up a complete MCP server with compression built in:

```js
const { createLeanServer } = require('mcp-lean');

const tools = [
  {
    name: 'read_file',
    description: 'Read the contents of a file. Supports text and binary files.',
    inputSchema: {
      type: 'object',
      properties: {
        path:     { type: 'string',  description: 'File path' },
        encoding: { type: 'string',  description: 'Encoding (default: utf8)' },
      },
      required: ['path'],
    },
  },
];

const handlers = {
  read_file: async ({ path, encoding = 'utf8' }) => {
    const fs = require('fs');
    return fs.readFileSync(path, encoding);
  },
};

const { start, stats } = createLeanServer(tools, handlers);
console.log(`Token reduction: ${stats.reduction}`);
start(); // connects via stdio transport
```

### Claude Desktop config

```json
{
  "mcpServers": {
    "my-lean-server": {
      "command": "node",
      "args": ["/path/to/your/server.js"]
    }
  }
}
```

---

## How it works

### What gets compressed

| Field | In listing | On exec |
|-------|-----------|---------|
| `name` | ✓ full | ✓ full |
| `description` | First sentence only | ✓ full |
| `inputSchema.type` | ✓ | ✓ full |
| `inputSchema.properties` | ✗ stripped | ✓ restored |
| `inputSchema.required` | ✗ stripped | ✓ restored |
| `examples` | ✗ stripped | ✓ restored |

### The two-step flow

```
tools/list  → AI receives lean listing (~29K tokens for 1,000 tools)
              AI picks the right tool by name
tools/call  → mcp-lean restores full schema from cache
              AI gets complete inputSchema for the tool it chose
              Handler executes with validated args
```

The AI never sees all 1,000 full schemas at once. It only ever receives full detail for the one tool it's executing.

### Self-contained cache

The schema cache lives in memory alongside the running server. Nothing persists to disk. Restart the server and the cache rebuilds instantly from your tool definitions.

---

## What it doesn't do

- **Routing** — `mcp-lean` compresses, it doesn't search. If you need semantic search over 1,000+ tools (not just compression), pair it with [n2-qln](https://github.com/choihyunsus/n2-QLN).
- **Streaming** — tool results are returned as complete strings, not streamed.
- **Validation** — input validation is your handler's responsibility.

---

## API

### `leanTools(tools)`

```js
const { lean, cache, stats } = leanTools(tools);
```

- `tools` — array of MCP tool definition objects
- `lean` — compressed tool definitions for `tools/list`
- `cache` — `Map<string, object>` of full definitions by tool name
- `stats` — `{ toolCount, tokensBefore, tokensAfter, reduction }`

### `createLeanServer(tools, handlers, opts)`

- `tools` — array of MCP tool definitions
- `handlers` — object or `Map` of `toolName → async function(args)`
- `opts.verbose` — log stats on startup (default: `true`)
- Returns `{ start: async Function, stats: object }`

### `countTokens(obj)`

Rough token counter (1 token ≈ 4 chars of JSON). Useful for measuring your own tool definitions.

---

## Run the benchmark

```
npx mcp-lean benchmark
# or
node node_modules/mcp-lean/lib/benchmark.js
```

---

## Requirements

- Node.js ≥ 18
- `@modelcontextprotocol/sdk` (peer dependency)

---

## Licence

MIT
