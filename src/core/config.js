/**
 * Greenlight configuration.
 *
 * The thresholds are the product: a team can argue with a number, but only if
 * the number has a stated rule behind it. Everything here is explainable in one
 * sentence and can be overridden per installation later.
 */

export const DEFAULT_CONFIG = Object.freeze({
  /** Points removed from a perfect 100 when a gate fails; half that on a warning. */
  weights: Object.freeze({
    blockers: 30,
    questions: 20,
    ownership: 15,
    inflight: 15,
    churn: 10,
    freshness: 10,
  }),
  /** An unanswered question counts against the release once it is this old. */
  questionMaxAgeDays: 2,
  /** This many unanswered questions turns the gate into a failure. */
  questionFailAt: 3,
  /** An in-flight issue untouched for this long is a freshness risk. */
  staleDays: 5,
  /** Issues created within this window before the release date are scope churn. */
  churnWindowDays: 7,
  /** This many late additions turns the churn gate into a failure. */
  churnFailAt: 3,
  /** This many unfinished, unowned issues turns ownership into a failure. */
  unassignedFailAt: 3,
  /** Work in flight only fails the gate above this count and this share. */
  inflightFailMin: 3,
  inflightFailRatio: 0.25,
  /** Priority names treated as release blockers while unfinished. */
  blockerPriorities: Object.freeze(['Highest', 'High', 'Blocker', 'Critical', 'P0', 'P1']),
  /** Link type words that mean "this work waits on other work". */
  blockedLinkWords: Object.freeze(['blocked']),
});

/** Merge a partial override (e.g. from a config screen) over the defaults. */
export function mergeConfig(overrides = {}) {
  const merged = { ...DEFAULT_CONFIG, ...overrides };
  merged.weights = { ...DEFAULT_CONFIG.weights, ...(overrides.weights || {}) };
  merged.blockerPriorities = overrides.blockerPriorities || DEFAULT_CONFIG.blockerPriorities;
  merged.blockedLinkWords = overrides.blockedLinkWords || DEFAULT_CONFIG.blockedLinkWords;
  return merged;
}
