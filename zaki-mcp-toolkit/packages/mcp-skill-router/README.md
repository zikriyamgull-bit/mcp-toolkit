# skill-router

**One MCP tool for your entire prompt library.**

Instead of injecting all your system prompts and skill instructions into context, `skill-router` lets the AI search for what it needs on demand. Add a skill file, get BM25-powered retrieval. Zero config.

```
npm install skill-router
```

---

## The problem

Prompt libraries grow. Teams accumulate hundreds of skill instructions — writing frameworks, analysis templates, coding standards, communication guides. The two bad options:

1. **Inject everything** — context bloat, slower responses, confused AI
2. **Manually manage** — you pick the right skill every time, which defeats the point

`skill-router` gives the AI a search tool. It asks for what it needs, gets exactly that, and nothing else touches the context window.

```
Before: 200 skill files × ~500 tokens = 100,000 tokens in context
After:  1 search tool = ~200 tokens + the one skill retrieved (~500 tokens)
```

---

## Quick start

### 1. Install

```bash
npm install skill-router
```

### 2. Add your skills

Create a `skills/` directory and add `.md` files with optional frontmatter:

```markdown
---
name: cold-email-writing
description: Write high-converting cold emails using the PAS and AIDA frameworks
tags: email, copywriting, outreach, sales
category: writing
---

# Cold Email Writing

A cold email has one job: get a reply...

[rest of your skill content]
```

Frontmatter is optional. Without it, `skill-router` uses the filename as the skill name and the first heading as the description.

### 3. Add to Claude Desktop

Edit `~/Library/Application Support/Claude/claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "skill-router": {
      "command": "npx",
      "args": ["-y", "skill-router", "--skills", "/path/to/your/skills"]
    }
  }
}
```

Restart Claude Desktop. The AI now has `skill_search` and `skill_list` available.

### 4. Use it

```
You: Write a cold email to the CTO of a 50-person SaaS company about our API product.

Claude: [calls skill_search(query: "cold email writing outreach")]
        → Retrieves cold-email-writing.md (score: 8.4)
        [uses PAS framework from the skill to write the email]
```

The AI found the right skill in under 5ms. Your other 199 skills never touched the context.

---

## Skill file format

Skills are Markdown files. Frontmatter is parsed if present.

```markdown
---
name: skill-name                              # display name (optional, defaults to filename)
description: One-line description             # shown in search results (optional)
tags: tag1, tag2, tag3                        # improves search accuracy (optional)
category: writing                             # for filtering (optional, defaults to "general")
version: 1.0                                  # (optional)
---

[Your skill content in Markdown]
```

**Supported categories:** `writing`, `engineering`, `strategy`, `analysis`, `communication`, `research`, `general`

Or any category you define — `skill-router` doesn't enforce a fixed list.

---

## How search works

`skill-router` uses **Okapi BM25** — the same algorithm behind Google, Elasticsearch, and Wikipedia search.

Three factors determine ranking:

1. **Term frequency** — how often does the query term appear in the skill?
2. **Document frequency** — rare terms score higher than common ones
3. **Length normalisation** — short focused skills score higher than padded ones for the same content

This means a skill titled "cold-email-writing" with "email", "outreach", and "conversion" in its description will rank reliably above a generic "writing" skill when someone queries "cold email for sales outreach."

---

## MCP tools exposed

### `skill_search`

Search the skill library with natural language.

```
skill_search({
  query:    "write a cold email",   // required
  topK:     3,                      // optional, default 3
  category: "writing"               // optional filter
})
```

Returns: the matching skills with their full content, ranked by relevance.

### `skill_list`

List all available skills grouped by category. Use for discovery.

```
skill_list({
  category: "engineering"           // optional filter
})
```

---

## Live reload

`skill-router` watches your skills directory for changes. Add, edit, or delete skill files and the search index updates automatically — no server restart needed.

---

## Advanced: multiple skill directories

Run separate instances for different skill collections:

```json
{
  "mcpServers": {
    "writing-skills": {
      "command": "npx",
      "args": ["-y", "skill-router", "--skills", "/skills/writing"]
    },
    "engineering-skills": {
      "command": "npx",
      "args": ["-y", "skill-router", "--skills", "/skills/engineering"]
    }
  }
}
```

---

## Bundled example skills

The package ships with three example skills to get you started:

- `cold-email-writing.md` — PAS/AIDA frameworks for cold outreach
- `code-review.md` — systematic review checklist (correctness, security, performance)
- `market-research.md` — TAM/SAM/SOM, Porter's Five Forces, customer signal sources

Copy them to your own skills directory and edit freely.

---

## Pairing with mcp-lean

If you're also managing a large MCP tool set, pair `skill-router` with [mcp-lean](https://github.com/your/mcp-lean) for token compression on tool listings. Together they handle both sides of the context bloat problem:

- `mcp-lean` — compresses tool definitions (85% token reduction)
- `skill-router` — lazy-loads prompt skills on demand

---

## Requirements

- Node.js ≥ 18
- `@modelcontextprotocol/sdk` (peer dependency)

---

## Licence

MIT
