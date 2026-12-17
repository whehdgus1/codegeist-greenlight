---
name: greenlight-release-readiness
description: Ask a Jira site's Greenlight app whether a version is ready to ship, what is blocking it, which questions are unanswered, and draft release notes — with issue keys and comment ids as evidence. Use when someone asks "can we ship", "what is blocking the release", "who owes us an answer before we ship", or wants release notes for a Jira version.
---

# Greenlight release readiness

Greenlight is a Forge app installed on a Jira site. It exposes four read-only tools over the Atlassian MCP server:

| Tool | Answers |
| --- | --- |
| `ship-readiness` | the 0–100 score, verdict (GO/WATCH/HOLD) and the six gates with evidence |
| `release-blockers` | every gap, with issue key, reason and owner; filter by `severity` (`fail`, `warn`, `all`) |
| `unanswered-questions` | questions in comments nobody replied to: who asked, how old, who owns the issue |
| `release-notes-draft` | release notes built from the issues resolved in the version, plus known issues |

## Connecting

Endpoint: `https://mcp.atlassian.com/forge/<appId>` (the UUID from the app's `ari:cloud:ecosystem::app/<appId>`).

Before it works, a site admin must enable the app's tools: Atlassian Administration → Apps → Sites → *site* → Connected apps → Greenlight → Tools → enable. The client then completes an OAuth consent screen limited to sites where the app is installed.

Any MCP client that supports remote HTTP servers can connect:

```bash
claude mcp add --transport http greenlight https://mcp.atlassian.com/forge/<appId>
```

## How to use the tools well

1. **Always call `ship-readiness` first.** It names the version it scored. If the person did not name a version, the tool picks the next unreleased one — say which one you used.
2. **Pass `projectKey`** (for example `PAY`). `versionName` is optional; omitting it is usually right before a release.
3. **Quote the receipts.** The tool returns issue keys, owners and comment ages. Repeat them; do not paraphrase a score into "looks risky".
4. **Do not re-rank the gates.** The weights are the product owner's decision. Report the verdict; if asked to argue with it, cite which gate failed and why.
5. **`severity: "fail"`** is the right filter when someone asks only what is *blocking*; `all` includes warnings.
6. **`unanswered-questions` with `minAgeDays: 2`** is the useful default for a standup: it drops questions asked minutes ago.
7. **Never claim you changed anything.** These tools are read-only; posting a brief is a human action inside Jira.

## Reading the answer

```
PAY 2.4.0 — HOLD (33/100)
Hold: 3 blockers, 2 unanswered questions and 2 unowned issues stand between this version and a clean ship.

Gates
- [FAIL] Blocking work (30) — 3 unfinished blockers in this version
    · PAY-812 — Highest priority, still In Progress
- [WARN] Unanswered questions (20) — 2 unanswered questions on this version
    · PAY-801 — Ana Silva asked 3d ago and nobody replied — "Should we keep the old secret valid for 24h…"
Receipts: 12 issues scanned · 4 done · 8 open · 2 unanswered questions · 3 blockers · 2 unowned
```

- `[PASS] / [WARN] / [FAIL]` are per gate; `warn` costs half the gate's weight.
- `HOLD` means a blocker is open or the score is under 60. `WATCH` means shippable but something is soft. `GO` requires 85+ and no failing gate.
- The `Receipts:` line is the denominator: how much work the score was computed over. A score over four issues is weaker evidence than a score over forty.

## When a tool fails

The tools answer with a sentence, not a stack trace: `Greenlight could not answer: <reason>. Nothing was changed in Jira.` Relay the reason. If it is a 403, the person may lack Browse permission on that project; if it is "projectKey is required", ask for the project key.
