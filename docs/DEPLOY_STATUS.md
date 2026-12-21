# Deployment status (2026-12-21)

What is live right now, where to look, and what has not been done yet.
No tokens or passwords belong in this file.

## The app

| Field | Value |
| --- | --- |
| App name | Greenlight |
| App id | `ari:cloud:ecosystem::app/67343c47-7904-4672-8f0c-3a5e7c758c54` |
| Developer Space | `cdh9711` (`4e455645-3545-4abb-bc86-fe442baeb05d`) |
| Account | Forge account (Developer Space owner) |
| Environments | development, staging, production (all created by `forge register`) |
| Deployed version | 2.1.0 on development and production |
| Lint / tests | `forge lint` clean · `npm test` 52/52 |

## Where it is installed

| Environment | Site | Installation id |
| --- | --- | --- |
| production | one-atlas-r1j1o.atlassian.net (Jira) | 9989968c-7cca-45c4-a814-0abe629531fa |

The development copy was uninstalled after it was confirmed, so the site shows
one Greenlight. Put it back for tunnel work with
`forge install -e development -p Jira -s one-atlas-r1j1o.atlassian.net`.

`one-atlas-r1j1o.atlassian.net` is the free Forge demo site provisioned with
`forge site provision` for this account. It comes with 25 sample projects; the
Mobile Dev project `MOBL` was given a `2.4.0` release and ten issues so the app
has something to score.

## Demo data on MOBL 2.4.0

Created for the demo video and for a first look at the app. All of it can be
deleted without touching the app:

- version `2.4.0`, unreleased, release date 2026-12-25;
- three resolved issues (MOBL-58, MOBL-59, MOBL-60) for the release-notes draft;
- three issues in progress (MOBL-61, MOBL-62, MOBL-63), MOBL-61/62 at Highest;
- MOBL-64 blocks on MOBL-62 (MOBL-64 is blocked by MOBL-62);
- MOBL-65 and MOBL-66 have no assignee;
- two unanswered questions as comments on MOBL-61 and MOBL-62. They only count
  against the release once they are two days old (`questionMaxAgeDays`), so
  from 2026-12-20 the questions gate moves from pass to warn.

Running the app's own scoring engine against this live data (live capture
2026-12-21) gives:

```
MOBL 2.4.0 — HOLD (28/100)
4 blockers · 2 unanswered questions · 2 unowned · 3 of 7 open in flight
```

It read 38/100 on 2026-12-18, before the two questions on MOBL-61/62 crossed
the 2-day `questionMaxAgeDays` threshold; they now count and the Unanswered
questions gate reads WARN.

## What is still missing

1. **A real Jira Cloud site.** The demo site is a developer sandbox; a site the
   user names and owns (free) is what the submission and any outside tester
   should see. Install with
   `forge install -p Jira -s <site>.atlassian.net --non-interactive`.
2. **Installation link for other admins.** Generated in the Developer Console,
   which needs a signed-in browser session:
   https://developer.atlassian.com/console/myapps/67343c47-7904-4672-8f0c-3a5e7c758c54/manage/distribution
3. **Rovo agent and MCP tools.** Both modules deploy, but a site admin has to
   enable the app under *Connected apps* before the MCP endpoint
   `https://mcp.atlassian.com/forge/67343c47-7904-4672-8f0c-3a5e7c758c54`
   answers, and Rovo has to be available on the site for the Steward agent.
4. **Devpost submission** — the demo video is public on YouTube
   (https://youtu.be/sjdIiCc7wiU, 2:19); submitting needs the user's Devpost
   account.
