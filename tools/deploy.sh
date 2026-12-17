#!/usr/bin/env bash
# Deploy Greenlight to a Jira site.
#
# Needs either `forge login` already done, or FORGE_EMAIL + FORGE_API_TOKEN exported.
#
#   JIRA_SITE=your-site.atlassian.net ./tools/deploy.sh
#
# Steps: register (first run only) -> validate manifest -> deploy -> install.
set -euo pipefail
cd "$(dirname "$0")/.."

command -v forge >/dev/null || { echo "Forge CLI missing: npm i -g @forge/cli"; exit 1; }
: "${JIRA_SITE:?set JIRA_SITE=your-site.atlassian.net}"

if grep -q "00000000-0000-0000-0000-000000000000" manifest.yml; then
  echo "First run: registering the app (this writes the real app.id into manifest.yml)"
  forge register
else
  echo "app.id already registered"
fi

node tools/validate-manifest.mjs
npm test --silent >/dev/null && echo "tests ok"

forge deploy
forge install --product Jira --site "$JIRA_SITE" --non-interactive

APP_ID=$(grep -E "^\s+id: ari:cloud:ecosystem::app/" manifest.yml | head -1 | sed 's/.*app\///' | tr -d ' ')
cat <<EOF

Installed. Next:
  1. Jira -> your project -> Greenlight tab          (the project page)
  2. Open an issue in an unreleased version          (the issue panel)
  3. MCP endpoint: https://mcp.atlassian.com/forge/$APP_ID
     enable it: Atlassian Administration -> Apps -> Sites -> $JIRA_SITE -> Connected apps -> Greenlight -> Tools
  4. Judges' install link: developer.atlassian.com -> your app -> Distribution -> Start sharing
EOF
