#!/usr/bin/env node
'use strict';

/**
 * skill-router — MCP server for semantic skill/prompt library search
 *
 * Instead of injecting your entire prompt library into context, register one
 * MCP tool. The AI searches for the right skill, gets only that back.
 *
 * Claude Desktop config:
 *   {
 *     "mcpServers": {
 *       "skill-router": {
 *         "command": "npx",
 *         "args": ["-y", "skill-router", "--skills", "/path/to/your/skills"]
 *       }
 *     }
 *   }
 */

const path = require('path');
const { Server }       = require('@modelcontextprotocol/sdk/server/index.js');
const { StdioTransport } = require('@modelcontextprotocol/sdk/server/stdio.js');
const { buildIndex, search } = require('./lib/bm25');
const { loadSkills, watchSkills } = require('./lib/loader');

// ─── Parse CLI args ──────────────────────────────────────────────────────────

const args = process.argv.slice(2);
const skillsDirIdx = args.indexOf('--skills');
const SKILLS_DIR = skillsDirIdx !== -1
  ? path.resolve(args[skillsDirIdx + 1])
  : path.join(__dirname, 'skills');

const verboseIdx = args.indexOf('--verbose');
const VERBOSE = verboseIdx !== -1;

// ─── Boot ────────────────────────────────────────────────────────────────────

let skills = loadSkills(SKILLS_DIR);
let index  = buildIndex(skills.map(s => ({ id: s.id, text: s.searchText })));

if (VERBOSE) {
  process.stderr.write(`[skill-router] Loaded ${skills.length} skills from ${SKILLS_DIR}\n`);
}

// Live reload on file changes
watchSkills(SKILLS_DIR, (updated) => {
  skills = updated;
  index  = buildIndex(skills.map(s => ({ id: s.id, text: s.searchText })));
  if (VERBOSE) {
    process.stderr.write(`[skill-router] Reloaded ${skills.length} skills\n`);
  }
});

// ─── MCP server ──────────────────────────────────────────────────────────────

const server = new Server(
  { name: 'skill-router', version: '1.0.0' },
  { capabilities: { tools: {} } }
);

// Single tool exposed to the AI
const TOOL_DEFINITION = {
  name: 'skill_search',
  description: 'Search your skill library and retrieve the right prompt or instruction set. Use this whenever you need a specific technique, framework, or approach. Query with natural language.',
  inputSchema: {
    type: 'object',
    properties: {
      query: {
        type: 'string',
        description: 'Natural language description of what skill or technique you need. E.g. "write a cold email", "analyse sentiment", "summarise a document"',
      },
      topK: {
        type: 'integer',
        description: 'Number of results to return (default: 3, max: 10)',
        default: 3,
        minimum: 1,
        maximum: 10,
      },
      category: {
        type: 'string',
        description: 'Optional: filter results to a specific category',
      },
    },
    required: ['query'],
  },
};

server.setRequestHandler('tools/list', async () => ({
  tools: [TOOL_DEFINITION],
}));

server.setRequestHandler('tools/call', async (req) => {
  const { name, arguments: args } = req.params;

  if (name !== 'skill_search') {
    return {
      content: [{ type: 'text', text: `Unknown tool: ${name}` }],
      isError: true,
    };
  }

  const query    = (args.query || '').trim();
  const topK     = Math.min(Math.max(parseInt(args.topK) || 3, 1), 10);
  const category = args.category || null;

  if (!query) {
    return {
      content: [{ type: 'text', text: 'Error: query is required.' }],
      isError: true,
    };
  }

  if (skills.length === 0) {
    return {
      content: [{ type: 'text', text: `No skills found in ${SKILLS_DIR}. Add .md files with frontmatter to get started.` }],
    };
  }

  // Filter by category if specified
  let searchableSkills = skills;
  if (category) {
    searchableSkills = skills.filter(s => s.category === category);
    if (searchableSkills.length === 0) {
      return {
        content: [{ type: 'text', text: `No skills found in category "${category}". Available categories: ${[...new Set(skills.map(s => s.category))].join(', ')}` }],
      };
    }
    // Rebuild index for filtered set
    const filteredIndex = buildIndex(searchableSkills.map(s => ({ id: s.id, text: s.searchText })));
    const results = search(filteredIndex, query, topK);
    return formatResults(results, searchableSkills, query);
  }

  const results = search(index, query, topK);
  return formatResults(results, skills, query);
});

/**
 * Format BM25 search results as MCP tool response.
 */
function formatResults(results, skillSet, query) {
  if (results.length === 0) {
    const categories = [...new Set(skillSet.map(s => s.category))];
    return {
      content: [{
        type: 'text',
        text: `No skills matched "${query}".\n\nAvailable categories: ${categories.join(', ')}\nTotal skills indexed: ${skillSet.length}\n\nTry a broader query, or use skill_search with just a keyword.`,
      }],
    };
  }

  const parts = results.map((r, i) => {
    const skill = skillSet.find(s => s.id === r.id);
    if (!skill) return '';

    const header = [
      `## [${i + 1}] ${skill.name}`,
      skill.description ? `*${skill.description}*` : '',
      skill.tags.length ? `Tags: ${skill.tags.join(', ')}` : '',
      `Category: ${skill.category}  |  Score: ${r.score.toFixed(2)}`,
      '',
      '---',
      '',
    ].filter(Boolean).join('\n');

    return header + skill.body;
  });

  const header = `Found ${results.length} skill${results.length > 1 ? 's' : ''} for "${query}":\n\n`;
  return {
    content: [{
      type: 'text',
      text: header + parts.join('\n\n---\n\n'),
    }],
  };
}

// ─── List skills action (utility) ────────────────────────────────────────────

// Bonus: skills/list tool for discovery
const LIST_TOOL = {
  name: 'skill_list',
  description: 'List all available skills grouped by category. Use this to discover what skills are available before searching.',
  inputSchema: {
    type: 'object',
    properties: {
      category: { type: 'string', description: 'Filter to a specific category (optional)' },
    },
  },
};

// Patch tools/list to also include skill_list
server.setRequestHandler('tools/list', async () => ({
  tools: [TOOL_DEFINITION, LIST_TOOL],
}));

server.setRequestHandler('tools/call', async (req) => {
  const { name, arguments: args } = req.params;

  if (name === 'skill_list') {
    let filtered = skills;
    if (args && args.category) {
      filtered = skills.filter(s => s.category === args.category);
    }

    const byCategory = {};
    for (const s of filtered) {
      if (!byCategory[s.category]) byCategory[s.category] = [];
      byCategory[s.category].push(`- **${s.name}** — ${s.description}`);
    }

    const lines = Object.entries(byCategory).map(([cat, items]) =>
      `### ${cat}\n${items.join('\n')}`
    );

    return {
      content: [{
        type: 'text',
        text: `${skills.length} skills available:\n\n${lines.join('\n\n')}`,
      }],
    };
  }

  if (name !== 'skill_search') {
    return {
      content: [{ type: 'text', text: `Unknown tool: ${name}` }],
      isError: true,
    };
  }

  const query    = (args.query || '').trim();
  const topK     = Math.min(Math.max(parseInt(args.topK) || 3, 1), 10);
  const category = args.category || null;

  if (!query) {
    return {
      content: [{ type: 'text', text: 'Error: query is required.' }],
      isError: true,
    };
  }

  if (skills.length === 0) {
    return {
      content: [{ type: 'text', text: `No skills found in ${SKILLS_DIR}. Add .md files to get started.` }],
    };
  }

  let searchableSkills = skills;
  let searchIndex = index;

  if (category) {
    searchableSkills = skills.filter(s => s.category === category);
    if (searchableSkills.length === 0) {
      return {
        content: [{ type: 'text', text: `No skills in category "${category}".` }],
      };
    }
    searchIndex = buildIndex(searchableSkills.map(s => ({ id: s.id, text: s.searchText })));
  }

  const results = search(searchIndex, query, topK);
  return formatResults(results, searchableSkills, query);
});

// ─── Start ───────────────────────────────────────────────────────────────────

async function start() {
  const transport = new StdioTransport();
  await server.connect(transport);
}

if (require.main === module) {
  start().catch(err => {
    process.stderr.write(`[skill-router] Fatal: ${err.message}\n`);
    process.exit(1);
  });
}

module.exports = { start, loadSkills, buildIndex, search };
