/**
 * Agent tools.
 *
 * Four actions, each one question a person actually asks before shipping. They
 * are exposed twice: as MCP tools (rovo:mcp) so any MCP-capable agent can call
 * them, and as a Rovo agent's actions so a team can ask in chat.
 *
 * Every answer is text with issue keys and comment ids in it. An agent that
 * quotes "PAY-812 is blocked by PAY-790" can be checked; an agent that says
 * "things look risky" cannot.
 */
import { DEFAULT_CONFIG } from '../core/config.js';
import { draftReleaseNotes, renderReleaseNotesText } from '../core/notes.js';
import { renderBriefText, renderGapsText, renderQuestionsText } from '../core/render.js';
import { resolveBrief } from '../jira/snapshot.js';
import { findOpenQuestions } from '../core/readiness.js';

const MAX_RESPONSE = 6000;

function input(payload, key) {
  const value = payload?.[key] ?? payload?.inputs?.[key];
  return value === '' || value === null ? undefined : value;
}

function requireProjectKey(payload) {
  const projectKey = input(payload, 'projectKey');
  if (!projectKey) {
    throw new Error('projectKey is required, for example "PAY" for the PAY project.');
  }
  return String(projectKey).trim();
}

function clamp(text) {
  if (text.length <= MAX_RESPONSE) return text;
  return `${text.slice(0, MAX_RESPONSE)}\n… (truncated; narrow the request with a version or severity)`;
}

async function answer(build) {
  try {
    return clamp(await build());
  } catch (error) {
    console.error('Greenlight action failed:', error?.message);
    return `Greenlight could not answer: ${error?.message || 'unknown error'}. Nothing was changed in Jira.`;
  }
}

export async function shipReadiness(payload) {
  return answer(async () => {
    const snapshot = await resolveBrief({
      projectKey: requireProjectKey(payload),
      versionName: input(payload, 'versionName'),
    });
    return renderBriefText(snapshot.brief);
  });
}

export async function releaseBlockers(payload) {
  return answer(async () => {
    const snapshot = await resolveBrief({
      projectKey: requireProjectKey(payload),
      versionName: input(payload, 'versionName'),
    });
    const severity = ['fail', 'warn', 'all'].includes(input(payload, 'severity')) ? input(payload, 'severity') : 'all';
    return renderGapsText(snapshot.brief, { severity });
  });
}

export async function unansweredQuestions(payload) {
  return answer(async () => {
    const snapshot = await resolveBrief({
      projectKey: requireProjectKey(payload),
      versionName: input(payload, 'versionName'),
    });
    const requested = Number(input(payload, 'minAgeDays'));
    const minAgeDays = Number.isFinite(requested) ? requested : 0;
    const questions = findOpenQuestions(snapshot.issues, snapshot.brief.generatedAt, DEFAULT_CONFIG).filter(
      (question) => question.ageDays >= minAgeDays,
    );
    return renderQuestionsText(snapshot.brief, questions);
  });
}

export async function draftNotes(payload) {
  return answer(async () => {
    const snapshot = await resolveBrief({
      projectKey: requireProjectKey(payload),
      versionName: input(payload, 'versionName'),
    });
    return renderReleaseNotesText(draftReleaseNotes(snapshot.brief, snapshot.issues));
  });
}

export const actions = { shipReadiness, releaseBlockers, unansweredQuestions, draftNotes };
