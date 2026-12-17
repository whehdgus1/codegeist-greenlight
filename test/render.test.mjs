import test from 'node:test';
import assert from 'node:assert/strict';

import { draftReleaseNotes, renderReleaseNotesText } from '../src/core/notes.js';
import { renderBriefText, renderGapsText, renderQuestionsText, renderIssueImpactText } from '../src/core/render.js';
import { buildShipBrief, issueImpact } from '../src/core/readiness.js';
import { normalizeIssue } from '../src/core/normalize.js';
import { project, versions, now } from '../fixtures/demo.mjs';

const snapshot = (index = 0) => {
  const fixture = versions[index];
  const issues = fixture.issues.map(normalizeIssue);
  const brief = buildShipBrief({ project, version: fixture.version, issues, now, source: 'demo' });
  return { brief, issues };
};

test('release notes group resolved issues by type', () => {
  const { brief, issues } = snapshot(0);
  const notes = draftReleaseNotes(brief, issues);
  const titles = notes.sections.map((section) => section.title);
  assert.deepEqual(titles, ['New', 'Fixed', 'Improved']);
  assert.equal(notes.counts.resolved, 4);
  assert.ok(notes.sections.every((section) => section.items.every((item) => item.key.startsWith('PAY-'))));
});

test('known issues are failures only, and each issue appears once', () => {
  const { brief, issues } = snapshot(0);
  const notes = draftReleaseNotes(brief, issues);
  const keys = notes.knownIssues.map((issue) => issue.key);
  assert.equal(new Set(keys).size, keys.length);
  assert.ok(keys.includes('PAY-812'));
});

test('a version with nothing resolved says so instead of inventing notes', () => {
  const empty = buildShipBrief({
    project,
    version: { name: '9.9.9', released: false },
    issues: [],
    now,
  });
  const notes = draftReleaseNotes(empty, []);
  assert.deepEqual(notes.sections, []);
  assert.match(renderReleaseNotesText(notes), /nothing to announce/);
});

test('the brief text names the verdict, the score and the receipts', () => {
  const { brief } = snapshot(0);
  const text = renderBriefText(brief);
  assert.match(text, /PAY 2\.4\.0 — HOLD \(33\/100\)/);
  assert.match(text, /Receipts: 12 issues scanned/);
  assert.match(text, /PAY-812/);
});

test('gaps text can be filtered to failures', () => {
  const { brief } = snapshot(0);
  const failuresOnly = renderGapsText(brief, { severity: 'fail' });
  assert.match(failuresOnly, /\[FAIL\]/);
  assert.doesNotMatch(failuresOnly, /\[WARN\]/);
});

test('questions text quotes the question and the comment id', () => {
  const { brief } = snapshot(0);
  const text = renderQuestionsText(brief, brief.openQuestions);
  assert.match(text, /2 unanswered questions/);
  assert.match(text, /comment id 31001/);
});

test('issue impact text explains the issue or says it is not holding the release', () => {
  const { brief } = snapshot(0);
  const holding = renderIssueImpactText(brief, 'PAY-812', issueImpact(brief, 'PAY-812'));
  assert.match(holding, /PAY-812 affects PAY 2\.4\.0/);
  const clear = renderIssueImpactText(brief, 'PAY-999', []);
  assert.match(clear, /not currently holding up/);
});
