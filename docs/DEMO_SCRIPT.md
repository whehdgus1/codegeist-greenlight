# Demo video script (target 3:45, hard limit 5:00)

Record **after** the app is deployed and installed on a Jira site with the demo project (see `docs/SETUP.md` and `fixtures/demo.mjs` for the data to recreate: project `PAY`, versions `2.4.0` and `2.5.0`, the twelve issues with their comments and links).

Rules that matter for judging: judges must see the app **working** in Jira, not slides. Keep it to one take per section, cut dead time, no music, and state the problem before the first click.

Speak slowly enough that a subtitled version is possible later.

---

## 0:00 – 0:30 · The problem

**On screen:** the Jira board for `PAY`, scrolled slowly once.

> "This is a normal release two days before it ships. The board looks fine. Everything is either 'In Progress' or 'To Do', and nothing on this screen tells me whether I should ship it.
>
> The things that actually decide this release are scattered: an issue marked Highest that is still open, a question in a comment from three days ago that nobody answered, two issues with no owner. Finding them means reading every issue by hand. That is what Greenlight does instead."

## 0:30 – 0:55 · The verdict

**On screen:** Project → Greenlight tab. Click the tab, let the page load.

> "Greenlight is a Forge app. One tab per project. It picks the next unreleased version and gives it a score out of a hundred and a verdict.
>
> PAY 2.4.0 is at HOLD, 33 out of a hundred. Not because an AI had a feeling, but because four gates failed and each point lost can be traced to a specific issue."

**On screen:** point at the verdict lozenge, the score, the headline sentence.

## 0:55 – 1:50 · The six gates, with receipts

**On screen:** scroll through the gates. Pause on Blocking work.

> "Six gates, fixed weights. Blocking work is thirty points: any unfinished issue at High or Highest priority, or anything blocked by work that is not done. Three here: PAY-812, PAY-790, which is itself blocked by PAY-807, and PAY-815.
>
> Unanswered questions is twenty. This is the one nobody else shows you: Greenlight reads the comment threads. PAY-801, Ana asked three days ago whether the old webhook secret stays valid for twenty-four hours. Nobody replied. That is an open decision sitting inside a release, and it costs points until somebody answers it.
>
> Then ownership, work in flight, late scope and freshness. Each one says what failed and names the issues."

**On screen:** hover/scroll to Unanswered questions, then Ownership.

> "Every line is a receipt: issue key, reason, age, owner. You can check any of them in five seconds, which is the whole point. A score you cannot check is just an opinion."

## 1:50 – 2:15 · The contrast

**On screen:** click the `2.5.0` button next to the version list.

> "Switch to the next version and the same rules say GO, ninety-three. Same project, same team, different state. That is what makes the number useful: it moves when the work moves, not when somebody remembers to update a status."

## 2:15 – 2:40 · The issue panel

**On screen:** open `PAY-812` in a new tab or in the board; show the right-hand Greenlight panel.

> "On the issue itself, the same decision, filtered to this one ticket. Mina can see that her issue is one of the three blockers, that it is Highest priority and still in progress, and that the unanswered question on it belongs to her. That is the difference between a release dashboard and a release decision: it reaches the person who has to act."

## 2:40 – 3:05 · The one write path

**On screen:** in the panel, press **Post brief on this issue**. Show the comment appear in the issue activity.

> "One button writes anything, and it writes one comment: the brief, on the issue you are looking at. No transitions, no reassignment, no silent edits. If a team wants the decision recorded, they record it deliberately."

**On screen:** show the posted comment.

## 3:05 – 3:35 · The same answer for an agent (MCP + Rovo)

**On screen:** a MCP client (or Rovo chat with the Greenlight Steward agent) ask: *"Can we ship PAY 2.4.0?"* Let the answer come back.

> "The same four answers are exposed as Atlassian MCP tools, so an agent can be asked this in chat. It answers with the same receipts, because it calls the same code: ship readiness, blockers, unanswered questions, and a release-note draft built from the issues actually resolved.
>
> The demo here is deliberately boring: the agent does not invent a summary, it quotes the tracker."

## 3:35 – 3:50 · Close

**On screen:** architecture diagram (`docs/architecture.png`) for three seconds, then the repo URL.

> "Greenlight runs entirely on Forge. No external API calls, no AI credits, no data leaving the tenant, two scopes. Rules are deterministic and covered by forty-eight tests, so any score can be re-derived by anyone who disagrees with it.
>
> Greenlight: release readiness with receipts."

---

## Recording checklist

- [ ] App deployed and installed on the site; project page loads in under two seconds
- [ ] Demo project `PAY` recreated: two versions, twelve issues, the three unanswered questions, `PAY-790` blocked by `PAY-807`
- [ ] Rovo agent installed and answering (or have the MCP client connected with tools enabled)
- [ ] Browser zoom at 100%, bookmarks bar hidden, notifications off
- [ ] One take per section; trim pauses in the editor rather than re-recording
- [ ] Upload to YouTube as **public**, title "Greenlight — release readiness for Jira (Codegeist 2026)"
- [ ] Put the link in the Devpost submission form

## If something fails on camera

Do not fake it. Say what happened, show the error the app shows (it is written to be readable), and continue with the next section — the app's error handling is itself part of the product. Record a clean take of that section afterwards and cut it in.
