#!/usr/bin/env node
'use strict';

/**
 * mcp-lean — MCP server wrapper
 *
 * Usage (standalone server):
 *   node index.js
 *
 * Usage (programmatic):
 *   const { createLeanServer } = require('mcp-lean');
 *   const server = createLeanServer(myTools, myHandlers);
 *   server.start();
 *
 * Usage (inline compression only — no server):
 *   const { leanTools } = require('mcp-lean');
 *   const { lean, cache, stats } = leanTools(myTools);
 *   console.log(stats); // { tokensBefore: 12400, tokensAfter: 1820, reduction: '85%' }
 */

const { Server }         = require('@modelcontextprotocol/sdk/server/index.js');
const { StdioTransport }  = require('@modelcontextprotocol/sdk/server/stdio.js');
const { leanTools, restoreTool } = require('./lib/lean');

/**
 * Create a lean MCP server from a tools array + handler map.
 *
 * @param {object[]}              tools    - full tool definitions
 * @param {Map<string,Function>}  handlers - map of toolName → async function(args)
 * @param {object}                opts
 * @param {boolean}               opts.verbose - log stats on startup
 * @returns {{ start: Function }}
 */
function createLeanServer(tools, handlers, opts = {}) {
  const { lean, cache, stats } = leanTools(tools);

  if (opts.verbose !== false) {
    process.stderr.write(
      `[mcp-lean] ${stats.toolCount} tools | ${stats.tokensBefore} → ${stats.tokensAfter} tokens | ${stats.reduction} reduction\n`
    );
  }

  const server = new Server(
    { name: 'mcp-lean-server', version: '1.0.0' },
    { capabilities: { tools: {} } }
  );

  // Return compressed listing
  server.setRequestHandler('tools/list', async () => ({
    tools: lean,
  }));

  // Restore full schema on exec, then call handler
  server.setRequestHandler('tools/call', async (req) => {
    const { name, arguments: args } = req.params;

    const fullTool = restoreTool(name, cache);
    if (!fullTool) {
      return {
        content: [{ type: 'text', text: `Tool "${name}" not found.` }],
        isError: true,
      };
    }

    const handler = handlers instanceof Map
      ? handlers.get(name)
      : handlers[name];

    if (!handler) {
      return {
        content: [{ type: 'text', text: `No handler registered for "${name}".` }],
        isError: true,
      };
    }

    try {
      const result = await handler(args || {});
      return {
        content: [{
          type: 'text',
          text: typeof result === 'string' ? result : JSON.stringify(result, null, 2),
        }],
      };
    } catch (err) {
      return {
        content: [{ type: 'text', text: `Error: ${err.message}` }],
        isError: true,
      };
    }
  });

  return {
    stats,
    async start() {
      const transport = new StdioTransport();
      await server.connect(transport);
    },
  };
}

// ─── Demo server (run directly to see it in action) ─────────────────────────

if (require.main === module) {
  const demoTools = [
    {
      name: 'read_file',
      description: 'Read the contents of a file from the filesystem. Supports text and binary files. Returns file content as a string, with optional encoding parameter for binary data. Will throw if the path does not exist.',
      inputSchema: {
        type: 'object',
        properties: {
          path:     { type: 'string',  description: 'Absolute or relative file path' },
          encoding: { type: 'string',  description: 'File encoding (default: utf8)', enum: ['utf8', 'base64', 'hex'] },
          maxBytes: { type: 'integer', description: 'Max bytes to read (default: unlimited)' },
        },
        required: ['path'],
      },
      examples: ['read the file at /tmp/data.txt', 'read config.json'],
    },
    {
      name: 'write_file',
      description: 'Write content to a file on the filesystem. Creates the file if it does not exist. Overwrites by default, or appends if append mode is set. Creates parent directories automatically.',
      inputSchema: {
        type: 'object',
        properties: {
          path:    { type: 'string',  description: 'File path to write to' },
          content: { type: 'string',  description: 'Content to write' },
          append:  { type: 'boolean', description: 'Append instead of overwrite' },
        },
        required: ['path', 'content'],
      },
    },
    {
      name: 'search_files',
      description: 'Search for files matching a pattern using glob syntax. Returns a list of matching file paths with metadata including size and modification time. Supports recursive search and file type filtering.',
      inputSchema: {
        type: 'object',
        properties: {
          pattern:   { type: 'string',  description: 'Glob pattern (e.g. **/*.js)' },
          directory: { type: 'string',  description: 'Root directory to search from' },
          maxResults:{ type: 'integer', description: 'Maximum results to return' },
        },
        required: ['pattern'],
      },
    },
  ];

  const handlers = {
    read_file:    async ({ path }) => `[demo] Would read: ${path}`,
    write_file:   async ({ path, content }) => `[demo] Would write ${content.length} chars to ${path}`,
    search_files: async ({ pattern }) => `[demo] Would search for: ${pattern}`,
  };

  const { start, stats } = createLeanServer(demoTools, handlers, { verbose: true });
  process.stderr.write(`[mcp-lean] Demo server ready. Stats: ${JSON.stringify(stats)}\n`);
  start().catch(console.error);
}

module.exports = {
  createLeanServer,
  leanTools:     require('./lib/lean').leanTools,
  countTokens:   require('./lib/lean').countTokens,
  runBenchmark:  require('./lib/benchmark').runBenchmark,
};
