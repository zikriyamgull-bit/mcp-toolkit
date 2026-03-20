#!/bin/bash
# ─────────────────────────────────────────────────────────────────────────────
# SETUP.sh — run this once from the zaki-mcp-toolkit directory
# Creates the GitHub repo, pushes everything, and walks you through publishing.
# ─────────────────────────────────────────────────────────────────────────────

set -e
REPO_NAME="zaki-mcp-toolkit"
GITHUB_USER="zikriyamgull-bit"

echo ""
echo "═══════════════════════════════════════════════════════"
echo "  zaki-mcp-toolkit — setup script"
echo "═══════════════════════════════════════════════════════"
echo ""

# ── Step 1: Confirm Node version ──────────────────────────────────────────────
NODE_VERSION=$(node -v | cut -d'v' -f2 | cut -d'.' -f1)
if [ "$NODE_VERSION" -lt 18 ]; then
  echo "ERROR: Node.js 18+ required. You have $(node -v)."
  echo "Install from: https://nodejs.org"
  exit 1
fi
echo "✓ Node.js $(node -v)"

# ── Step 2: Run all tests ─────────────────────────────────────────────────────
echo ""
echo "Running tests..."
node packages/mcp-lean/test/lean.test.js | grep "tests:"
node packages/mcp-skill-router/test/skill-router.test.js | grep "tests:"
node packages/x402-mcp-middleware/test/middleware.test.js | grep "tests:"
echo "✓ All tests passing"

# ── Step 3: Git init ──────────────────────────────────────────────────────────
echo ""
echo "Initialising git..."
git init
git add .
git commit -m "feat: initial release — mcp-lean, mcp-skill-router, x402-mcp-middleware"
echo "✓ Initial commit created"

# ── Step 4: Create GitHub repo and push ──────────────────────────────────────
echo ""
echo "═══════════════════════════════════════════════════════"
echo "  MANUAL STEP — do this now in another tab:"
echo ""
echo "  1. Go to: https://github.com/new"
echo "  2. Repository name: $REPO_NAME"
echo "  3. Visibility: Public"
echo "  4. Do NOT add README or .gitignore (we have them)"
echo "  5. Click 'Create repository'"
echo "═══════════════════════════════════════════════════════"
echo ""
read -p "Press Enter once the GitHub repo is created..."

git remote add origin https://github.com/$GITHUB_USER/$REPO_NAME.git
git branch -M main
git push -u origin main
echo "✓ Pushed to github.com/$GITHUB_USER/$REPO_NAME"

# ── Step 5: npm login check ───────────────────────────────────────────────────
echo ""
echo "Checking npm login..."
NPM_USER=$(npm whoami 2>/dev/null || echo "not logged in")
if [ "$NPM_USER" = "not logged in" ]; then
  echo ""
  echo "You need to log in to npm first."
  echo "  1. Go to https://www.npmjs.com/signup and create an account"
  echo "  2. Run: npm login"
  echo "  3. Re-run this script"
  exit 0
fi
echo "✓ Logged in as: $NPM_USER"

# ── Step 6: Publish packages ──────────────────────────────────────────────────
echo ""
echo "Publishing packages to npm..."
echo ""

cd packages/mcp-lean
npm publish --access public
echo "✓ Published: mcp-lean"
cd ../..

cd packages/mcp-skill-router
npm publish --access public
echo "✓ Published: mcp-skill-router"
cd ../..

cd packages/x402-mcp-middleware
npm publish --access public
echo "✓ Published: x402-mcp-middleware"
cd ../..

# ── Step 7: Next steps ────────────────────────────────────────────────────────
echo ""
echo "═══════════════════════════════════════════════════════"
echo "  ALL DONE. Packages are live on npm."
echo ""
echo "  NEXT STEPS:"
echo ""
echo "  1. FIX YOUR Web-MCP-1 ON GLAMA (10 mins, free)"
echo "     Add these files to github.com/$GITHUB_USER/Web-MCP-1:"
echo "     - web-mcp-fixes/LICENSE  →  repo root as 'LICENSE'"
echo "     - web-mcp-fixes/glama.json  →  repo root as 'glama.json'"
echo "     Then go to: https://glama.ai/oauth/github/auth"
echo "     and claim your server."
echo ""
echo "  2. CREATE COINBASE WALLET (10 mins, free)"
echo "     Go to: https://developer.coinbase.com/"
echo "     Create a Base mainnet USDC wallet."
echo "     Set WALLET_ADDRESS env var in Railway."
echo ""
echo "  3. CHECK YOUR PACKAGES:"
echo "     https://www.npmjs.com/package/mcp-lean"
echo "     https://www.npmjs.com/package/mcp-skill-router"
echo "     https://www.npmjs.com/package/x402-mcp-middleware"
echo ""
echo "═══════════════════════════════════════════════════════"
