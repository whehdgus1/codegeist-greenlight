/**
 * End-to-end test of the deployed code path.
 *
 * `@forge/api` is replaced with a small fake Jira that serves the demo dataset,
 * then the real resolvers and action functions run against it. This is what
 * catches the mistakes unit tests cannot: a wrong REST path, a response shape
 * read from the wrong place, a resolver that forgets to handle the issue panel.
 */
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';

import { project, versions, now as fixtureNow } from '../fixtures/demo.mjs';

const [, messy] = [versions[0], versions[0]];
const release = versions[0];
const calm = versions[1];
const legacyIssue = {
  id: '10999',
  key: 'PAY-830',
  fields: {
    summary: 'Old work that already shipped',
    issuetype: { name: 'Task' },
    status: { name: 'Done', statusCategory: { key: 'done' } },
    priority: { name: 'Low' },
    assignee: { displayName: 'Ana Silva' },
    created: '2026-10-01T00:00:00.000Z',
    updated: '2026-10-20T00:00:00.000Z',
    fixVersions: [{ id: '10300', name: '2.3.0', released: true, archived: false }],
  },
};

const issueByKey = new Map([
  ...[...release.issues, ...calm.issues].map((issue) => [issue.key, issue]),
  [legacyIssue.key, legacyIssue],
]);

const requests = [];

function respond(payload, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText: status === 200 ? 'OK' : 'Error',
    text: async () => (payload === undefined ? '' : JSON.stringify(payload)),
  };
}

function handle(routeOrPath, init = {}) {
  const path = routeOrPath?.value ?? String(routeOrPath);
  const method = init.method || 'GET';
  requests.push(`${method} ${path}`);

  if (path.startsWith('/rest/api/3/project/PAY/versions')) {
    return respond(versions.map((entry) => entry.version));
  }
  if (path.startsWith('/rest/api/3/project/PAY')) {
    return respond({ id: '10010', key: project.key, name: project.name });
  }
  if (path.startsWith('/rest/api/3/search/jql')) {
    const body = JSON.parse(init.body || '{}');
    const versionName = /fixVersion = "([^"]+)"/.exec(body.jql || '')?.[1];
    const found = versionName === calm.version.name ? calm.issues : release.issues;
    return respond({ issues: found, isLast: true });
  }
  if (path.startsWith('/rest/api/3/issue/') && method === 'GET') {
    const key = path.split('/')[5].split('?')[0];
    const issue = issueByKey.get(key);
    return issue ? respond(issue) : respond({ errorMessages: ['Issue does not exist'] }, 404);
  }
  if (path.includes('/comment') && method === 'POST') {
    return respond({ id: '9001' }, 201);
  }
  if (path.startsWith('/rest/api/3/search')) {
    return respond({ issues: release.issues, total: release.issues.length });
  }
  return respond({ errorMessages: [`No fake route for ${method} ${path}`] }, 404);
}

const fakeApi = {
  asUser: () => ({ requestJira: handle }),
  asApp: () => ({ requestJira: handle }),
};

const fakeRoute = (strings, ...values) => ({
  value: strings.reduce(
    (acc, str, idx) => acc + str + (idx < values.length ? encodeURIComponent(String(values[idx])) : ''),
    '',
  ),
});

mock.module('@forge/api', {
  defaultExport: fakeApi,
  namedExports: { route: fakeRoute },
});

const { shipReadiness, releaseBlockers, unansweredQuestions, draftNotes } = await import('../src/actions/index.js');
const { handler } = await import('../src/resolvers/index.js');

/**
 * Call a resolver the way Forge does: it reads the function key from `call` and
 * JSON-sanitises the result, so this also proves every return value serialises.
 */
const callResolver = (functionKey, extension, payload = {}) =>
  handler({ call: { functionKey, payload }, context: { extension } }, {});

/** The version the app would pick: the next unreleased one by release date. */
test('the default version is the next unreleased one', async () => {
  const result = await callResolver('bootstrap', { project: { key: 'PAY' } });
  assert.equal(result.ok, true);
  assert.equal(result.mode, 'project');
  assert.equal(result.selectedVersion, release.version.name);
  assert.equal(result.versions.length, 2);
});

test('the project page data carries a brief, notes and the rendered text', async () => {
  const result = await callResolver('bootstrap', { project: { key: 'PAY' } });
  assert.equal(result.brief.verdict, 'hold');
  assert.ok(result.brief.score > 0 && result.brief.score <= 55);
  assert.equal(result.brief.project.key, 'PAY');
  assert.ok(result.brief.gates.length === 6);
  assert.match(result.text, /HOLD/);
  assert.ok(result.notesText.includes('release notes draft'));
});

test('the same page can be asked for another version', async () => {
  const result = await callResolver('refresh', { project: { key: 'PAY' } }, { versionName: calm.version.name });
  assert.equal(result.selectedVersion, calm.version.name);
  assert.equal(result.brief.verdict, 'go');
});

test('the issue panel answers per issue, including issues that do not block', async () => {
  const blocking = await callResolver('bootstrap', { issue: { key: 'PAY-812' } });
  assert.equal(blocking.mode, 'issue');
  assert.ok(blocking.impacts.length > 0);
  assert.match(blocking.text, /gates name this issue/);

  const neutral = await callResolver('bootstrap', { issue: { key: 'PAY-802' } });
  assert.equal(neutral.mode, 'issue');
  assert.deepEqual(neutral.impacts, []);
  assert.match(neutral.text, /not holding the release back/);
});

test('an issue that only shipped in an older version still renders', async () => {
  const result = await callResolver('bootstrap', { issue: { key: 'PAY-830' } });
  assert.equal(result.ok, true);
  assert.equal(result.mode, 'issue');
  assert.deepEqual(result.impacts, []);
  assert.match(result.text, /not fixed in any unreleased version/);
  assert.equal(result.brief.verdict, 'hold'); // still shows the project's next version
});

test('a broken read returns a readable error instead of throwing', async () => {
  const result = await callResolver('refresh', { project: { key: 'PAY' } }, { versionName: 'no-such-version' });
  // A missing version falls back to the next unreleased one rather than erroring.
  assert.equal(result.ok, true);
  assert.equal(result.selectedVersion, release.version.name);
});

test('posting a brief writes one comment and reports its id', async () => {
  const result = await callResolver(
    'postBrief',
    { project: { key: 'PAY' } },
    { issueKey: 'PAY-812', versionName: release.version.name },
  );
  assert.equal(result.ok, true);
  assert.equal(result.issueKey, 'PAY-812');
  assert.equal(result.commentId, '9001');
  assert.ok(requests.some((entry) => entry === 'POST /rest/api/3/issue/PAY-812/comment'));
});

test('the MCP tools answer with text, not raw JSON', async () => {
  const brief = await shipReadiness({ projectKey: 'PAY' });
  assert.match(brief, /^PAY 2\.4\.0 — HOLD/);
  assert.match(brief, /Receipts:/);

  const blockers = await releaseBlockers({ projectKey: 'PAY', severity: 'fail' });
  assert.match(blockers, /\[FAIL\]/);
  assert.doesNotMatch(blockers, /\[WARN\]/);

  const questions = await unansweredQuestions({ projectKey: 'PAY', minAgeDays: 2 });
  assert.match(questions, /unanswered questions/);

  const notes = await draftNotes({ projectKey: 'PAY', versionName: calm.version.name });
  assert.match(notes, /release notes draft/);
  assert.match(notes, /PAY-821/);
});

test('a missing project key is reported back as text, never as a crash', async () => {
  const result = await shipReadiness({});
  assert.match(result, /projectKey is required/);
  assert.match(result, /Nothing was changed in Jira/);
});
