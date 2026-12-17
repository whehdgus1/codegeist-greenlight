/**
 * Text renderers.
 *
 * Every MCP tool answers with this text, so an agent can quote a receipt instead
 * of paraphrasing a JSON blob. The same text is what gets posted as a Jira
 * comment, which keeps the chat answer and the tracker comment identical.
 */

const VERDICT_LABEL = { go: 'GO', watch: 'WATCH', hold: 'HOLD' };
const STATUS_MARK = { pass: 'PASS', warn: 'WARN', fail: 'FAIL' };

export function renderBriefText(brief) {
  const { project, version, stats } = brief;
  const lines = [];

  lines.push(`${project.key} ${version.name} — ${VERDICT_LABEL[brief.verdict]} (${brief.score}/100)`);
  lines.push(brief.headline);
  if (version.releaseDate) lines.push(`Target release: ${version.releaseDate}`);
  lines.push('');

  lines.push('Gates');
  for (const gate of brief.gates) {
    lines.push(`- [${STATUS_MARK[gate.status]}] ${gate.title} (${gate.weight}) — ${gate.summary}`);
    for (const evidence of gate.evidence.slice(0, 3)) {
      lines.push(`    · ${evidence.issueKey} — ${evidence.detail}${evidence.quote ? ` — "${evidence.quote}"` : ''}`);
    }
  }

  if (brief.openQuestions.length) {
    lines.push('');
    lines.push(`Open questions (${brief.openQuestions.length})`);
    for (const question of brief.openQuestions.slice(0, 6)) {
      const owner = question.assignedTo ? `owned by ${question.assignedTo}` : 'no owner';
      lines.push(`- ${question.issueKey} · ${question.author} · ${question.age} unanswered · ${owner}`);
      lines.push(`    "${question.question}"`);
    }
  }

  lines.push('');
  lines.push(
    `Receipts: ${stats.total} issues scanned · ${stats.done} done · ${stats.open} open · ${stats.questions} unanswered questions · ${stats.blockers} blockers · ${stats.unassigned} unowned`,
  );
  lines.push(`Source: ${brief.source} · generated ${brief.generatedAt}`);
  return lines.join('\n');
}

export function renderGapsText(brief, { severity = 'all' } = {}) {
  const gaps = severity === 'all' ? brief.gaps : brief.gaps.filter((gap) => gap.severity === severity);
  if (!gaps.length) {
    return `${brief.project.key} ${brief.version.name}: no ${severity === 'all' ? '' : `${severity} `}gaps recorded. ${brief.headline}`;
  }
  const lines = [`${brief.project.key} ${brief.version.name} — ${gaps.length} gaps worth naming`];
  for (const gap of gaps) {
    lines.push(`- [${gap.severity.toUpperCase()}] ${gap.gateTitle}: ${gap.issueKey} — ${gap.detail}`);
    if (gap.summary) lines.push(`    ${gap.summary}`);
    if (gap.assignee) lines.push(`    owner: ${gap.assignee}`);
  }
  lines.push('');
  lines.push(`Verdict: ${VERDICT_LABEL[brief.verdict]} (${brief.score}/100) · ${brief.headline}`);
  return lines.join('\n');
}

export function renderQuestionsText(brief, questions) {
  if (!questions.length) {
    return `${brief.project.key} ${brief.version.name}: no unanswered questions. ${brief.headline}`;
  }
  const lines = [`${brief.project.key} ${brief.version.name} — ${questions.length} unanswered questions`];
  for (const question of questions) {
    lines.push(`- ${question.issueKey} — ${question.author} asked ${question.age} ago (${question.assignedTo || 'no owner'})`);
    lines.push(`    "${question.question}"`);
    lines.push(`    comment id ${question.commentId}`);
  }
  return lines.join('\n');
}

/** One line for the issue panel, and the body of a posted comment. */
export function renderIssueImpactText(brief, issueKey, impacts) {
  if (!impacts.length) {
    return `${issueKey} is not currently holding up ${brief.project.key} ${brief.version.name}. The version stands at ${VERDICT_LABEL[brief.verdict]} (${brief.score}/100).`;
  }
  const lines = [
    `${issueKey} affects ${brief.project.key} ${brief.version.name} — ${VERDICT_LABEL[brief.verdict]} (${brief.score}/100)`,
  ];
  for (const impact of impacts) {
    lines.push(`- ${impact.gateTitle} (${STATUS_MARK[impact.status]})`);
    for (const reason of impact.reasons) {
      lines.push(`    ${reason.detail}${reason.quote ? ` — "${reason.quote}"` : ''}`);
    }
  }
  return lines.join('\n');
}

export function verdictLabel(verdict) {
  return VERDICT_LABEL[verdict] || String(verdict).toUpperCase();
}

export function statusMark(status) {
  return STATUS_MARK[status] || String(status).toUpperCase();
}
