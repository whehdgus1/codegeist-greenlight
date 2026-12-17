/**
 * Backend resolvers for the two UI surfaces (issue panel, project page).
 *
 * The frontend never talks to Jira directly: it asks for one of three things and
 * gets a finished snapshot. That keeps scope checks and error handling in one
 * place, and means the UI cannot accidentally read data the user cannot.
 */
import ResolverModule from '@forge/resolver';
import { textToAdf } from '../core/text.js';
import { renderBriefText } from '../core/render.js';
import { renderReleaseNotesText } from '../core/notes.js';
import { postComment } from '../jira/client.js';
import { notesFor, resolveBrief, resolveIssueBrief } from '../jira/snapshot.js';

// `@forge/resolver` is CommonJS with a `default` property. Forge's bundler unwraps it,
// Node's ESM loader does not, so resolve the class the way both understand.
const Resolver = typeof ResolverModule === 'function' ? ResolverModule : ResolverModule?.default;

const resolver = new Resolver();

function projectKeyFrom(context) {
  return (
    context?.extension?.project?.key ||
    context?.extension?.issue?.key?.split('-')[0] ||
    null
  );
}

function failure(error) {
  console.error('Greenlight resolver failed:', error?.message, error?.stack);
  return {
    ok: false,
    error: {
      message: error?.message || 'Greenlight could not read this release.',
      code: error?.code || (error?.status ? `HTTP_${error.status}` : 'UNKNOWN'),
    },
  };
}

function shapeVersions(versions) {
  return versions
    .filter((version) => !version.released)
    .map((version) => ({ name: version.name, releaseDate: version.releaseDate, released: version.released }))
    .sort((a, b) => {
      if (!a.releaseDate) return 1;
      if (!b.releaseDate) return -1;
      return Date.parse(a.releaseDate) - Date.parse(b.releaseDate);
    });
}

async function projectSnapshot(context, payload) {
  const projectKey = projectKeyFrom(context);
  if (!projectKey) throw new Error('Greenlight could not tell which project this page belongs to.');

  const snapshot = await resolveBrief({ projectKey, versionName: payload?.versionName });
  const notes = notesFor(snapshot);

  return {
    ok: true,
    mode: 'project',
    project: snapshot.project,
    versions: shapeVersions(snapshot.versions),
    selectedVersion: snapshot.version.name,
    brief: snapshot.brief,
    notes,
    notesText: renderReleaseNotesText(notes),
    text: renderBriefText(snapshot.brief),
  };
}

async function issueSnapshot(context, payload) {
  const issueKey = context?.extension?.issue?.key;
  if (!issueKey) throw new Error('Greenlight could not tell which issue this panel belongs to.');

  const snapshot = await resolveIssueBrief({ issueKey, versionName: payload?.versionName });

  if (!snapshot.brief) {
    const project = await resolveBrief({ projectKey: snapshot.projectKey, versionName: payload?.versionName }).catch(() => null);
    return {
      ok: true,
      mode: 'issue',
      issueKey,
      project: project ? project.project : { key: snapshot.projectKey, name: snapshot.projectKey },
      versions: project ? shapeVersions(project.versions) : [],
      selectedVersion: project ? project.version.name : null,
      brief: project ? project.brief : null,
      impacts: [],
      text: `${issueKey} is not fixed in any unreleased version, so it does not affect a ship decision right now.${
        project ? ` The project's next version, ${project.version.name}, is at ${project.brief.verdict.toUpperCase()} (${project.brief.score}/100).` : ''
      }`,
    };
  }

  const impacts = snapshot.impacts;
  const owner = snapshot.issue.assignee ? `Owner: ${snapshot.issue.assignee}.` : 'No owner yet.';
  return {
    ok: true,
    mode: 'issue',
    issueKey,
    project: snapshot.project,
    versions: shapeVersions(snapshot.versions),
    selectedVersion: snapshot.version.name,
    brief: snapshot.brief,
    impacts,
    text: impacts.length
      ? `${impacts.length} of ${snapshot.brief.gates.length} gates name this issue. ${owner}`
      : `This issue is not holding the release back. ${owner}`,
  };
}

resolver.define('bootstrap', async ({ context, payload }) => {
  try {
    return context?.extension?.issue ? await issueSnapshot(context, payload) : await projectSnapshot(context, payload);
  } catch (error) {
    return failure(error);
  }
});

resolver.define('refresh', async ({ context, payload }) => {
  try {
    return context?.extension?.issue ? await issueSnapshot(context, payload) : await projectSnapshot(context, payload);
  } catch (error) {
    return failure(error);
  }
});

/**
 * Post the current brief as a comment. The user pressed a button with a specific
 * issue key in front of them, so this is the one place Greenlight writes.
 */
resolver.define('postBrief', async ({ context, payload }) => {
  try {
    const issueKey = payload?.issueKey || context?.extension?.issue?.key;
    if (!issueKey) throw new Error('No issue key to comment on.');

    const projectKey = payload?.projectKey || projectKeyFrom(context);
    const snapshot = await resolveBrief({ projectKey, versionName: payload?.versionName });
    const body = `${renderBriefText(snapshot.brief)}\n\n— Greenlight, release readiness with receipts`;
    const result = await postComment(issueKey, textToAdf(body));
    return { ok: true, issueKey: result.issueKey, commentId: result.id };
  } catch (error) {
    return failure(error);
  }
});

export const handler = resolver.getDefinitions();
export { projectKeyFrom, shapeVersions };
