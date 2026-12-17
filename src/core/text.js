/**
 * Text helpers.
 *
 * Jira returns rich text as Atlassian Document Format (ADF). Greenlight only ever
 * needs the plain words: to find unanswered questions, to quote a receipt, and to
 * write a comment back. Everything here is pure and dependency free so it can be
 * tested without a Jira instance.
 */

/** Collapse mixed line endings and runs of blank lines. */
export function tidy(text) {
  return String(text ?? '')
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Flatten an ADF node (doc, paragraph, text, mention, …) to plain text.
 * Unknown nodes degrade to their children rather than throwing, because a
 * single unfamiliar node type must never blank out a whole issue.
 */
export function adfToText(node) {
  if (node == null) return '';
  if (typeof node === 'string') return node;
  if (Array.isArray(node)) return node.map(adfToText).join('');

  const children = Array.isArray(node.content) ? node.content.map(adfToText).join('') : '';

  switch (node.type) {
    case 'doc':
      return tidy(children);
    case 'paragraph':
      return `${children}\n`;
    case 'text':
      return node.text ?? '';
    case 'hardBreak':
      return '\n';
    case 'rule':
      return '\n';
    case 'mention': {
      const name = node.attrs?.text || node.attrs?.displayName || 'someone';
      return name.startsWith('@') ? name : `@${name}`;
    }
    case 'emoji':
      return node.attrs?.text || '';
    case 'inlineCard':
    case 'blockCard':
    case 'embedCard':
      return node.attrs?.url || '';
    case 'media':
      return node.attrs?.alt ? `[${node.attrs.alt}]` : '[media]';
    case 'codeBlock':
      return `${children}\n`;
    case 'heading':
      return `${children}\n`;
    case 'blockquote':
      return `${children}\n`;
    case 'bulletList':
    case 'orderedList':
      return `${(node.content || []).map((li) => `- ${adfToText(li).trim()}`).join('\n')}\n`;
    case 'listItem':
      return `${(node.content || []).map(adfToText).join('')}`;
    case 'tableRow':
      return `${(node.content || []).map(adfToText).join(' | ')}\n`;
    case 'tableHeader':
    case 'tableCell':
      return children;
    case 'panel':
    case 'expand':
    case 'taskList':
    case 'taskItem':
      return `${children}\n`;
    default:
      return children;
  }
}

/**
 * Build a minimal ADF document from plain text, one paragraph per blank-line
 * separated block. Used for the one write path (posting a brief as a comment).
 */
export function textToAdf(text, { maxLength = 30000 } = {}) {
  const body = String(text ?? '').slice(0, maxLength);
  const blocks = tidy(body).split(/\n{2,}/).filter(Boolean);
  return {
    type: 'doc',
    version: 1,
    content: blocks.map((block) => ({
      type: 'paragraph',
      content: [{ type: 'text', text: block }],
    })),
  };
}

/** Truncate on a word boundary so quoted receipts stay readable. */
export function truncate(text, limit = 160) {
  const value = tidy(text).replace(/\s+/g, ' ');
  if (value.length <= limit) return value;
  const cut = value.slice(0, limit);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > 40 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
}

/** Whole days between an ISO timestamp and `now`, never negative. */
export function daysBetween(iso, now) {
  const from = Date.parse(iso);
  const to = Date.parse(now);
  if (Number.isNaN(from) || Number.isNaN(to)) return 0;
  return Math.max(0, Math.floor((to - from) / 86400000));
}

/** Compact age label used in receipts: 3d, 5h. */
export function ageLabel(iso, now) {
  const days = daysBetween(iso, now);
  if (days > 0) return `${days}d`;
  const hours = Math.max(0, Math.floor((Date.parse(now) - Date.parse(iso)) / 3600000));
  return `${hours}h`;
}
