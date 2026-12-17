import test from 'node:test';
import assert from 'node:assert/strict';

import { adfToText, textToAdf, truncate, daysBetween, ageLabel, tidy } from '../src/core/text.js';

test('adfToText flattens paragraphs, mentions and lists', () => {
  const doc = {
    type: 'doc',
    content: [
      { type: 'paragraph', content: [{ type: 'text', text: 'Ship it ' }, { type: 'mention', attrs: { text: '@Ana' } }] },
      { type: 'bulletList', content: [{ type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'one' }] }] }] },
    ],
  };
  const text = adfToText(doc);
  assert.match(text, /Ship it @Ana/);
  assert.match(text, /- one/);
});

test('adfToText survives unknown node types instead of blanking the text', () => {
  const doc = { type: 'doc', content: [{ type: 'someFutureNode', content: [{ type: 'text', text: 'kept' }] }] };
  assert.equal(adfToText(doc).includes('kept'), true);
});

test('adfToText handles null and plain strings', () => {
  assert.equal(adfToText(null), '');
  assert.equal(adfToText('plain'), 'plain');
});

test('textToAdf splits blank-line separated blocks into paragraphs', () => {
  const adf = textToAdf('line one\n\nline two');
  assert.equal(adf.type, 'doc');
  assert.equal(adf.content.length, 2);
  assert.equal(adf.content[0].content[0].text, 'line one');
  assert.equal(adfToText(adf), 'line one\nline two');
});

test('truncate keeps short text and cuts long text on a word boundary', () => {
  assert.equal(truncate('short'), 'short');
  const long = truncate('a'.repeat(20) + ' ' + 'b'.repeat(50), 30);
  assert.ok(long.endsWith('…'));
  assert.ok(long.length <= 31);
});

test('daysBetween counts whole days and never goes negative', () => {
  assert.equal(daysBetween('2026-12-10T00:00:00Z', '2026-12-17T00:00:00Z'), 7);
  assert.equal(daysBetween('2026-12-20T00:00:00Z', '2026-12-17T00:00:00Z'), 0);
});

test('ageLabel prefers days and falls back to hours', () => {
  assert.equal(ageLabel('2026-12-14T14:00:00Z', '2026-12-17T14:00:00Z'), '3d');
  assert.equal(ageLabel('2026-12-17T09:00:00Z', '2026-12-17T14:00:00Z'), '5h');
});

test('tidy collapses runs of blank lines', () => {
  assert.equal(tidy('a\n\n\n\nb  \n'), 'a\n\nb');
});
