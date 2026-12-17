import test from 'node:test';
import assert from 'node:assert/strict';

import { buildShipBrief, findBlockers, findOpenQuestions, issueImpact } from '../src/core/readiness.js';
import { normalizeIssue } from '../src/core/normalize.js';
import { project, versions, now } from '../fixtures/demo.mjs';

const base = (overrides = {}) => ({
  key: 'PAY-1',
  summary: 'Something',
  type: 'Task',
  status: 'To Do',
  statusCategory: 'new',
  priority: 'Medium',
  assignee: 'Ana',
  created: '2026-12-01T00:00:00Z',
  updated: '2026-12-16T00:00:00Z',
  comments: [],
  links: [],
  ...overrides,
});

const briefFor = (issues) =>
  buildShipBrief({
    project: { key: 'PAY', name: 'Payments' },
    version: { name: '9.9.9', releaseDate: '2026-12-24', released: false },
    issues,
    now,
  });

test('a quiet release scores 100 and is a go', () => {
  const brief = briefFor([
    base({ key: 'PAY-1', status: 'Done', statusCategory: 'done' }),
    base({ key: 'PAY-2', status: 'Done', statusCategory: 'done' }),
  ]);
  assert.equal(brief.score, 100);
  assert.equal(brief.verdict, 'go');
  assert.equal(brief.gaps.length, 0);
});

test('a blocker caps the score at 55 and forces hold', () => {
  const brief = briefFor([base({ key: 'PAY-3', priority: 'Highest', status: 'In Progress', statusCategory: 'indeterminate' })]);
  const blockers = brief.gates.find((g) => g.id === 'blockers');
  assert.equal(blockers.status, 'fail');
  assert.ok(brief.score <= 55, `expected <= 55, got ${brief.score}`);
  assert.equal(brief.verdict, 'hold');
});

test('a single blocker is one entry even when it is also blocked by another issue', () => {
  const issues = [
    base({
      key: 'PAY-4',
      priority: 'High',
      statusCategory: 'indeterminate',
      links: [{ relation: 'is blocked by', otherKey: 'PAY-5', otherStatusCategory: 'indeterminate' }],
    }),
  ];
  const blockers = findBlockers(issues);
  assert.equal(blockers.length, 1);
  assert.equal(blockers[0].reasons.length, 2);
  assert.match(blockers[0].reason, /High priority/);
  assert.match(blockers[0].reason, /blocked by PAY-5/);
});

test('a resolved dependency is not a blocker', () => {
  const issues = [
    base({
      key: 'PAY-6',
      priority: 'Low',
      links: [{ relation: 'is blocked by', otherKey: 'PAY-7', otherStatusCategory: 'done' }],
    }),
  ];
  assert.equal(findBlockers(issues).length, 0);
});

test('questions survive a same-author follow-up but not an answer from someone else', () => {
  const issues = [
    base({
      key: 'PAY-8',
      comments: [
        { id: '1', author: 'Ana', created: '2026-12-14T00:00:00Z', text: 'Which window do we use?' },
        { id: '2', author: 'Ana', created: '2026-12-15T00:00:00Z', text: 'Adding the ticket number: PAY-8?' },
      ],
    }),
    base({
      key: 'PAY-9',
      comments: [
        { id: '3', author: 'Ana', created: '2026-12-13T00:00:00Z', text: 'Should we keep the old secret?' },
        { id: '4', author: 'Sam', created: '2026-12-14T00:00:00Z', text: 'Keep it for 24h.' },
      ],
    }),
  ];
  const open = findOpenQuestions(issues, now);
  assert.deepEqual(open.map((q) => q.issueKey), ['PAY-8', 'PAY-8']);
  assert.equal(open[0].ageDays, 3);
});

test('a question asked hours ago does not count against the release yet', () => {
  const issues = [
    base({
      key: 'PAY-12',
      comments: [{ id: '9', author: 'Ana', created: '2026-12-17T12:00:00Z', text: 'Do we ship today?' }],
    }),
  ];
  const brief = briefFor(issues);
  assert.equal(brief.stats.questions, 0);
  assert.equal(brief.gates.find((g) => g.id === 'questions').status, 'pass');
});

test('questions in a URL are not questions', () => {
  const issues = [
    base({ key: 'PAY-10', comments: [{ id: '5', author: 'Ana', created: '2026-12-10T00:00:00Z', text: 'See https://example.com/a?b=c for the spec' }] }),
  ];
  assert.equal(findOpenQuestions(issues, now).length, 0);
});

test('one issue in flight is a warning, not a failure', () => {
  const brief = briefFor([base({ key: 'PAY-11', status: 'In Review', statusCategory: 'indeterminate' })]);
  const inflight = brief.gates.find((g) => g.id === 'inflight');
  assert.equal(inflight.status, 'warn');
  assert.notEqual(brief.verdict, 'hold');
});

test('a gate failure keeps the verdict from being a go even at a high score', () => {
  const brief = briefFor([
    ...Array.from({ length: 6 }, (_, i) => base({ key: `PAY-2${i}`, status: 'Done', statusCategory: 'done' })),
    base({ key: 'PAY-30', assignee: null }),
    base({ key: 'PAY-31', assignee: null }),
    base({ key: 'PAY-32', assignee: null }),
  ]);
  assert.equal(brief.gates.find((g) => g.id === 'ownership').status, 'fail');
  assert.ok(brief.score >= 80, `expected a high score, got ${brief.score}`);
  assert.equal(brief.verdict, 'watch');
});

test('every gap carries an issue key and a sentence a person can check', () => {
  const fixture = versions[0];
  const brief = buildShipBrief({
    project,
    version: { ...fixture.version, released: false },
    issues: fixture.issues.map(normalizeIssue),
    now,
  });
  assert.ok(brief.gaps.length > 0);
  for (const gap of brief.gaps) {
    assert.match(gap.issueKey, /^PAY-\d+$/);
    assert.ok(gap.detail.length > 5);
    assert.equal(typeof gap.severity, 'string');
  }
});

test('the messy demo version is a hold and the calm one is a go', () => {
  const [messy, calm] = versions.map(({ version, issues }) =>
    buildShipBrief({ project, version, issues: issues.map(normalizeIssue), now }),
  );
  assert.equal(messy.verdict, 'hold');
  assert.equal(messy.score, 33);
  assert.equal(calm.verdict, 'go');
  assert.ok(calm.score >= 90);
});

test('issueImpact names only the gates that mention the issue', () => {
  const fixture = versions[0];
  const brief = buildShipBrief({ project, version: fixture.version, issues: fixture.issues.map(normalizeIssue), now });
  const impacts = issueImpact(brief, 'PAY-812');
  assert.ok(impacts.length >= 1);
  assert.ok(impacts.every((impact) => impact.reasons.every((reason) => reason.issueKey === 'PAY-812')));
  assert.deepEqual(issueImpact(brief, 'PAY-9999'), []);
});

test('an issue that blocks another one is not waiting on it', () => {
  const issues = [
    base({
      key: 'PAY-10',
      priority: 'Low',
      links: [{ relation: 'blocks', direction: 'outward', otherKey: 'PAY-11', otherStatusCategory: 'indeterminate' }],
    }),
  ];
  assert.equal(findBlockers(issues).length, 0);
});
