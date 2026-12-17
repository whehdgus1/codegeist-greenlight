/**
 * Snapshot assembly: from a project (or an issue) to a finished brief.
 *
 * This is the seam between "what Jira has" and "what the rules say". Kept free
 * of Forge UI code so the same function serves the issue panel, the project
 * page, and every MCP tool.
 */
import { buildShipBrief, findOpenQuestions, issueImpact } from '../core/readiness.js';
import { draftReleaseNotes } from '../core/notes.js';
import { DEFAULT_CONFIG } from '../core/config.js';
import { getIssue, getProject, issuesInVersionJql, listVersions, searchIssues } from './client.js';

/** Pick the version a person most likely means. */
export function chooseVersion(versions, requestedName) {
  const usable = versions.filter((version) => !version.released);
  if (requestedName) {
    const exact = versions.find((version) => version.name.toLowerCase() === String(requestedName).toLowerCase());
    if (exact) return exact;
    const partial = versions.find((version) => version.name.toLowerCase().includes(String(requestedName).toLowerCase()));
    if (partial) return partial;
  }
  const dated = usable.filter((version) => version.releaseDate);
  if (dated.length) {
    return [...dated].sort((a, b) => Date.parse(a.releaseDate) - Date.parse(b.releaseDate))[0];
  }
  if (usable.length) return usable[0];
  const released = versions.filter((version) => version.releaseDate);
  if (released.length) {
    return [...released].sort((a, b) => Date.parse(b.releaseDate) - Date.parse(a.releaseDate))[0];
  }
  return versions[0] || null;
}

export async function resolveBrief({ projectKey, versionName, now = undefined, config = DEFAULT_CONFIG }) {
  const generatedAt = now || new Date().toISOString();
  const [project, versions] = await Promise.all([getProject(projectKey), listVersions(projectKey)]);

  if (!versions.length) {
    const error = new Error(`Project ${projectKey} has no versions. Create a version in Jira releases and add issues to it, then try again.`);
    error.code = 'NO_VERSIONS';
    throw error;
  }

  const version = chooseVersion(versions, versionName);
  const issues = await searchIssues(issuesInVersionJql(projectKey, version.name), { maxResults: 100 });

  const brief = buildShipBrief({
    project,
    version,
    issues,
    now: generatedAt,
    config,
    source: 'live Jira data',
  });

  return { project, version, versions, issues, brief };
}

export async function resolveIssueBrief({ issueKey, versionName, now = undefined, config = DEFAULT_CONFIG }) {
  const issue = await getIssue(issueKey);
  const projectKey = issueKey.split('-')[0];
  const candidates = issue.fixVersions.filter((version) => !version.released);

  if (!candidates.length) {
    return { issue, projectKey, brief: null, impacts: [], note: 'NO_UNRELEASED_VERSION' };
  }

  const target = versionName
    ? candidates.find((version) => version.name.toLowerCase() === String(versionName).toLowerCase()) || candidates[0]
    : candidates[0];

  const snapshot = await resolveBrief({ projectKey, versionName: target.name, now, config });
  const impacts = issueImpact(snapshot.brief, issueKey);

  return { issue, projectKey, ...snapshot, impacts };
}

export function notesFor(snapshot) {
  return draftReleaseNotes(snapshot.brief, snapshot.issues);
}

/** Open questions with an optional minimum age, for the MCP tool. */
export function questionsFor(snapshot, minAgeDays) {
  const all = findOpenQuestions(snapshot.issues, snapshot.brief.generatedAt, DEFAULT_CONFIG);
  return Number.isFinite(minAgeDays) ? all.filter((question) => question.ageDays >= minAgeDays) : all;
}
