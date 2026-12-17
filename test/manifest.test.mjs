/**
 * Manifest contract test.
 *
 * The app cannot be deployed without an Atlassian account, so this test does the
 * checking a deploy would otherwise catch: every MCP tool and agent action points
 * at an action that exists, every action points at a function handler that exists,
 * every handler is exported from src/index.js, and the Rovo resource files are on
 * disk. It also enforces the field limits Atlassian applies.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const manifest = parse(readFileSync(resolve(root, 'manifest.yml'), 'utf8'));
const indexSource = readFileSync(resolve(root, 'src/index.js'), 'utf8');

const modules = manifest.modules || {};
const functions = modules.function || [];
const actions = modules.action || [];
const mcpServers = modules['rovo:mcp'] || [];
const agents = modules['rovo:agent'] || [];

const functionKeys = new Set(functions.map((fn) => fn.key));
const actionKeys = new Set(actions.map((action) => action.key));

/** Every name exported from src/index.js, e.g. `export { shipReadiness } from ...` */
function exportedNames(source) {
  const names = new Set();
  const re = /export\s*\{([^}]+)\}/g;
  let match;
  while ((match = re.exec(source))) {
    for (const part of match[1].split(',')) {
      const name = part.trim().split(/\s+as\s+/).pop();
      if (name) names.add(name);
    }
  }
  return names;
}

test('the manifest has the three required top-level properties', () => {
  assert.ok(manifest.app?.id, 'app.id is required');
  assert.ok(modules && Object.keys(modules).length > 0, 'modules are required');
  assert.ok(Array.isArray(manifest.permissions?.scopes), 'permissions.scopes is required');
});

test('every function handler is exported from src/index.js', () => {
  const exported = exportedNames(indexSource);
  for (const fn of functions) {
    const [file, handler] = String(fn.handler).split('.');
    assert.equal(file, 'index', `handler ${fn.handler} must resolve to src/index.js`);
    assert.ok(exported.has(handler), `src/index.js does not export ${handler}`);
  }
});

test('every MCP tool names an action that exists', () => {
  for (const server of mcpServers) {
    assert.ok(server.name.length <= 30, 'MCP server name must be 30 characters or fewer');
    assert.ok(server.tools.length <= 50, 'at most 50 tools per MCP server');
    for (const tool of server.tools) {
      assert.ok(actionKeys.has(tool), `MCP tool ${tool} has no matching action module`);
      assert.ok(tool.length < 64, `tool key ${tool} is too long`);
    }
  }
  assert.ok(mcpServers.length <= 1, 'an app can define at most one rovo:mcp module');
});

test('every agent action exists and every agent prompt resource is on disk', () => {
  for (const agent of agents) {
    assert.ok(agent.name.length <= 30, 'agent name must be 30 characters or fewer');
    for (const action of agent.actions || []) {
      assert.ok(actionKeys.has(action), `agent action ${action} has no matching action module`);
    }
    const prompt = String(agent.prompt || '');
    const match = prompt.match(/^resource:([^;]+);(.+)$/);
    assert.ok(match, 'agent prompt must be a resource reference');
    const resource = (manifest.resources || []).find((entry) => entry.key === match[1]);
    assert.ok(resource, `resource ${match[1]} is not declared`);
    const filePath = resolve(root, resource.path, match[2]);
    assert.ok(existsSync(filePath), `prompt file missing: ${filePath}`);
  }
});

test('every action is well formed and wired to a function', () => {
  for (const action of actions) {
    assert.ok(actionKeys.has(action.key));
    assert.ok(functionKeys.has(action.function), `action ${action.key} points at unknown function ${action.function}`);
    assert.ok(['GET', 'CREATE', 'UPDATE', 'DELETE'].includes(action.actionVerb), `bad actionVerb on ${action.key}`);
    assert.ok(action.description && action.description.length > 20, `action ${action.key} needs a real description`);
    // Atlassian rejects action descriptions over 255 characters.
    assert.ok(
      action.description.length <= 255,
      `action ${action.key} description is ${action.description.length} characters; the limit is 255`,
    );
    for (const [name, input] of Object.entries(action.inputs || {})) {
      assert.ok(['string', 'number', 'boolean'].includes(input.type), `input ${name} has an unsupported type`);
      assert.equal(typeof input.required, 'boolean', `input ${name} needs an explicit required flag`);
      assert.ok(input.description, `input ${name} needs a description`);
    }
  }
});

test('app.rovo metadata satisfies the limits Atlassian enforces', () => {
  const rovo = manifest.app?.rovo;
  assert.ok(rovo, 'app.rovo is required for rovo:mcp apps');
  assert.ok(rovo.tag.length <= 8, 'rovo tag must be 8 characters or fewer');
  assert.ok(rovo.description.length <= 100, 'rovo description must be 100 characters or fewer');
  const keywordLength = (rovo.keywords || []).join('').length;
  assert.ok(keywordLength <= 50, `rovo keywords must total 50 characters or fewer, got ${keywordLength}`);
});

test('the issue panel declares an icon from a declared resource', () => {
  const panel = (modules['jira:issuePanel'] || [])[0];
  const match = String(panel.icon || '').match(/^resource:([^;]+);(.+)$/);
  assert.ok(match, 'issue panel icon must be a resource reference');
  const resource = (manifest.resources || []).find((entry) => entry.key === match[1]);
  assert.ok(resource, `icon resource ${match[1]} is not declared`);
  assert.ok(existsSync(resolve(root, resource.path, match[2])), 'icon file is missing');
});

test('the UI modules point at the declared frontend resource', () => {
  const resourceKeys = new Set((manifest.resources || []).map((resource) => resource.key));
  for (const moduleName of ['jira:issuePanel', 'jira:projectPage']) {
    for (const entry of modules[moduleName] || []) {
      assert.ok(resourceKeys.has(entry.resource), `${moduleName} uses unknown resource ${entry.resource}`);
      assert.equal(entry.render, 'native', `${moduleName} must render native UI Kit`);
      assert.ok(functionKeys.has(entry.resolver?.function), `${moduleName} resolver is not a declared function`);
      // The validator requires an icon on the issue panel.
      assert.ok(entry.icon || entry.resource, `${moduleName} needs an icon or a resource`);
    }
  }
});

test('the app requests only the scopes it needs', () => {
  const scopes = manifest.permissions.scopes;
  assert.deepEqual([...scopes].sort(), ['read:jira-work', 'write:jira-work']);
});
