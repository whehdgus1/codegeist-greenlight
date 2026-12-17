/**
 * Forge entry points.
 *
 * - `handler` backs the resolvers used by the issue panel and project page.
 * - The four action functions back both the `rovo:mcp` tools and the Rovo agent,
 *   so the chat answer and the MCP answer come from exactly the same code.
 */
export { handler } from './resolvers/index.js';
export { shipReadiness, releaseBlockers, unansweredQuestions, draftNotes } from './actions/index.js';
