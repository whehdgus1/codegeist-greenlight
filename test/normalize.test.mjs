import test from 'node:test';
import assert from 'node:assert/strict';

import { normalizeIssue, normalizeVersion, isDone } from '../src/core/normalize.js';

const rawIssue = {
  id: '1001',
  key: 'PAY-1',
  fields: {
    summary: '  Duplicate refunds  ',
    issuetype: { name: 'Bug' },
    status: { name: 'In Progress', statusCategory: { key: 'indeterminate' } },
    priority: { name: 'Highest' },
    assignee: { displayName: 'Mina Park', accountId: 'acc-1' },
    created: '2026-12-01T00:00:00Z',
    updated: '2026-12-10T00:00:00Z',
    duedate: '2026-12-20',
    resolutiondate: null,
    labels: ['refunds'],
    description: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Two refunds settle.' }] }] },
    comment: {
      comments: [
        { id: '2', author: { displayName: 'Ana' }, created: '2026-12-05T00:00:00Z', body: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'later' }] }] } },
        { id: '1', author: { displayName: 'Ana' }, created: '2026-12-02T00:00:00Z', body: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'earlier?' }] }] } },
      ],
    },
    issuelinks: [
      {
        type: { inward: 'is blocked by' },
        inwardIssue: { key: 'PAY-2', fields: { summary: 'tables', status: { statusCategory: { key: 'new' } } } },
      },
    ],
    fixVersions: [{ id: '1', name: '2.4.0', released: false }],
    customfield_10016: 5,
  },
};

test('normalizeIssue maps the fields the engine needs', () => {
  const issue = normalizeIssue(rawIssue);
  assert.equal(issue.key, 'PAY-1');
  assert.equal(issue.summary, 'Duplicate refunds');
  assert.equal(issue.statusCategory, 'indeterminate');
  assert.equal(issue.priority, 'Highest');
  assert.equal(issue.assignee, 'Mina Park');
  assert.equal(issue.storyPoints, 5);
  assert.equal(issue.description, 'Two refunds settle.');
  assert.equal(issue.fixVersions[0].name, '2.4.0');
});

test('normalizeIssue sorts comments oldest first', () => {
  const issue = normalizeIssue(rawIssue);
  assert.deepEqual(issue.comments.map((c) => c.id), ['1', '2']);
});

test('normalizeIssue keeps a dangling link readable', () => {
  const issue = normalizeIssue(rawIssue);
  assert.equal(issue.links.length, 1);
  assert.equal(issue.links[0].relation, 'is blocked by');
  assert.equal(issue.links[0].otherKey, 'PAY-2');
  assert.equal(issue.links[0].otherStatusCategory, 'new');
});

test('normalizeIssue tolerates a bare issue payload', () => {
  const issue = normalizeIssue({ key: 'PAY-9', fields: {} });
  assert.equal(issue.statusCategory, 'new');
  assert.equal(issue.priority, 'Medium');
  assert.deepEqual(issue.comments, []);
  assert.equal(isDone(issue), false);
});

test('normalizeVersion marks released versions', () => {
  const version = normalizeVersion({ id: '7', name: '2.3.0', released: true, releaseDate: '2026-12-01', archived: false });
  assert.equal(version.name, '2.3.0');
  assert.equal(version.released, true);
  assert.equal(normalizeVersion({}).released, false);
});

test('normalizeIssue reads the relation from the side the issue is on', () => {
  const raw = {
    key: 'PAY-20',
    fields: {
      issuelinks: [
        {
          type: { inward: 'is blocked by', outward: 'blocks' },
          outwardIssue: { key: 'PAY-21', fields: { summary: 'waits', status: { statusCategory: { key: 'new' } } } },
        },
      ],
    },
  };
  const issue = normalizeIssue(raw);
  assert.equal(issue.links[0].relation, 'blocks');
  assert.equal(issue.links[0].direction, 'outward');
});
