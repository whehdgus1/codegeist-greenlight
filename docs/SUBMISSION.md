# Codegeist 2026 submission copy

Paste-ready text for the Devpost form. The app is deployed, the repository is public, the install link is set, and the demo video is public on YouTube; only the Devpost entry itself remains.

---

## Basics

**Project name:** Greenlight

**Tagline (≤140 chars):**
Release readiness for Jira: a score for every version, and the issue or comment behind every point lost.

**Category:** Apps for Software Teams

**Bonus prizes:** Best app with Atlassian MCP *(a submission can win one Grand Prize and one Bonus Prize — the Rovo agent makes "Best Agents" a second option, but one bonus is the realistic target)*

**Built with:** Atlassian Forge, Forge UI Kit, Jira REST API v3, Rovo (rovo:agent), Atlassian MCP (rovo:mcp), Node.js 22, React

**App install link (judges):** [`docs/INSTALL_LINK.txt`](INSTALL_LINK.txt) — paste the full URL stored in that file (Atlassian distribution link: product Jira, sharing with anyone).
**MCP endpoint:** `https://mcp.atlassian.com/forge/67343c47-7904-4672-8f0c-3a5e7c758c54`
**Code repository:** https://github.com/whehdgus1/codegeist-greenlight
**Video:** https://youtu.be/sjdIiCc7wiU

---

## Short description (form field)

Greenlight tells a team whether a Jira version is ready to ship, with a 0–100 score, six named gates, and the specific issue or comment behind every point lost. It works on data teams already have but never read: comment threads where a question went unanswered, issues blocked by other issues, work that joined the version on the last day, tickets nobody owns.

---

## Full description

**The problem**

A release decision is usually made from a board that shows status but not risk, and a chat thread where the decisive question was asked five days ago and never answered. The facts that decide a release — an open Highest-priority issue, a comment nobody replied to, a dependency that is not done, three issues added on the last day with no owner — are all in the tracker, and finding them means reading every issue, comment and link by hand, every time.

**What Greenlight does**

For any fixed version in a Jira project, Greenlight computes a readiness score and a verdict (GO / WATCH / HOLD) from six weighted gates:

| Gate | Weight | Rule |
| --- | --- | --- |
| Blocking work | 30 | unfinished issue at High/Highest priority, or blocked by work that is not done |
| Unanswered questions | 20 | 3+ comments ending in a question with no reply from anyone else |
| Ownership | 15 | 3+ unfinished issues with no assignee |
| Work in flight | 15 | 3+ mid-flight issues making up 25%+ of open work |
| Late scope | 10 | 3+ issues created within 7 days of the release date |
| Freshness | 10 | in-flight issues untouched for 5+ days |

`score = 100 − Σ(weight × penalty)`, with a failing Blocking gate capping the score at 55 and forcing HOLD, and GO requiring 85+ with no failing gate. Every threshold is in one config file and every score is reproducible.

**Four surfaces, one answer**

1. **Project page** — verdict, the six gates with evidence, the unanswered questions with author and age, and a release-note draft generated from the issues actually resolved in that version.
2. **Issue panel** — the same decision filtered to what one issue contributes, so the person who has to act sees their part of it.
3. **Atlassian MCP tools** (`rovo:mcp`) — `ship-readiness`, `release-blockers`, `unanswered-questions`, `release-notes-draft`, callable by any MCP-capable agent, read as the invoking user.
4. **Rovo agent** — "Greenlight Steward", with a prompt that requires quoting receipts instead of writing a summary.

One write path exists: a "Post brief" button that posts the brief as a single Jira comment on the issue the person chose. The app never transitions, assigns, edits or deletes.

**Why rules instead of a language model**

A judge, a release manager or a sceptical engineer can re-derive any score from the tracker. An LLM can be wrong in ways nobody can see; a rule that says "3+ unanswered questions" can be argued with, changed and re-tested. It also means Greenlight needs no AI credits, no API keys and no data egress: it runs entirely on Forge, requests two scopes (`read:jira-work`, `write:jira-work`), stores nothing and calls nothing outside Atlassian.

**Engineering**

- Pure core: scoring, normalisation and rendering have no Forge dependency, so 43 tests run anywhere.
- 52 tests total, including an end-to-end run of the real resolvers and tool functions against a fake Jira (module-mocked `@forge/api`), a manifest contract test (every MCP tool and agent action resolves to a real function handler), and a type-check of the UI Kit frontend against `@forge/react`'s published types.
- `npm run simulate` prints the exact brief the app renders, from a realistic two-version demo dataset, with no Atlassian account.
- Reads run as the user (`asUser`); `asApp` is only a no-user fallback. A 403 surfaces as a readable error, never as an empty "GO".

**What's next**

Per-version trend (is this release getting better or worse?), a config screen for thresholds per site, a `jira:automationAction` to score a version on a schedule, and answer detection by meaning rather than by reply count.

**Testing instructions for judges**

1. Open the install link and install on a Jira site.
2. Create (or pick) a project with at least one unreleased **version** and add a handful of issues to it — ideally including one High-priority issue still in progress, one issue owned by nobody, and one comment that asks a question with no reply.
3. Project → **Greenlight**: the verdict, six gates and evidence appear. Switch versions with the buttons at the top.
4. Open any issue in that version: the right-hand **Greenlight** panel shows what that issue contributes.
5. Press **Post brief on this issue** to see the only write path.
6. Optional: Atlassian Administration → Connected apps → Greenlight → enable tools, then call `https://mcp.atlassian.com/forge/67343c47-7904-4672-8f0c-3a5e7c758c54` from any MCP client and ask *"Can we ship the next version of <PROJECT>?"*

---

## Honest status (do not submit this section — keep it for the checklist)

| Requirement | State |
| --- | --- |
| Forge app code, manifest, tests | done: 52 tests passing, manifest validated with Atlassian's own validator, UI type-checked |
| Deployed app + judges' install link | done: app `67343c47-7904-4672-8f0c-3a5e7c758c54` deployed 2.1.0 to production, installed on the Forge demo site `one-atlas-r1j1o.atlassian.net`; distribution link (Jira, anyone with link) in `docs/INSTALL_LINK.txt` |
| MCP endpoint verified live | **not done** — the endpoint is `https://mcp.atlassian.com/forge/67343c47-7904-4672-8f0c-3a5e7c758c54`; a site admin must enable the tools under *Connected apps* first |
| Rovo agent visible in chat | **not done** — depends on a site with Rovo enabled |
| Demo video on YouTube | done — public: https://youtu.be/sjdIiCc7wiU (2:19; verified public 2026-12-21, lists on the channel's Videos tab and oEmbed returns 200) |
| Public repository | done — https://github.com/whehdgus1/codegeist-greenlight (MIT, no secrets) |
| Devpost entry | **not done** — needs the user's Devpost account |

## Submission checklist (in order)

1. ~~Create a free Atlassian account and a Cloud developer site.~~ done — account registered, Developer Space `cdh9711`, demo site `one-atlas-r1j1o.atlassian.net`.
2. ~~`npm i -g @forge/cli && forge login`.~~ done.
3. ~~`forge register` → commits the real `app.id` into `manifest.yml`.~~ done — `ari:cloud:ecosystem::app/67343c47-7904-4672-8f0c-3a5e7c758c54`.
4. ~~`forge deploy` → `forge install --product Jira --site <site>`.~~ done — 2.1.0 on production, installed on the demo site.
5. Recreate the demo project from `fixtures/demo.mjs` (project `PAY`, versions `2.4.0`/`2.5.0`, twelve issues). — the live demo data is on `MOBL 2.4.0` (see `docs/DEPLOY_STATUS.md`).
6. ~~Record the video with `docs/DEMO_SCRIPT.md`; upload public to YouTube.~~ done — https://youtu.be/sjdIiCc7wiU (public, 2:19).
7. ~~Push the repo to a public GitHub repository (MIT licence, no secrets in it).~~ done — https://github.com/whehdgus1/codegeist-greenlight
8. ~~`forge deploy` → Distribution → **Start sharing** → copy the install link.~~ done — saved in `docs/INSTALL_LINK.txt`.
9. ~~Fill the Video field above.~~ done — https://youtu.be/sjdIiCc7wiU. Then submit on Devpost before **2026-12-22, 12:00 PST (2026-12-23 05:00 KST)**. — **next** (needs the user's Devpost account)
