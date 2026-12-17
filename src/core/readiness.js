/**
 * The scoring engine.
 *
 * Six gates, each with a stated weight and a one-sentence rule. A gate is
 * `pass`, `warn` or `fail`, and every non-pass gate carries evidence: the issue
 * key, the reason, the age. Nothing here calls the network, and nothing here
 * guesses — if a value is missing the gate says so instead of inventing one.
 *
 * This is the "receipt" half of Greenlight: the score is only worth reading
 * because each point lost can be traced back to a specific issue or comment.
 */
import { DEFAULT_CONFIG, mergeConfig } from './config.js';
import { ageLabel, daysBetween, truncate } from './text.js';

export const GATE_IDS = ['blockers', 'questions', 'ownership', 'inflight', 'churn', 'freshness'];

const STATUS_PENALTY = { fail: 1, warn: 0.5, pass: 0 };

/**
 * Find questions nobody answered: a comment that reads like a question with no
 * later comment from anybody else. Age is measured from the question, not from
 * the issue, so a fresh question never counts as stale.
 */
export function findOpenQuestions(issues, now, config = DEFAULT_CONFIG) {
  const found = [];

  for (const issue of issues) {
    const comments = issue.comments || [];
    for (let i = 0; i < comments.length; i += 1) {
      const comment = comments[i];
      if (!isQuestion(comment.text)) continue;

      const answered = comments.slice(i + 1).some((later) => later.author !== comment.author);
      if (answered) continue;

      const ageDays = daysBetween(comment.created, now);
      found.push({
        issueKey: issue.key,
        issueSummary: issue.summary,
        commentId: comment.id,
        author: comment.author,
        ageDays,
        age: ageLabel(comment.created, now),
        question: truncate(comment.text, 220),
        createdAt: comment.created,
        assignedTo: issue.assignee,
      });
    }
  }

  return found.sort((a, b) => b.ageDays - a.ageDays);
}

function isQuestion(text) {
  if (!text) return false;
  const withoutUrls = text.replace(/https?:\/\/\S+/g, '');
  return withoutUrls.includes('?') && withoutUrls.trim().length > 3;
}

/**
 * Unfinished work that is either high priority or waiting on another issue.
 * One entry per issue, with every reason attached, so "3 blockers" means three
 * things a person has to touch — not three rows.
 */
export function findBlockers(issues, config = DEFAULT_CONFIG) {
  const byKey = new Map();
  const blockerWords = config.blockerPriorities.map((priority) => priority.toLowerCase());

  const add = (issue, reason, kind, relatedKey) => {
    const entry = byKey.get(issue.key) || {
      issueKey: issue.key,
      summary: issue.summary,
      assignee: issue.assignee,
      status: issue.status,
      reasons: [],
    };
    entry.reasons.push({ reason, kind, relatedKey });
    byKey.set(issue.key, entry);
  };

  for (const issue of issues) {
    if (isDone(issue)) continue;

    if (blockerWords.includes(String(issue.priority).toLowerCase())) {
      add(issue, `${issue.priority} priority, still ${issue.status || 'open'}`, 'priority');
    }

    for (const link of issue.links || []) {
      const waitsOnIt = config.blockedLinkWords.some((word) => link.relation.toLowerCase().includes(word));
      if (waitsOnIt && link.otherStatusCategory !== 'done') {
        add(issue, `blocked by ${link.otherKey}, which is not done`, 'dependency', link.otherKey);
      }
    }
  }

  return [...byKey.values()].map((entry) => ({
    ...entry,
    reason: entry.reasons.map((r) => r.reason).join('; '),
  }));
}

/**
 * Build the full brief for one version.
 *
 * @param {object} input
 * @param {{key: string, name?: string}} input.project
 * @param {{name: string, releaseDate?: string|null, released?: boolean}} input.version
 * @param {Array<object>} input.issues  normalised issues fixed in the version
 * @param {string} input.now            ISO timestamp used for every age calculation
 * @param {object} [input.config]
 * @param {string} [input.source]       human-readable provenance, e.g. "live Jira data"
 */
export function buildShipBrief({ project, version, issues, now, config: overrides, source = 'live Jira data' }) {
  const config = mergeConfig(overrides || {});
  const open = issues.filter((issue) => !isDone(issue));
  // A question asked an hour ago is not a risk yet; only questions older than
  // `questionMaxAgeDays` count against the release.
  const questions = findOpenQuestions(issues, now, config).filter(
    (question) => question.ageDays >= config.questionMaxAgeDays,
  );
  const blockers = findBlockers(issues, config);
  const unassigned = open.filter((issue) => !issue.assignee);
  const inFlight = open.filter((issue) => issue.statusCategory === 'indeterminate');
  const churn = open.filter((issue) => withinChurnWindow(issue, version, now, config));
  const stale = inFlight.filter((issue) => daysBetween(issue.updated, now) >= config.staleDays);

  const gates = [
    gate('blockers', 'Blocking work', config.weights.blockers, blockers.length === 0 ? 'pass' : 'fail', {
      pass: 'Nothing high-priority or dependency-blocked is still open',
      fail: `${blockers.length} unfinished ${plural(blockers.length, 'blocker')} in this version`,
      evidence: blockers.map((item) => ({
        issueKey: item.issueKey,
        detail: item.reason,
        summary: item.summary,
        assignee: item.assignee,
      })),
    }),

    gate('questions', 'Unanswered questions', config.weights.questions, severityForCount(questions.length, config.questionFailAt), {
      pass: `No question older than ${config.questionMaxAgeDays} days is waiting on an answer`,
      warn: `${questions.length} unanswered ${plural(questions.length, 'question')} on this version`,
      fail: `${questions.length} unanswered questions are piling up`,
      evidence: questions.slice(0, 5).map((question) => ({
        issueKey: question.issueKey,
        detail: `${question.author} asked ${question.age} ago and nobody replied`,
        quote: question.question,
        commentId: question.commentId,
        assignee: question.assignedTo,
      })),
    }),

    gate('ownership', 'Ownership', config.weights.ownership, severityForCount(unassigned.length, config.unassignedFailAt), {
      pass: 'Every unfinished issue has an owner',
      warn: `${unassigned.length} unfinished ${plural(unassigned.length, 'issue has', 'issues have')} no assignee`,
      fail: `${unassigned.length} unfinished issues have no owner`,
      evidence: unassigned.slice(0, 5).map((issue) => ({
        issueKey: issue.key,
        detail: `${issue.status} with nobody assigned`,
        summary: issue.summary,
      })),
    }),

    gate('inflight', 'Work in flight', config.weights.inflight, severityForInflight(inFlight.length, open.length, config), {
      pass: 'Nothing is still in progress for this release',
      warn: `${inFlight.length} of ${open.length} open issues are still mid-flight`,
      fail: `${inFlight.length} of ${open.length} open issues are still mid-flight`,
      evidence: inFlight.slice(0, 5).map((issue) => ({
        issueKey: issue.key,
        detail: `${issue.status}${issue.assignee ? ` · ${issue.assignee}` : ''}${daysBetween(issue.updated, now) >= config.staleDays ? ` · untouched ${ageLabel(issue.updated, now)}` : ''}`,
        summary: issue.summary,
        assignee: issue.assignee,
      })),
    }),

    gate('churn', 'Late scope', config.weights.churn, severityForCount(churn.length, config.churnFailAt), {
      pass: `No new scope landed within ${config.churnWindowDays} days of the release`,
      warn: `${churn.length} ${plural(churn.length, 'issue')} joined this version inside the last ${config.churnWindowDays} days`,
      fail: `${churn.length} issues joined this version inside the last ${config.churnWindowDays} days`,
      evidence: churn.slice(0, 5).map((issue) => ({
        issueKey: issue.key,
        detail: `created ${ageLabel(issue.created, now)} ago, added to ${version.name}`,
        summary: issue.summary,
      })),
    }),

    gate('freshness', 'Freshness', config.weights.freshness, stale.length === 0 ? 'pass' : 'warn', {
      pass: 'In-flight work is being touched',
      warn: `${stale.length} in-flight ${plural(stale.length, 'issue')} untouched for ${config.staleDays}+ days`,
      evidence: stale.slice(0, 5).map((issue) => ({
        issueKey: issue.key,
        detail: `last updated ${ageLabel(issue.updated, now)} ago`,
        summary: issue.summary,
        assignee: issue.assignee,
      })),
    }),
  ];

  const rawScore = 100 - gates.reduce((lost, g) => lost + g.weight * STATUS_PENALTY[g.status], 0);
  const blockerGate = gates.find((g) => g.id === 'blockers');
  const score = Math.max(0, Math.min(100, blockerGate.status === 'fail' ? Math.min(rawScore, 55) : rawScore));
  const rounded = Math.round(score);
  const anyFail = gates.some((g) => g.status === 'fail');
  const verdict =
    blockerGate.status === 'fail' || rounded < 60
      ? 'hold'
      : rounded >= 85 && !anyFail
        ? 'go'
        : 'watch';

  return {
    schemaVersion: 1,
    project: { key: project.key, name: project.name || project.key },
    version: {
      name: version.name,
      releaseDate: version.releaseDate || null,
      released: Boolean(version.released),
    },
    generatedAt: now,
    source,
    score: rounded,
    verdict,
    headline: headlineFor(verdict, {
      blockers: blockers.length,
      questions: questions.length,
      unassigned: unassigned.length,
      inFlight: inFlight.length,
    }),
    gates,
    gaps: gates
      .filter((g) => g.status !== 'pass')
      .flatMap((g) =>
        g.evidence.map((e) => ({
          gate: g.id,
          gateTitle: g.title,
          severity: g.status,
          ...e,
        })),
      ),
    openQuestions: questions,
    stats: {
      total: issues.length,
      done: issues.length - open.length,
      open: open.length,
      inFlight: inFlight.length,
      unassigned: unassigned.length,
      blockers: blockers.length,
      questions: questions.length,
      lateScope: churn.length,
      stale: stale.length,
    },
  };
}

function gate(id, title, weight, status, copy) {
  const evidence = status === 'pass' ? [] : copy.evidence || [];
  return {
    id,
    title,
    weight,
    status,
    summary: status === 'pass' ? copy.pass : status === 'fail' ? copy.fail : copy.warn,
    evidence,
    evidenceCount: evidence.length,
  };
}

function severityForCount(count, failAt) {
  if (count === 0) return 'pass';
  return count >= failAt ? 'fail' : 'warn';
}

function severityForInflight(inFlight, openCount, config) {
  if (inFlight === 0 || openCount === 0) return 'pass';
  const share = inFlight / openCount;
  return inFlight >= config.inflightFailMin && share >= config.inflightFailRatio ? 'fail' : 'warn';
}

function withinChurnWindow(issue, version, now, config) {
  const reference = version.releaseDate && Date.parse(version.releaseDate) > 0 ? version.releaseDate : now;
  const days = daysBetween(issue.created, reference);
  return days <= config.churnWindowDays;
}

function isDone(issue) {
  return issue.statusCategory === 'done';
}

function plural(count, one, many) {
  if (count === 1) return one;
  return many || `${one}s`;
}

function headlineFor(verdict, counts) {
  const parts = [];
  if (counts.blockers) parts.push(`${counts.blockers} ${plural(counts.blockers, 'blocker')}`);
  if (counts.questions) parts.push(`${counts.questions} unanswered ${plural(counts.questions, 'question')}`);
  if (counts.unassigned) parts.push(`${counts.unassigned} unowned ${plural(counts.unassigned, 'issue')}`);

  if (verdict === 'go') {
    if (parts.length) return `Clear to ship, with ${joinList(parts)} worth a last look.`;
    if (counts.inFlight) {
      return `Clear to ship: no blockers or unanswered questions, ${counts.inFlight} ${plural(counts.inFlight, 'issue is', 'issues are')} still finishing in flight.`;
    }
    return 'Clear to ship: no open blockers, no unanswered questions, every issue owned.';
  }
  if (verdict === 'watch') {
    return `Shippable, but ${joinList(parts) || 'a few gates are soft'} should be settled first.`;
  }
  if (parts.length) return `Hold: ${joinList(parts)} stand between this version and a clean ship.`;
  return `Hold: ${counts.inFlight} ${plural(counts.inFlight, 'issue is', 'issues are')} still in flight.`;
}

function joinList(parts) {
  if (parts.length <= 1) return parts.join('');
  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}

/**
 * What does a single issue contribute to the brief? Used by the issue panel so
 * the person holding one ticket sees exactly their part in the ship decision.
 */
export function issueImpact(brief, issueKey) {
  return brief.gates
    .filter((g) => g.evidence.some((e) => e.issueKey === issueKey))
    .map((g) => ({
      gateId: g.id,
      gateTitle: g.title,
      status: g.status,
      weight: g.weight,
      reasons: g.evidence.filter((e) => e.issueKey === issueKey),
    }));
}
