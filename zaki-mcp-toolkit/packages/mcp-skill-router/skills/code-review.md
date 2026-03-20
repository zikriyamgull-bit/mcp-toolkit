---
name: code-review
description: Systematic code review checklist covering correctness, security, performance, and readability
tags: code-review, engineering, quality, security, performance, pull-request
category: engineering
version: 1.0
---

# Code Review

## Order of review (top to bottom)

Start big, go small. Don't nitpick formatting before checking for correctness.

### 1. Correctness (does it do what it claims?)

- Does the code actually solve the stated problem?
- Are edge cases handled? (null, empty, negative, overflow)
- Are error paths tested, not just the happy path?
- Are async operations handled correctly? (race conditions, promise chains)
- Does it behave correctly at the boundaries of valid input?

### 2. Security

- **SQL injection**: are all DB queries parameterised?
- **XSS**: is user input escaped before rendering to HTML?
- **Auth**: are protected routes/operations actually checking permissions?
- **Secrets**: are API keys, tokens, passwords in env vars (not hardcoded)?
- **Input validation**: is input validated server-side, not just client-side?
- **Dependency audit**: do new packages have known vulnerabilities?

### 3. Performance

- Are there N+1 query patterns? (loop that fires a DB query each iteration)
- Are expensive operations cached where appropriate?
- Is pagination applied to list endpoints?
- Are indexes in place for the queries this code runs?
- Could any operation block the event loop unexpectedly?

### 4. Maintainability

- Can you understand what this does without reading the comments?
- Are functions doing one thing?
- Are variable/function names honest about what they contain/do?
- Is there duplication that should be extracted?
- Are magic numbers replaced with named constants?

### 5. Tests

- Is the coverage proportional to the risk of this code?
- Do tests describe behaviour, not implementation?
- Are tests isolated? (no shared mutable state between tests)
- Do failure messages tell you what broke and why?

## Comment templates

**Blocking issue (must fix before merge):**
> ❌ This will fail when `user` is null — we don't validate before calling `.id`. The user session can expire between the auth check and this line.

**Suggestion (non-blocking):**
> 💡 Consider extracting this into a `formatCurrency(amount, locale)` helper — it's used in three other places and will drift.

**Question (seeking understanding):**
> ❓ Is there a reason we're not using the existing `withRetry` wrapper here? Just want to make sure I'm not missing a constraint.

**Praise (use it — specific praise improves morale and signals what to keep doing):**
> ✅ Clean handling of the partial update case — this was tricky to reason about and the approach is clear.

## When to request changes vs approve with comments

**Request changes if:**
- There's a correctness or security issue
- The approach is fundamentally wrong for the problem
- Tests are missing for critical paths

**Approve with comments if:**
- Issues are style/naming preferences
- Suggestions are improvements, not corrections
- Everything works and is safe — just not how you'd have done it

**Don't block a merge over:**
- Code style (that's what a linter is for)
- Variable naming if it's clear enough
- Your preferred pattern when their pattern also works
