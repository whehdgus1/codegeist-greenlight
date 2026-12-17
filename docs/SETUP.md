# Setup

Everything here needs one thing asynchronous Greenlight does not: an Atlassian account. Forge itself is free.

## 0. What you need

| Thing | Why | Cost |
| --- | --- | --- |
| Atlassian account with a Cloud developer site | to register, deploy and install the app | free |
| Forge CLI | deploy tool | free (`npm i -g @forge/cli`) |
| Node.js 22+ | CLI and tests | free |
| A Jira project with **versions** and issues assigned to them | the app scores a version | free |

## 1. Sign in

```bash
npm install -g @forge/cli
forge login
```

This opens a browser. If you are on a machine without a browser, create an **API token** at
<https://id.atlassian.com/manage-profile/security/api-tokens> and use it instead:

```bash
export FORGE_EMAIL="you@example.com"
export FORGE_API_TOKEN="<token>"
# the CLI picks these up; no interactive login needed
```

## 2. Register the app

From the project root:

```bash
forge register
```

`forge register` creates the app in your developer account and **writes the real `app.id` into `manifest.yml`**, replacing the placeholder
`ari:cloud:ecosystem::app/00000000-0000-0000-0000-000000000000`. Commit that change.

## 3. Deploy and install

```bash
forge deploy
forge install --product Jira --site <your-site>.atlassian.net --non-interactive
```

`forge install` prints the install URL and installs the app on that site. The app requests two scopes:

- `read:jira-work` — read versions, issues, comments and links;
- `write:jira-work` — post **one** comment when a person presses "Post brief".

If your site is new, open Jira once first and create a project with a version (Project settings → Releases) so the app has something to score.

## 4. Where to look

| Surface | Where |
| --- | --- |
| Project page | Project → **Greenlight** tab (next to your other apps) |
| Issue panel | Open any issue fixed in an unreleased version → right-hand panel |
| MCP tools | Atlassian Administration → Apps → Sites → *your site* → Connected apps → Greenlight → enable tools; endpoint `https://mcp.atlassian.com/forge/<appId>` |
| Rovo agent | Rovo chat → agents → **Greenlight Steward** (after install) |

The `<appId>` is the UUID part of `app.id`.

## 5. Share the app with judges (Codegeist)

```bash
forge deploy
# then: developer.atlassian.com → your app → Distribution → Start sharing
```

Sharing produces a link a judge can use to install the app on their own site. That link is what the Devpost submission asks for.

## 6. Local development

```bash
forge tunnel          # live UI against your site (needs the app installed)
npm run simulate      # no account needed: the rules, on the demo dataset
npm test              # no account needed: 50 tests
```

## Troubleshooting

| Symptom | Cause | Fix |
| --- | --- | --- |
| `forge deploy` fails with an invalid `app.id` | `forge register` was not run in this directory | run `forge register`, commit the new `manifest.yml` |
| Project page shows "no versions" | the project has no Jira versions | create a version and add issues to it |
| 403 on a project | your account cannot browse that project | ask for Browse Projects permission, or try a project you own |
| "Post brief" fails with 403 | the app was installed without `write:jira-work` | `forge install --upgrade` and accept the new scope |
| MCP endpoint returns 401 | external MCP exposure is off for the app | App details → Tools → enable the tools for the site |
| Rovo agent does not appear | Rovo is not enabled on the site, or the app was installed before the agent module | reinstall with `forge install --upgrade`; enable Rovo |
| `forge deploy` says `app should NOT have additional property 'rovo'` | your CLI predates the `app.rovo` metadata | upgrade the CLI (`npm i -g @forge/cli@latest`); if it still fails, comment out the `app.rovo` block in `manifest.yml` — it only becomes mandatory on 2027-01-05 |
| Brief looks stale | it is computed per request | press "Re-check" (issue panel) or reload the project page |
| Numbers differ from a colleague's | different permissions can hide issues | compare as users with the same project access |

## Cost

Nothing in this app spends money: no paid APIs, no LLM credits, no external services, no infrastructure. Forge's free tier is enough for a team.
