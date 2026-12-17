/**
 * Greenlight UI (UI Kit / native render).
 *
 * Two surfaces, one codebase:
 *  - a Jira project page: the release decision, the six gates, the questions
 *    nobody answered, and a release-note draft built from resolved issues;
 *  - a Jira issue panel: the same decision, filtered to what this one issue
 *    contributes.
 *
 * The frontend holds no business rules. Everything it shows comes from one
 * resolver call, so the page and the MCP tools can never disagree.
 */
import React, { useCallback, useEffect, useState } from 'react';
import ForgeReconciler, {
  Button,
  Heading,
  Inline,
  Label,
  List,
  ListItem,
  Lozenge,
  ProgressBar,
  SectionMessage,
  Spinner,
  Stack,
  Text,
  Textfield,
} from '@forge/react';
import { invoke } from '@forge/bridge';

/**
 * @typedef {{status: 'loading'|'ready'|'error', data?: any, message?: string}} ViewState
 * @typedef {{status: 'idle'|'posting'|'posted'|'error', issueKey?: string, message?: string}} PostState
 */

const VERDICT = {
  go: { appearance: 'success', label: 'GO' },
  watch: { appearance: 'warning', label: 'WATCH' },
  hold: { appearance: 'danger', label: 'HOLD' },
};

const STATUS = {
  pass: { appearance: 'success', label: 'PASS' },
  warn: { appearance: 'warning', label: 'WARN' },
  fail: { appearance: 'danger', label: 'FAIL' },
};

const verdictOf = (verdict) => VERDICT[verdict] || VERDICT.hold;
const statusOf = (status) => STATUS[status] || STATUS.warn;

const Loading = () => (
  <Inline space="space.100" alignBlock="center">
    <Spinner size="small" />
    <Text>Reading the release…</Text>
  </Inline>
);

const Failure = ({ message, onRetry }) => (
  <SectionMessage appearance="error" title="Greenlight could not read this release">
    <Stack space="space.100">
      <Text>{message}</Text>
      <Inline>
        <Button appearance="default" onClick={onRetry}>
          Try again
        </Button>
      </Inline>
    </Stack>
  </SectionMessage>
);

const Verdict = ({ brief }) => {
  const verdict = verdictOf(brief.verdict);
  return (
    <Stack space="space.100">
      <Inline space="space.100" alignBlock="center" shouldWrap>
        <Lozenge appearance={verdict.appearance}>{verdict.label}</Lozenge>
        <Text weight="bold">{brief.score}/100</Text>
        <Text color="color.text.subtle">
          {brief.version.releaseDate ? `targets ${brief.version.releaseDate}` : 'no target date set'} ·{' '}
          {brief.stats.total - brief.stats.open} of {brief.stats.total} issues done
        </Text>
      </Inline>
      <Text weight="medium">{brief.headline}</Text>
    </Stack>
  );
};

const Gate = ({ gate }) => {
  const status = statusOf(gate.status);
  return (
    <Stack space="space.050">
      <Inline space="space.100" alignBlock="center" shouldWrap>
        <Lozenge appearance={status.appearance}>{status.label}</Lozenge>
        <Text weight="semibold">{gate.title}</Text>
        <Text size="small" color="color.text.subtle">
          weight {gate.weight}
        </Text>
      </Inline>
      <Text size="small" color="color.text.subtle">
        {gate.summary}
      </Text>
      {gate.evidence.slice(0, 3).map((evidence, index) => (
        <Text key={`${gate.id}-${index}`} size="small">
          • {evidence.issueKey} — {evidence.detail}
          {evidence.quote ? ` — “${evidence.quote}”` : ''}
        </Text>
      ))}
      {gate.evidenceCount > 3 ? (
        <Text size="small" color="color.text.subtle">
          +{gate.evidenceCount - 3} more in this gate
        </Text>
      ) : null}
    </Stack>
  );
};

const ShareBrief = ({ projectKey, versionName, postState, onPost }) => {
  const [target, setTarget] = useState('');
  const busy = postState.status === 'posting';
  return (
    <Stack space="space.100">
      <Heading size="small">Share this brief</Heading>
      <Text size="small" color="color.text.subtle">
        Posts the brief as a comment so the decision lives next to the work. Greenlight writes nothing until you press
        the button.
      </Text>
      <Inline space="space.100" alignBlock="end">
        <Label labelFor="greenlight-post-target">Issue key</Label>
        <Textfield
          id="greenlight-post-target"
          placeholder={`${projectKey}-123`}
          value={target}
          width="small"
          onChange={(event) => setTarget(event.target.value)}
        />
        <Button
          appearance="primary"
          isDisabled={!target.trim() || busy}
          onClick={() => onPost(target.trim().toUpperCase())}
        >
          {busy ? 'Posting…' : 'Post brief'}
        </Button>
      </Inline>
      <Text size="small" color="color.text.subtlest">
        Commenting on {versionName}. Requires the “write:jira-work” permission, which is requested at install.
      </Text>
      {postState.status === 'posted' ? (
        <SectionMessage appearance="success" title={`Posted to ${postState.issueKey}`}>
          <Text size="small">The brief is now a comment on that issue.</Text>
        </SectionMessage>
      ) : null}
      {postState.status === 'error' ? (
        <SectionMessage appearance="error" title="Could not post the brief">
          <Text size="small">{postState.message}</Text>
        </SectionMessage>
      ) : null}
    </Stack>
  );
};

const ProjectView = ({ data, onReload, postState, onPost }) => {
  const { brief, versions, selectedVersion, notes } = data;
  return (
    <Stack space="space.300">
      <Stack space="space.050">
        <Heading size="medium">Greenlight</Heading>
        <Text color="color.text.subtle">
          {data.project.name} · release readiness with receipts
        </Text>
      </Stack>

      {versions.length > 1 ? (
        <Inline space="space.050" shouldWrap>
          {versions.slice(0, 6).map((version) => (
            <Button
              key={version.name}
              appearance={version.name === selectedVersion ? 'primary' : 'subtle'}
              spacing="compact"
              onClick={() => onReload(version.name)}
            >
              {version.name}
            </Button>
          ))}
        </Inline>
      ) : null}

      <Stack space="space.150">
        <Inline space="space.100" alignBlock="center" shouldWrap>
          <Text weight="semibold">{selectedVersion}</Text>
          <Lozenge appearance={verdictOf(brief.verdict).appearance}>{verdictOf(brief.verdict).label}</Lozenge>
          <Text weight="bold">{brief.score}/100</Text>
        </Inline>
        <ProgressBar
          value={Math.max(0, Math.min(1, brief.score / 100))}
          appearance={brief.verdict === 'go' ? 'success' : 'default'}
          ariaLabel="Release readiness score"
        />
        <Text weight="medium">{brief.headline}</Text>
      </Stack>

      <Stack space="space.200">
        <Heading size="small">Gates</Heading>
        {brief.gates.map((gate) => (
          <Gate key={gate.id} gate={gate} />
        ))}
      </Stack>

      {brief.openQuestions.length ? (
        <Stack space="space.100">
          <Heading size="small">Unanswered questions ({brief.openQuestions.length})</Heading>
          <List type="unordered">
            {brief.openQuestions.slice(0, 5).map((question) => (
              <ListItem key={`${question.issueKey}-${question.commentId}`}>
                <Text size="small">
                  <Text as="strong">{question.issueKey}</Text> · {question.author} · {question.age} unanswered ·{' '}
                  {question.assignedTo || 'no owner'} — “{question.question}”
                </Text>
              </ListItem>
            ))}
          </List>
        </Stack>
      ) : null}

      <Stack space="space.100">
        <Heading size="small">Release notes draft</Heading>
        <Text size="small" color="color.text.subtle">
          {notes.counts.resolved} resolved issues · {notes.counts.sections} sections · {notes.counts.knownIssues} known
          issues, generated from the same snapshot
        </Text>
        {notes.sections.map((section) => (
          <Stack key={section.id} space="space.025">
            <Text size="small" weight="semibold">
              {section.title}
            </Text>
            {section.items.slice(0, 4).map((item) => (
              <Text key={item.key} size="small">
                • {item.summary} ({item.key})
              </Text>
            ))}
          </Stack>
        ))}
        {!notes.sections.length ? (
          <Text size="small" color="color.text.subtle">
            Nothing resolved in this version yet, so there is nothing to announce.
          </Text>
        ) : null}
      </Stack>

      <ShareBrief
        projectKey={brief.project.key}
        versionName={selectedVersion}
        postState={postState}
        onPost={onPost}
      />

      <Text size="small" color="color.text.subtlest">
        Receipts: {brief.stats.total} issues scanned · {brief.stats.questions} unanswered questions ·{' '}
        {brief.stats.blockers} blockers · {brief.stats.unassigned} unowned · source: {brief.source}
      </Text>
    </Stack>
  );
};

const IssueView = ({ data, postState, onPost, onReload }) => {
  const brief = data.brief;
  return (
    <Stack space="space.150">
      <Inline space="space.100" alignBlock="center" shouldWrap>
        <Heading size="small">Greenlight</Heading>
        {brief ? <Lozenge appearance={verdictOf(brief.verdict).appearance}>{verdictOf(brief.verdict).label}</Lozenge> : null}
        {brief ? (
          <Text weight="bold" size="small">
            {brief.score}/100
          </Text>
        ) : null}
      </Inline>
      <Text size="small" color="color.text.subtle">
        {data.project.key} · {data.selectedVersion || 'no unreleased version'}
      </Text>
      <Text size="small">{data.text}</Text>

      {data.impacts.map((impact) => (
        <Stack key={impact.gateId} space="space.025">
          <Inline space="space.050" alignBlock="center">
            <Lozenge appearance={statusOf(impact.status).appearance}>{statusOf(impact.status).label}</Lozenge>
            <Text size="small" weight="semibold">
              {impact.gateTitle}
            </Text>
          </Inline>
          {impact.reasons.map((reason, index) => (
            <Text key={`${impact.gateId}-${index}`} size="small" color="color.text.subtle">
              {reason.detail}
              {reason.quote ? ` — “${reason.quote}”` : ''}
            </Text>
          ))}
        </Stack>
      ))}

      {brief ? (
        <Inline space="space.100">
          <Button
            appearance="default"
            spacing="compact"
            isDisabled={postState.status === 'posting'}
            onClick={() => onPost(data.issueKey)}
          >
            {postState.status === 'posting' ? 'Posting…' : 'Post brief on this issue'}
          </Button>
          <Button appearance="subtle" spacing="compact" onClick={() => onReload()}>
            Re-check
          </Button>
        </Inline>
      ) : (
        <Inline>
          <Button appearance="subtle" spacing="compact" onClick={() => onReload()}>
            Re-check
          </Button>
        </Inline>
      )}

      {postState.status === 'posted' ? (
        <SectionMessage appearance="success" title={`Posted to ${postState.issueKey}`}>
          <Text size="small">The brief is now a comment on this issue.</Text>
        </SectionMessage>
      ) : null}
      {postState.status === 'error' ? (
        <SectionMessage appearance="error" title="Could not post the brief">
          <Text size="small">{postState.message}</Text>
        </SectionMessage>
      ) : null}
    </Stack>
  );
};

const App = () => {
  const [view, setView] = useState(/** @type {ViewState} */ ({ status: 'loading' }));
  const [postState, setPostState] = useState(/** @type {PostState} */ ({ status: 'idle' }));
  const [selectedVersion, setSelectedVersion] = useState(null);

  const load = useCallback(async (versionName = undefined) => {
    setView((current) => (current.status === 'ready' ? current : { status: 'loading' }));
    setPostState({ status: 'idle' });
    try {
      const data = /** @type {any} */ (await invoke('refresh', versionName ? { versionName } : {}));
      if (data?.ok) {
        setSelectedVersion(data.selectedVersion || null);
        setView({ status: 'ready', data });
      } else {
        setView({
          status: 'error',
          message: data?.error?.message || 'Greenlight could not read this release.',
        });
      }
    } catch (error) {
      setView({ status: 'error', message: error?.message || 'Greenlight could not reach Jira.' });
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const post = useCallback(
    async (issueKey) => {
      if (!issueKey) return;
      setPostState({ status: 'posting' });
      try {
        const result = /** @type {any} */ (
          await invoke('postBrief', {
            issueKey,
            projectKey: view.status === 'ready' ? view.data.project.key : undefined,
            versionName: selectedVersion || undefined,
          })
        );
        setPostState(
          result?.ok
            ? { status: 'posted', issueKey: result.issueKey }
            : { status: 'error', message: result?.error?.message || 'Jira rejected the comment.' },
        );
      } catch (error) {
        setPostState({ status: 'error', message: error?.message || 'Greenlight could not post the brief.' });
      }
    },
    [selectedVersion, view],
  );

  if (view.status === 'loading') return <Loading />;
  if (view.status === 'error') return <Failure message={view.message} onRetry={() => load(selectedVersion)} />;

  return view.data.mode === 'issue' ? (
    <IssueView data={view.data} postState={postState} onPost={post} onReload={() => load(selectedVersion)} />
  ) : (
    <ProjectView data={view.data} postState={postState} onPost={post} onReload={(name) => load(name)} />
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
