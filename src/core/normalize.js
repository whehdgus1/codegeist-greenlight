/**
 * Normalisation: raw Jira payload -> the small shape the scoring engine reads.
 *
 * Kept separate from scoring so the rules can be tested against hand-written
 * fixtures and so a change in Jira's field names only touches this file.
 */
import { adfToText, tidy } from './text.js';

const DONE_CATEGORY = 'done';

export function isDone(issue) {
  return issue.statusCategory === DONE_CATEGORY;
}

/**
 * @param {object} raw  An issue as returned by /rest/api/3/search/jql or /issue/{key}
 * @returns {object} normalised issue
 */
export function normalizeIssue(raw) {
  const fields = raw?.fields || {};
  const comments = Array.isArray(fields.comment?.comments) ? fields.comment.comments : [];

  return {
    key: raw?.key ?? '',
    id: raw?.id ?? '',
    summary: tidy(fields.summary || ''),
    type: fields.issuetype?.name || 'Task',
    status: fields.status?.name || '',
    statusCategory: fields.status?.statusCategory?.key || 'new',
    priority: fields.priority?.name || 'Medium',
    assignee: fields.assignee?.displayName || fields.assignee?.emailAddress || null,
    assigneeId: fields.assignee?.accountId || null,
    reporter: fields.reporter?.displayName || null,
    created: fields.created || null,
    updated: fields.updated || null,
    dueDate: fields.duedate || null,
    resolutionDate: fields.resolutiondate || null,
    labels: Array.isArray(fields.labels) ? fields.labels : [],
    storyPoints: numericField(fields, ['customfield_10016', 'customfield_10004', 'customfield_10002']),
    description: adfToText(fields.description),
    fixVersions: (fields.fixVersions || []).map((v) => ({ id: v.id, name: v.name, released: Boolean(v.released) })),
    comments: comments
      .map((c) => ({
        id: c.id,
        author: c.author?.displayName || c.author?.emailAddress || 'Unknown',
        authorId: c.author?.accountId || null,
        created: c.created || null,
        updated: c.updated || null,
        text: tidy(adfToText(c.body)),
      }))
      .filter((c) => c.created)
      .sort((a, b) => Date.parse(a.created) - Date.parse(b.created)),
    links: normalizeLinks(fields.issuelinks),
  };
}

function normalizeLinks(links) {
  if (!Array.isArray(links)) return [];
  return links
    .map((link) => {
      const other = link.inwardIssue || link.outwardIssue;
      if (!other) return null;
      // Read the relation from the side this issue is on: an issue that "blocks"
      // another one is not waiting on it, so the inward wording must not leak
      // across and turn a dependency into a circular one.
      const relation = link.inwardIssue ? link.type?.inward : link.type?.outward;
      return {
        relation: relation || link.type?.name || '',
        direction: link.inwardIssue ? 'inward' : 'outward',
        otherKey: other.key,
        otherSummary: tidy(other.fields?.summary || ''),
        otherStatusCategory: other.fields?.status?.statusCategory?.key || 'new',
      };
    })
    .filter(Boolean);
}

function numericField(fields, keys) {
  for (const key of keys) {
    const value = fields[key];
    if (typeof value === 'number') return value;
  }
  return null;
}

/** Normalise a version as returned by /rest/api/3/project/{key}/versions. */
export function normalizeVersion(raw) {
  return {
    id: raw?.id ?? '',
    name: raw?.name ?? '',
    description: tidy(adfToText(raw?.description) || raw?.description || ''),
    released: Boolean(raw?.released),
    archived: Boolean(raw?.archived),
    releaseDate: raw?.releaseDate || null,
    startDate: raw?.startDate || null,
    projectId: raw?.projectId ? String(raw.projectId) : null,
  };
}
