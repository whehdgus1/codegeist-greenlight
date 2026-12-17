/**
 * A realistic demo dataset.
 *
 * Two versions of the same Jira project, shaped exactly like the REST payload
 * Greenlight receives (ADF descriptions, comment threads, issue links). It is
 * used by the tests and by `npm run simulate`, so the scoring engine can be
 * exercised end to end without a Jira site.
 *
 * PAY 2.4.0 is the messy one (a real blocker plus unanswered questions).
 * PAY 2.5.0 is the calm one, so the version switcher has something to show.
 */

const NOW = '2026-12-17T14:00:00.000Z';

const p = (text) => ({
  type: 'doc',
  version: 1,
  content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
});

const comment = (id, author, created, text) => ({
  id: String(id),
  author: { displayName: author, accountId: `acc-${author.replace(/\W/g, '').toLowerCase()}` },
  created,
  updated: created,
  body: p(text),
});

const STATUS = {
  'To Do': 'new',
  'In Progress': 'indeterminate',
  'In Review': 'indeterminate',
  Blocked: 'indeterminate',
  Done: 'done',
};

function issue({
  key,
  summary,
  type = 'Task',
  status = 'To Do',
  priority = 'Medium',
  assignee = null,
  created,
  updated,
  due = null,
  labels = [],
  points = null,
  description = '',
  comments = [],
  links = [],
}) {
  return {
    id: key.replace('-', ''),
    key,
    fields: {
      summary,
      issuetype: { name: type },
      status: { name: status, statusCategory: { key: STATUS[status] || 'new' } },
      priority: { name: priority },
      assignee: assignee ? { displayName: assignee, accountId: `acc-${assignee.replace(/\W/g, '').toLowerCase()}` } : null,
      reporter: { displayName: 'Release Bot' },
      created,
      updated,
      duedate: due,
      resolutiondate: status === 'Done' ? updated : null,
      labels,
      description: description ? p(description) : null,
      comment: comments.length ? { comments } : undefined,
      issuelinks: links.map((link) => ({
        type: { inward: link.relation, outward: link.relation, name: link.relation },
        ...(link.inward
          ? { inwardIssue: { key: link.otherKey, fields: { summary: link.summary || '', status: { statusCategory: { key: link.otherCategory || 'new' } } } } }
          : { outwardIssue: { key: link.otherKey, fields: { summary: link.summary || '', status: { statusCategory: { key: link.otherCategory || 'new' } } } } }),
      })),
      customfield_10016: points,
      fixVersions: [],
    },
  };
}

const release240 = [
  issue({
    key: 'PAY-812',
    summary: 'Retry queue duplicates refunds when the gateway times out',
    type: 'Bug',
    status: 'In Progress',
    priority: 'Highest',
    assignee: 'Mina Park',
    created: '2026-12-02T09:10:00.000Z',
    updated: '2026-12-16T18:20:00.000Z',
    points: 5,
    description: 'Two retries of the same refund both settle when the gateway times out after the write.',
    comments: [
      comment(33001, 'Mina Park', '2026-12-14T10:15:00.000Z', 'Do we drop the duplicate refund or replay it? I need a decision from payments ops before I change the ledger path.'),
      comment(33002, 'Release Bot', '2026-12-15T08:00:00.000Z', 'Flagged for the 2.4.0 ship review.'),
    ],
  }),
  issue({
    key: 'PAY-790',
    summary: 'Switch ledger writes to the v2 schema',
    priority: 'High',
    status: 'In Progress',
    assignee: 'Jae Kim',
    created: '2026-11-24T11:00:00.000Z',
    updated: '2026-12-15T09:40:00.000Z',
    points: 8,
    description: 'Ledger v2 adds the settlement currency column; writes must move before the reporting change lands.',
    links: [{ relation: 'is blocked by', otherKey: 'PAY-807', summary: 'Provision v2 ledger tables', inward: true, otherCategory: 'indeterminate' }],
  }),
  issue({
    key: 'PAY-807',
    summary: 'Provision v2 ledger tables in staging and production',
    status: 'In Review',
    assignee: 'Jae Kim',
    created: '2026-11-25T09:00:00.000Z',
    updated: '2026-12-16T07:30:00.000Z',
    points: 3,
  }),
  issue({
    key: 'PAY-801',
    summary: 'Webhook signature rotation without downtime',
    type: 'Story',
    status: 'To Do',
    assignee: 'Ana Silva',
    created: '2026-12-05T13:00:00.000Z',
    updated: '2026-12-13T16:45:00.000Z',
    points: 5,
    description: 'Rotate partner webhook secrets on a schedule with no failed deliveries.',
    comments: [
      comment(
        31001,
        'Ana Silva',
        '2026-12-13T16:45:00.000Z',
        'Should we keep the old secret valid for 24h after rotation, or do partners accept a double-signature window?',
      ),
    ],
  }),
  issue({
    key: 'PAY-796',
    summary: 'Alerting thresholds fire on every batch run',
    type: 'Bug',
    status: 'To Do',
    priority: 'Medium',
    assignee: 'Sam Ortiz',
    created: '2026-11-28T12:00:00.000Z',
    updated: '2026-12-10T09:12:00.000Z',
    comments: [
      comment(29001, 'Sam Ortiz', '2026-12-10T09:12:00.000Z', 'Is a 4-minute batch acceptable, or should we only alert past 10 minutes? Nobody has answered the ops question yet.'),
    ],
  }),
  issue({
    key: 'PAY-798',
    summary: 'Refund CSV export drops the currency column',
    type: 'Bug',
    status: 'In Review',
    priority: 'Medium',
    assignee: null,
    created: '2026-12-01T10:00:00.000Z',
    updated: '2026-12-08T15:30:00.000Z',
    points: 2,
  }),
  issue({
    key: 'PAY-793',
    summary: 'Backfill tax rows for Q4 settlements',
    status: 'In Progress',
    assignee: 'Mina Park',
    created: '2026-11-20T08:00:00.000Z',
    updated: '2026-12-09T11:00:00.000Z',
    points: 5,
  }),
  issue({
    key: 'PAY-815',
    summary: 'Add idempotency keys to the payout API',
    type: 'Story',
    status: 'To Do',
    priority: 'High',
    assignee: null,
    created: '2026-12-15T17:20:00.000Z',
    updated: '2026-12-15T17:20:00.000Z',
    points: 8,
  }),
  issue({
    key: 'PAY-802',
    summary: 'Card token migration cleanup',
    status: 'Done',
    assignee: 'Jae Kim',
    created: '2026-11-18T10:00:00.000Z',
    updated: '2026-12-04T14:00:00.000Z',
    points: 3,
  }),
  issue({
    key: 'PAY-805',
    summary: 'Round invoice totals in the settlement currency',
    type: 'Bug',
    status: 'Done',
    priority: 'High',
    assignee: 'Ana Silva',
    created: '2026-11-27T09:30:00.000Z',
    updated: '2026-12-06T12:00:00.000Z',
    points: 2,
  }),
  issue({
    key: 'PAY-809',
    summary: 'Expose settlement delays in the ops dashboard',
    type: 'Story',
    status: 'Done',
    assignee: 'Mina Park',
    created: '2026-11-29T11:00:00.000Z',
    updated: '2026-12-11T10:00:00.000Z',
    points: 3,
  }),
  issue({
    key: 'PAY-811',
    summary: 'Retry policy for partner webhook deliveries',
    status: 'Done',
    assignee: 'Sam Ortiz',
    created: '2026-11-30T10:00:00.000Z',
    updated: '2026-12-12T16:00:00.000Z',
    points: 2,
  }),
];

const release250 = [
  issue({
    key: 'PAY-821',
    summary: 'Settlement timeline API for partner dashboards',
    type: 'Story',
    status: 'Done',
    priority: 'High',
    assignee: 'Ana Silva',
    created: '2026-11-26T10:00:00.000Z',
    updated: '2026-12-15T11:00:00.000Z',
    points: 5,
  }),
  issue({
    key: 'PAY-823',
    summary: 'Cache partner fee schedules for 15 minutes',
    status: 'Done',
    assignee: 'Jae Kim',
    created: '2026-11-28T09:00:00.000Z',
    updated: '2026-12-14T09:30:00.000Z',
    points: 3,
  }),
  issue({
    key: 'PAY-826',
    summary: 'Clarify the refund window in the partner docs',
    status: 'In Review',
    assignee: 'Sam Ortiz',
    created: '2026-11-29T13:00:00.000Z',
    updated: '2026-12-16T15:10:00.000Z',
    points: 1,
  }),
  issue({
    key: 'PAY-828',
    summary: 'Drop unused payout status enum values',
    status: 'Done',
    assignee: 'Mina Park',
    created: '2026-12-02T10:00:00.000Z',
    updated: '2026-12-13T12:20:00.000Z',
    points: 2,
  }),
];

const withVersion = (issue, version) => ({
  ...issue,
  fields: {
    ...issue.fields,
    fixVersions: [{ id: version.id, name: version.name, released: false, archived: false }],
  },
});

export const project = { key: 'PAY', name: 'Payments Platform' };

export const versions = [
  {
    version: {
      id: '10400',
      name: '2.4.0',
      description: 'Refund correctness release',
      released: false,
      archived: false,
      releaseDate: '2026-12-24',
      startDate: '2026-12-03',
      projectId: 10010,
    },
    issues: release240.map((issue) => withVersion(issue, { id: '10400', name: '2.4.0' })),
  },
  {
    version: {
      id: '10500',
      name: '2.5.0',
      description: 'Settlement visibility release',
      released: false,
      archived: false,
      releaseDate: '2027-01-21',
      startDate: '2026-12-08',
      projectId: 10010,
    },
    issues: release250.map((issue) => withVersion(issue, { id: '10500', name: '2.5.0' })),
  },
];

export const now = NOW;
