/**
 * Jira access layer.
 *
 * One place that knows about REST paths, scopes and error shapes. Everything
 * above it works with normalised objects; everything below it is Forge.
 *
 * Reads run as the requesting user (`asUser`) so an agent or a viewer can never
 * see more than they are allowed to see. If a call runs without a user context
 * (for example an automation-triggered agent), it falls back to `asApp` rather
 * than failing silently — an empty brief must never look like a healthy release.
 */
import api from '@forge/api';
import { normalizeIssue, normalizeVersion } from '../core/normalize.js';

const FIELDS = [
  'summary',
  'status',
  'priority',
  'assignee',
  'reporter',
  'issuetype',
  'created',
  'updated',
  'duedate',
  'resolutiondate',
  'labels',
  'comment',
  'issuelinks',
  'description',
  'fixVersions',
  'customfield_10016',
].join(',');

class JiraError extends Error {
  constructor(message, status, path) {
    super(message);
    this.name = 'JiraError';
    this.status = status;
    this.path = path;
  }
}

async function parse(response) {
  const text = await response.text();
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    return { raw: text };
  }
}

async function request(path, { method = 'GET', body, asApp = false } = {}) {
  const requester = asApp ? api.asApp() : api.asUser();
  const response = await requester.requestJira(path, {
    method,
    headers: { Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const data = await parse(response);
  if (!response.ok) {
    const detail = data?.errorMessages?.join('; ') || data?.message || response.statusText || 'request failed';
    throw new JiraError(`${response.status} ${detail}`, response.status, path);
  }
  return data;
}

/** Try as the user; only fall back to the app identity when there is no user. */
async function requestWithIdentity(path, options = {}) {
  try {
    return await request(path, options);
  } catch (error) {
    const noUser = error instanceof JiraError && (error.status === 401 || error.status === 403);
    if (!noUser) throw error;
    return request(path, { ...options, asApp: true });
  }
}

export async function listVersions(projectKey) {
  const data = await requestWithIdentity(`/rest/api/3/project/${encodeURIComponent(projectKey)}/versions`);
  return (Array.isArray(data) ? data : []).map(normalizeVersion).filter((version) => !version.archived);
}

async function searchRaw(jql, { maxResults = 100, fields = FIELDS } = {}) {
  try {
    return await requestWithIdentity('/rest/api/3/search/jql', {
      method: 'POST',
      body: { jql, maxResults, fields: fields.split(',') },
    });
  } catch (error) {
    if (!(error instanceof JiraError) || ![400, 404, 405, 410].includes(error.status)) throw error;
    const query = `/rest/api/3/search?jql=${encodeURIComponent(jql)}&maxResults=${maxResults}&fields=${encodeURIComponent(fields)}`;
    return requestWithIdentity(query);
  }
}

export async function searchIssues(jql, { maxResults = 100 } = {}) {
  const data = await searchRaw(jql, { maxResults });
  return (data.issues || []).map(normalizeIssue);
}

export async function getIssue(issueKey) {
  const data = await requestWithIdentity(`/rest/api/3/issue/${encodeURIComponent(issueKey)}?fields=${encodeURIComponent(FIELDS)}`);
  return normalizeIssue(data);
}

export async function getProject(projectKey) {
  const data = await requestWithIdentity(`/rest/api/3/project/${encodeURIComponent(projectKey)}`);
  return { key: data.key || projectKey, name: data.name || projectKey };
}

/** The only write path in the app: post a rendered brief as a Jira comment. */
export async function postComment(issueKey, adfBody) {
  const data = await requestWithIdentity(`/rest/api/3/issue/${encodeURIComponent(issueKey)}/comment`, {
    method: 'POST',
    body: { body: adfBody },
  });
  return { id: data.id, issueKey };
}

/** Quote a version name safely inside JQL. */
export function jqlQuote(value) {
  return `"${String(value).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

export function issuesInVersionJql(projectKey, versionName) {
  const base = `project = ${jqlQuote(projectKey)}`;
  return versionName ? `${base} AND fixVersion = ${jqlQuote(versionName)}` : base;
}

export { JiraError };
