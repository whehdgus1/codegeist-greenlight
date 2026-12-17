#!/usr/bin/env node
/**
 * Validate manifest.yml with Atlassian's own validator — the same package
 * `forge deploy` uses, minus the login. Run it before deploying:
 *
 *   node tools/validate-manifest.mjs
 *
 * Exits non-zero on any unexpected error; prints warnings without failing.
 *
 * One known discrepancy is tolerated: `app.rovo` is required by the Forge CLI
 * (and from 2027-01-05 by the platform) for apps that declare `rovo:mcp`, but
 * the published schema in @forge/manifest 13.11.0 does not know the key yet and
 * reports "app should NOT have additional property 'rovo'". The CLI accepts it;
 * see docs/SETUP.md for the fallback if a deploy ever rejects it.
 */
import { ProcessorBuilder, ValidationTypes } from '@forge/manifest';

const results = await ProcessorBuilder.instance().withValidation(ValidationTypes.FULL).build().process();
const entries = results.errors || [];

const KNOWN_SCHEMA_LAG = /app should NOT have additional property 'rovo'/;

const errors = entries.filter((entry) => entry.level === 'error' && !KNOWN_SCHEMA_LAG.test(entry.message));
const warnings = entries.filter((entry) => entry.level === 'warning');
const known = entries.filter((entry) => KNOWN_SCHEMA_LAG.test(entry.message));

for (const warning of warnings) {
  console.warn(`warning: ${warning.message}${warning.reference ? ` (${warning.reference})` : ''}`);
}
for (const note of known) {
  console.log(
    `note: ${note.message} — expected: the published schema lags the CLI for app.rovo (required from 2027-01-05)`,
  );
}
for (const error of errors) {
  console.error(`error: ${error.message}${error.reference ? ` (${error.reference})` : ''}`);
  if (error.line) console.error(`       line ${error.line}:${error.column ?? 0}`);
}

const ok = errors.length === 0;
console.log(
  ok
    ? `manifest.yml is valid (${warnings.length} warning${warnings.length === 1 ? '' : 's'}, ${known.length} known schema lag)`
    : `manifest.yml is INVALID (${errors.length} error${errors.length === 1 ? '' : 's'})`,
);

process.exit(ok ? 0 : 1);
