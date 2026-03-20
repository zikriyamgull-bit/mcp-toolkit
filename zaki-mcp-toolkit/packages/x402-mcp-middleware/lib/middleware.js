'use strict';

/**
 * x402-mcp — Payment middleware for MCP servers
 *
 * Adds x402 HTTP payment gating to any MCP server running over HTTP transport.
 * Agents that haven't paid receive a 402 challenge. Agents that include a valid
 * payment proof in X-PAYMENT headers get through.
 *
 * Architecture:
 *   Agent → HTTP POST /mcp
 *         ← 402 Payment Required  (if no payment header)
 *   Agent → pay on-chain (USDC, Base L2)
 *   Agent → HTTP POST /mcp + X-PAYMENT header
 *         ← 200 + result          (after on-chain verification)
 *
 * Usage:
 *   const { createPaymentGate } = require('x402-mcp');
 *   const gate = createPaymentGate({
 *     walletAddress: '0xYOUR_WALLET',
 *     pricing: { default: '5000' },   // 5000 = $0.05 USDC (6 decimals)
 *     network: 'base-mainnet',
 *   });
 *   app.use('/mcp', gate, yourMcpHandler);
 */

const crypto = require('crypto');

// USDC contract address on Base mainnet
const USDC_BASE = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';

// ─── Payment challenge builder ────────────────────────────────────────────────

/**
 * Build an x402 payment challenge response body.
 *
 * @param {object} opts
 * @param {string} opts.walletAddress  - your receiving wallet (0x...)
 * @param {string} opts.amount         - amount in USDC atomic units (e.g. "5000" = $0.05)
 * @param {string} opts.network        - chain (default: base-mainnet)
 * @param {string} opts.asset          - token contract address
 * @param {string} opts.memo           - optional memo for the payment
 * @returns {object} x402 challenge payload
 */
function buildChallenge(opts) {
  const {
    walletAddress,
    amount      = '5000',
    network     = 'base-mainnet',
    asset       = USDC_BASE,
    memo        = '',
  } = opts;

  return {
    x402Version: 1,
    error: 'Payment Required',
    accepts: [{
      scheme:           'exact',
      network,
      maxAmountRequired: amount,
      asset,
      payTo:            walletAddress,
      memo,
      extra: {
        name:     'USD Coin',
        version:  '2',
        decimals: 6,
      },
    }],
  };
}

// ─── Payment receipt parser ──────────────────────────────────────────────────

/**
 * Parse the X-PAYMENT header from an incoming request.
 * The header is a base64-encoded JSON payload.
 *
 * @param {string} headerValue
 * @returns {object|null} parsed payment receipt or null
 */
function parsePaymentHeader(headerValue) {
  if (!headerValue) return null;
  try {
    const decoded = Buffer.from(headerValue, 'base64').toString('utf8');
    return JSON.parse(decoded);
  } catch {
    return null;
  }
}

// ─── On-chain verification ────────────────────────────────────────────────────

/**
 * Verify a payment receipt against the blockchain.
 *
 * In production this calls the Coinbase x402 facilitator API.
 * In development/test mode it accepts any receipt with a tx hash.
 *
 * @param {object} receipt   - parsed payment receipt
 * @param {object} expected  - { walletAddress, amount, network }
 * @returns {Promise<{ valid: boolean, reason?: string }>}
 */
async function verifyPayment(receipt, expected) {
  if (!receipt || !receipt.tx) {
    return { valid: false, reason: 'Missing transaction hash in payment receipt' };
  }

  if (!receipt.from) {
    return { valid: false, reason: 'Missing sender address in payment receipt' };
  }

  // Development mode: trust any receipt with a tx hash + correct structure
  if (process.env.X402_DEV_MODE === 'true') {
    return { valid: true, txHash: receipt.tx };
  }

  // Production: verify via Coinbase x402 facilitator
  // https://docs.cdp.coinbase.com/x402/docs/verify
  try {
    const response = await fetch('https://x402.org/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        paymentHeader: receipt,
        expected: {
          scheme:  'exact',
          network:  expected.network || 'base-mainnet',
          asset:    USDC_BASE,
          payTo:    expected.walletAddress,
          maxAmountRequired: expected.amount,
        },
      }),
      signal: AbortSignal.timeout(5000),
    });

    if (!response.ok) {
      return { valid: false, reason: `Facilitator returned ${response.status}` };
    }

    const result = await response.json();
    return {
      valid:  result.isValid === true,
      reason: result.isValid ? undefined : result.invalidReason,
      txHash: receipt.tx,
    };
  } catch (err) {
    return { valid: false, reason: `Verification failed: ${err.message}` };
  }
}

// ─── Replay attack prevention ────────────────────────────────────────────────

/**
 * In-memory set of used transaction hashes.
 * In production, replace with Redis or a persistent store.
 *
 * TTL: hashes expire after 1 hour to prevent unbounded growth.
 */
const usedTxHashes = new Map(); // txHash → expiresAt

function markTxUsed(txHash) {
  usedTxHashes.set(txHash, Date.now() + 60 * 60 * 1000);
}

function isTxUsed(txHash) {
  const expiresAt = usedTxHashes.get(txHash);
  if (!expiresAt) return false;
  if (Date.now() > expiresAt) {
    usedTxHashes.delete(txHash);
    return false;
  }
  return true;
}

// ─── Main middleware factory ──────────────────────────────────────────────────

/**
 * Create Express-compatible payment middleware.
 *
 * @param {object} opts
 * @param {string}          opts.walletAddress  - your USDC-receiving wallet
 * @param {object}          opts.pricing        - { default, [toolName]: amount }
 * @param {string}          [opts.network]      - chain (default: base-mainnet)
 * @param {Function}        [opts.onPayment]    - callback(txHash, toolName, amount)
 * @param {boolean}         [opts.devMode]      - skip on-chain verification (default: false)
 * @returns {Function}      Express middleware
 */
function createPaymentGate(opts = {}) {
  const {
    walletAddress,
    pricing      = { default: '5000' },
    network      = 'base-mainnet',
    onPayment    = null,
    devMode      = process.env.X402_DEV_MODE === 'true',
  } = opts;

  if (!walletAddress) {
    throw new Error('x402-mcp: walletAddress is required');
  }

  if (devMode) {
    process.stderr.write('[x402-mcp] DEV MODE — payments not verified on-chain\n');
  }

  return async function x402Gate(req, res, next) {
    // Determine price for this tool call
    let toolName = 'unknown';
    try {
      const body = req.body || {};
      toolName = body?.params?.name || 'unknown';
    } catch {}

    const amount = pricing[toolName] || pricing.default || '5000';

    // Check for payment header
    const paymentHeader = req.headers['x-payment'];
    const receipt = parsePaymentHeader(paymentHeader);

    if (!receipt) {
      // No payment — issue 402 challenge
      res.status(402).json(buildChallenge({
        walletAddress,
        amount,
        network,
        memo: `mcp:${toolName}`,
      }));
      return;
    }

    // Verify payment
    let verification;
    if (devMode) {
      verification = { valid: true, txHash: receipt.tx || 'dev-' + crypto.randomBytes(4).toString('hex') };
    } else {
      verification = await verifyPayment(receipt, { walletAddress, amount, network });
    }

    if (!verification.valid) {
      res.status(402).json({
        error: 'Payment verification failed',
        reason: verification.reason,
        ...buildChallenge({ walletAddress, amount, network, memo: `mcp:${toolName}` }),
      });
      return;
    }

    // Replay protection
    if (verification.txHash && isTxUsed(verification.txHash)) {
      res.status(402).json({
        error: 'Payment already used',
        reason: 'This transaction hash has already been consumed. Pay again to make a new request.',
      });
      return;
    }

    if (verification.txHash) {
      markTxUsed(verification.txHash);
    }

    // Payment valid — attach metadata for downstream handlers
    req.x402 = {
      verified:  true,
      txHash:    verification.txHash,
      toolName,
      amount,
      paidBy:    receipt.from,
    };

    // Fire callback if provided
    if (onPayment) {
      try { onPayment(verification.txHash, toolName, amount, receipt.from); } catch {}
    }

    // Attach payment confirmation to response
    res.setHeader('X-PAYMENT-RESPONSE', JSON.stringify({
      verified: true,
      txHash:   verification.txHash,
      amount,
    }));

    next();
  };
}

// ─── Earnings tracker ────────────────────────────────────────────────────────

/**
 * Simple in-memory earnings tracker.
 * Replace with a database in production.
 */
class EarningsTracker {
  constructor() {
    this.payments = [];
  }

  record(txHash, toolName, amount, paidBy) {
    this.payments.push({
      txHash,
      toolName,
      amount:    parseInt(amount),
      paidBy,
      timestamp: new Date().toISOString(),
    });
  }

  summary() {
    const totalAtomic = this.payments.reduce((s, p) => s + p.amount, 0);
    const byTool = {};
    for (const p of this.payments) {
      byTool[p.toolName] = (byTool[p.toolName] || 0) + p.amount;
    }
    return {
      totalCalls:       this.payments.length,
      totalUSDC:        (totalAtomic / 1_000_000).toFixed(6),
      totalUSD:         `$${(totalAtomic / 1_000_000).toFixed(4)}`,
      byTool:           Object.fromEntries(
        Object.entries(byTool).map(([k, v]) => [k, `$${(v / 1_000_000).toFixed(4)}`])
      ),
      recentPayments:   this.payments.slice(-10),
    };
  }
}

module.exports = {
  createPaymentGate,
  buildChallenge,
  parsePaymentHeader,
  verifyPayment,
  EarningsTracker,
  USDC_BASE,
};
