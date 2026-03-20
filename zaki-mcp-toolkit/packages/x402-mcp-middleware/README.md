# x402-mcp

**Payment middleware for MCP servers. One function — your MCP tools earn USDC.**

```
npm install x402-mcp
```

Gate any MCP tool call behind a USDC micropayment on Base L2. Agents that haven't paid receive a standard 402 challenge. Agents with a verified payment get through. You earn automatically.

---

## How it works

The x402 protocol is a standardised HTTP payment layer. An agent calls your tool, gets a `402 Payment Required` with the wallet address and amount, pays on-chain in ~2 seconds, retries with proof, and your server verifies and executes.

```
Agent → POST /mcp  (no payment)
      ← 402 { payTo: "0xYOUR_WALLET", amount: "$0.01", network: "base-mainnet" }

Agent → pays 0.01 USDC on Base
Agent → POST /mcp  + X-PAYMENT: <base64-receipt>
      ← 200 + tool result
      ← X-PAYMENT-RESPONSE: { verified: true, txHash: "0x..." }
```

---

## Quick start

### 1. Get a wallet

Create a Coinbase CDP wallet at [developer.coinbase.com](https://developer.coinbase.com). Copy your wallet address. This is where all payments land.

### 2. Add the middleware

```js
const express = require('express');
const { createPaymentGate } = require('x402-mcp');

const app = express();
app.use(express.json());

const gate = createPaymentGate({
  walletAddress: process.env.WALLET_ADDRESS,  // '0xYOUR_WALLET'
  pricing: {
    skill_search: '10000',   // $0.01 per call (USDC has 6 decimals)
    lookup_company: '50000', // $0.05 per call
    default: '10000',        // fallback for any unspecified tool
  },
  network: 'base-mainnet',
});

app.post('/mcp', gate, yourMcpHandler);
app.listen(3000);
```

### 3. Deploy to Railway

```bash
railway login
railway init
railway up
```

Set environment variables in the Railway dashboard:
```
WALLET_ADDRESS   = 0xYOUR_COINBASE_WALLET
PORT             = 3000
```

Done. Your MCP server now earns USDC from every tool call.

---

## Pricing guide

USDC has 6 decimal places. `1000000` atomic units = $1.00.

| Amount (atomic) | USD price | Good for |
|----------------|-----------|---------|
| `1000`         | $0.001    | High-volume commodity tools (HTML→Markdown, FX rates) |
| `5000`         | $0.005    | Standard data lookups |
| `10000`        | $0.010    | Enrichment tools, search |
| `50000`        | $0.050    | Specialised data (Companies House, planning data) |
| `100000`       | $0.100    | Per-session compute (browser, screenshots) |

Set price based on: value delivered, not compute cost. A Companies House lookup that saves a researcher 20 minutes is worth $0.05 even if the API call takes 200ms.

---

## Earnings dashboard

A `/earnings` endpoint is included automatically:

```
GET https://your-server.railway.app/earnings

{
  "totalCalls": 1420,
  "totalUSD": "$14.2000",
  "byTool": {
    "skill_search": "$9.8000",
    "lookup_company": "$4.4000"
  }
}
```

---

## Development mode

Skip on-chain verification during local development:

```bash
X402_DEV_MODE=true node server.js
```

In dev mode, any request with an `X-PAYMENT` header passes through. The header just needs to be valid base64-encoded JSON with a `tx` field.

---

## Replay protection

Each transaction hash can only be used once. `x402-mcp` tracks used hashes in memory with a 1-hour TTL. For production deployments with multiple instances, replace the in-memory store with Redis:

```js
// Replace default replay protection with Redis
const redis = require('redis').createClient();

const gate = createPaymentGate({
  walletAddress: process.env.WALLET_ADDRESS,
  pricing: { default: '10000' },
  // Custom replay store
  isTxUsed: async (txHash) => redis.get(`tx:${txHash}`),
  markTxUsed: async (txHash) => redis.setEx(`tx:${txHash}`, 3600, '1'),
});
```

---

## API

### `createPaymentGate(opts)`

Returns Express middleware.

| Option | Type | Required | Description |
|--------|------|----------|-------------|
| `walletAddress` | string | ✓ | Your USDC receiving address |
| `pricing` | object | ✓ | `{ toolName: atomicAmount, default: atomicAmount }` |
| `network` | string | — | Default: `base-mainnet` |
| `onPayment` | function | — | `(txHash, toolName, amount, paidBy) => void` |
| `devMode` | boolean | — | Skip on-chain verification |

### `buildChallenge(opts)`

Build a raw x402 challenge payload (for custom HTTP frameworks).

### `EarningsTracker`

Simple earnings aggregator. Call `.record(txHash, toolName, amount, paidBy)` in your `onPayment` callback. Call `.summary()` for totals.

---

## Complete example: paid skill-router

See `server.js` in this package for a complete example — `skill-router` with `x402-mcp` payment gating. Two tools:
- `skill_list` — free (discovery)
- `skill_search` — $0.01 per query

Deploy it in 5 minutes:

```bash
git clone this-repo
cd x402-mcp
WALLET_ADDRESS=0xYOUR_WALLET npm start
```

---

## Licence

MIT
