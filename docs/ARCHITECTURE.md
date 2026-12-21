# Architecture

## The shape of the thing

```
Jira Cloud ──REST v3 (asUser)──▶ src/jira/client.js ──▶ src/core/normalize.js
                                                               │
                                                               ▼
                                            src/core/readiness.js  (pure rules)
                                                               │
                                        ┌──────────────────────┴──────────────────────┐
                                        ▼                                             ▼
                             src/core/render.js + notes.js                     brief object
                                        │                                             │
        ┌───────────────────────────────┼──────────────────────┬──────────────────────┤
        ▼                               ▼                      ▼                      ▼
  jira:projectPage              jira:issuePanel          rovo:mcp tools          rovo:agent
   (UI Kit native)              (UI Kit native)        (4 action functions)   (same 4 actions)
        │
        └── postBrief ──▶ one Jira comment (the only write)
```

Three properties are deliberate:

1. **The core is pure.** `src/core/*` imports nothing from Forge and does no I/O. That is why 43 of the 52 tests can run anywhere with no account, and why the thresholds are testable rather than aspirational.
2. **One snapshot per request.** `src/jira/snapshot.js` resolves a project + version into `{project, version, versions, issues, brief}`. Every consumer renders from that, so the page and the chat answer cannot drift.
3. **The UI holds no rules.** `src/frontend/index.jsx` renders what the resolver returns and calls `postBrief` when a person presses a button. There is no client-side scoring to get out of step with the server.

## Module contracts

### `src/jira/client.js`

| Function | Purpose |
| --- | --- |
| `listVersions(projectKey)` | `GET /rest/api/3/project/{key}/versions`, archived versions dropped |
| `searchIssues(jql)` | `POST /rest/api/3/search/jql`; on 400/404/405/410 retries the legacy `GET /rest/api/3/search` so the app works on older tenants |
| `getIssue(issueKey)` | one issue with the fields the rules need |
| `postComment(issueKey, adf)` | the only write |
| `issuesInVersionJql(projectKey, versionName)` | quotes the version name safely |

Every call goes through `requestWithIdentity`: `api.asUser()` first, `api.asApp()` only when the user identity is absent (401/403 in a no-user context such as an automation). A 403 that a user genuinely lacks permission for therefore surfaces as an error with a readable message rather than an empty, healthy-looking brief.

Fields requested: `summary, status, priority, assignee, reporter, issuetype, created, updated, duedate, resolutiondate, labels, comment, issuelinks, description, fixVersions, customfield_10016` (story points).

### `src/core/normalize.js`

`normalizeIssue(raw)` returns the only issue shape the rules know:

```js
{
  key, summary, type, status, statusCategory,   // statusCategory: 'new' | 'indeterminate' | 'done'
  priority, assignee, assigneeId, reporter,
  created, updated, dueDate, resolutionDate,
  labels, storyPoints, description,             // description: ADF flattened to text
  fixVersions: [{id, name, released}],
  comments: [{id, author, created, text}],      // sorted oldest first
  links: [{relation, direction, otherKey, otherSummary, otherStatusCategory}]
}
```

`adfToText` degrades unknown node types to their children instead of throwing: one unfamiliar node from a future Jira release must not blank out a whole issue. Comments without a `created` timestamp are dropped, because every age Greenlight reports depends on it.

### `src/core/readiness.js`

| Function | Contract |
| --- | --- |
| `findOpenQuestions(issues, now, config)` | a comment with a `?` and no later comment from a *different* author; age measured from the comment |
| `findBlockers(issues, config)` | one entry per issue, with all reasons attached (`priority`, `dependency`) |
| `buildShipBrief({project, version, issues, now, config, source})` | the brief described below |
| `issueImpact(brief, issueKey)` | the gates whose evidence names that issue |

The brief is a plain JSON object: `{schemaVersion, project, version, generatedAt, source, score, verdict, headline, gates[6], gaps[], openQuestions[], stats}`. `gaps` is the flattened evidence of every non-passing gate, each with `{gate, gateTitle, severity, issueKey, detail, summary, assignee, quote?, commentId?}`.

**Scoring.** Each gate returns `pass`, `warn` or `fail`; the penalty is `0`, `0.5` or `1` times the gate weight (weights total 100). Then:

```
score    = clamp(100 - Σ weight × penalty, 0, 100)
score    = min(score, 55)   if the Blocking work gate failed
verdict  = 'hold'  if blockers failed or score < 60
         | 'go'    if score ≥ 85 and no gate failed
         | 'watch' otherwise
```

**Why the two extra rules.** Without the cap, a release with one open blocker and everything else perfect would score 70 and read as "mostly fine", which is exactly the judgement that ships bugs. Without the `no failing gate` rule, a version with three unowned issues could still be called GO because warnings are cheap.

### `src/resolvers/index.js`

`bootstrap` and `refresh` are the same function under two names (`refresh` exists so the frontend can re-fetch with a chosen version without a second code path). The resolver decides the mode from `context.extension.issue`: present on an issue panel, absent on a project page.

`postBrief` takes `{issueKey, projectKey?, versionName?}`, rebuilds the brief server-side (so a stale page cannot post stale numbers), renders it, converts it to ADF and posts one comment.

Errors never throw to the UI: they return `{ok: false, error: {message, code}}`, which the frontend renders as a `SectionMessage` with the real reason. An empty list of issues is never presented as a healthy release — a project with no versions gets an explicit message instead.

### `src/actions/index.js`

Four functions with the same signature Forge uses for `rovo:mcp` tools and `rovo:agent` actions: `async function (payload)`. Each returns **text**, capped at 6,000 characters, and each catches its own failure and returns a sentence a person can read:

```
Greenlight could not answer: 404 Issue does not exist. Nothing was changed in Jira.
```

Returning text rather than JSON is a decision: an agent quoting `PAY-812 — Highest priority, still In Progress` can be checked against the tracker, while an agent paraphrasing `{"severity":"fail"}` cannot.

Inputs accept both `payload.projectKey` and `payload.inputs.projectKey`, because action payloads have been passed both ways across Forge releases.

## Manifest

```yaml
modules:
  jira:issuePanel      resource: main · render: native · resolver: resolver
  jira:projectPage     resource: main · render: native · resolver: resolver
  rovo:mcp             key: greenlight-mcp · tools: [ship-readiness, release-blockers,
                                 unanswered-questions, release-notes-draft]
  rovo:agent           key: greenlight-steward · actions: (the same four)
  action × 4           actionVerb: GET · typed inputs · descriptions written for an agent
  function × 5         resolver + one per action
permissions:
  scopes: [read:jira-work, write:jira-work]
app:
  rovo: {tag: greenlit, description: …, keywords: […]}
```

`test/manifest.test.mjs` enforces the parts a failed deploy would otherwise teach us: every MCP tool and agent action names an existing action, every action names an existing function, every handler is exported from `src/index.js`, the Rovo prompt resource is on disk, `app.rovo` respects Atlassian's length limits, and the app requests exactly two scopes.

## Privacy and data handling

- **No egress.** The app makes no calls outside the Atlassian APIs, so no issue text, comment or person ever leaves the tenant. There is nothing to configure: no external fetch permissions are requested.
- **User-scoped reads.** A viewer sees only what their own permissions allow; an agent acting for a person inherits that person's access.
- **No storage.** Greenlight keeps no database, no cache and no per-issue state. Every render is computed from the tracker at that moment, which is what makes "the score is current" true.
- **Minimum write.** One comment, on an issue the person named, with text they already read. No transitions, no assignments, no field edits, no deletions.
- **No secrets.** No API keys, no tokens, no external accounts.

## Failure modes and what the app does

| Situation | Behaviour |
| --- | --- |
| Project has no versions | `{code: 'NO_VERSIONS'}` with a sentence telling the person to create a version in Jira releases |
| Requested version does not exist | Falls back to the next unreleased version and says which one was used |
| Issue is in no unreleased version | Issue panel still renders, explains that the issue does not affect a ship decision, and shows the project's next version |
| User lacks read access | 403 surfaces as "could not read this release" with the HTTP reason; never an empty GO |
| New search endpoint unavailable | Legacy `/search` fallback |
| Unknown ADF node | Node's children are used; the issue still appears |
| Comment without a timestamp | Dropped from question detection rather than aged as "today" |
| MCP tool called without `projectKey` | Text answer saying the key is required; nothing is read or written |

## What I would build next

1. **Per-version trend** — store the last N briefs (Forge storage) and show whether a release is getting better or worse.
2. **Config screen** — expose `config.js` thresholds per site (`jira:adminPage`) so a team can say "our definition of late scope is 3 days".
3. **Automation module** — a `jira:automationAction` so a version can be scored on a schedule and the brief posted to Slack or a Confluence page.
4. **Answer detection by meaning** — today a reply is any later comment from another person; a classifier (Rovo) could tell an answer from a shrug, with the same rule/evidence discipline.
