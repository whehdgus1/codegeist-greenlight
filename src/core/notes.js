/**
 * Release notes, drafted from the same snapshot the brief is built from.
 *
 * The point is not "AI writes your changelog". It is that the note a team ships
 * is generated from the issues actually resolved in that version, so the note
 * and the tracker cannot drift apart. Known issues come from the gaps, not from
 * a separate list somebody has to remember to update.
 */

const TYPE_BUCKETS = [
  { id: 'new', title: 'New', match: /story|feature|epic|new feature/i },
  { id: 'fixed', title: 'Fixed', match: /bug|defect|incident/i },
  { id: 'improved', title: 'Improved', match: /task|improvement|chore|refactor|sub-?task/i },
];

const PRIORITY_ORDER = ['highest', 'blocker', 'critical', 'p0', 'high', 'p1', 'medium', 'low', 'lowest', 'p2', 'p3'];

export function draftReleaseNotes(brief, issues) {
  const done = issues.filter((issue) => issue.statusCategory === 'done');
  const sections = TYPE_BUCKETS.map((bucket) => ({
    id: bucket.id,
    title: bucket.title,
    items: done
      .filter((issue) => bucket.match.test(`${issue.type} ${issue.summary}`))
      .sort(byPriority)
      .map(toNoteItem),
  })).filter((section) => section.items.length > 0);

  const unbucketed = done.filter((issue) => !sections.some((s) => s.items.some((item) => item.key === issue.key)));
  if (unbucketed.length) {
    sections.push({ id: 'other', title: 'Other', items: unbucketed.sort(byPriority).map(toNoteItem) });
  }

  const seen = new Set();
  const knownIssues = brief.gaps
    .filter((gap) => gap.severity === 'fail')
    .filter((gap) => {
      if (seen.has(gap.issueKey)) return false;
      seen.add(gap.issueKey);
      return true;
    })
    .slice(0, 8)
    .map((gap) => ({ key: gap.issueKey, note: gap.detail, summary: gap.summary || '' }));

  return {
    version: brief.version.name,
    project: brief.project.key,
    sections,
    knownIssues,
    counts: { resolved: done.length, sections: sections.length, knownIssues: knownIssues.length },
  };
}

function toNoteItem(issue) {
  return {
    key: issue.key,
    summary: issue.summary,
    type: issue.type,
    priority: issue.priority,
    assignee: issue.assignee,
  };
}

function byPriority(a, b) {
  const rank = (issue) => {
    const index = PRIORITY_ORDER.indexOf(String(issue.priority).toLowerCase());
    return index === -1 ? PRIORITY_ORDER.length : index;
  };
  const diff = rank(a) - rank(b);
  return diff !== 0 ? diff : a.key.localeCompare(b.key);
}

/** Plain-text release note, ready to paste into a Confluence page or a comment. */
export function renderReleaseNotesText(notes) {
  const lines = [`${notes.project} ${notes.version} — release notes draft`, ''];
  for (const section of notes.sections) {
    lines.push(`${section.title}`);
    for (const item of section.items) {
      lines.push(`- ${item.summary} (${item.key})`);
    }
    lines.push('');
  }
  if (notes.knownIssues.length) {
    lines.push('Known issues');
    for (const issue of notes.knownIssues) {
      lines.push(`- ${issue.key}: ${issue.note}`);
    }
    lines.push('');
  }
  if (!notes.sections.length && !notes.knownIssues.length) {
    lines.push('No resolved issues in this version yet, so there is nothing to announce.');
  }
  return lines.join('\n').trim();
}
