import Decimal from 'decimal.js';
import { bandOf, bandStatus, outsideBand } from './band';
import { measure } from './measure';
import { isStale } from './unknown';
import type { DriftInput, DriftResult, DriftRule, DriftSettings, PreviousStatus, UnknownReason } from './types';

export * from './types';

const fmt = (d: Decimal) => d.toFixed(4, Decimal.ROUND_HALF_EVEN);
const usesCoverage = (rule: DriftRule) => rule.type === 'single_stock' || rule.type === 'sector';

/** Pure drift check of every rule against one analysis; `now` is passed in, never read. */
export function evaluateDrift(
  input: DriftInput,
  rules: DriftRule[],
  settings: DriftSettings,
  previousStatus: PreviousStatus,
  now: Date,
): DriftResult[] {
  const stale = isStale(input.summary.asOf, now);
  const coverage = input.intersection.coverage.equityLookThroughPct;
  const lowCoverage = coverage !== null && new Decimal(coverage).lt(settings.coverageThreshold);

  return rules.map((rule) => {
    const band = bandOf(rule, settings);
    const m = stale ? null : measure(rule, input);
    let reason: UnknownReason | null = null;
    if (stale) reason = 'stale_prices';
    else if (usesCoverage(rule) && coverage === null) reason = 'no_data';
    else if (usesCoverage(rule) && lowCoverage) reason = 'low_coverage';
    else if (!m) reason = 'no_data';

    const known = reason === null && m !== null;
    const status = known ? bandStatus(m.actual, band, previousStatus[rule.id] === 'breached') : 'unknown';
    const breached = status === 'breached';
    const line = band.upper.minus(band.margin);
    const subjects = known && breached ? m.ranked.filter((r) => r.pct.gt(line)) : [];
    return {
      id: rule.id,
      type: rule.type,
      label: rule.label,
      status,
      reason,
      base: rule.type === 'sector' ? 'equity' : 'portfolio',
      target: fmt(band.target),
      actual: known ? fmt(m.actual) : null,
      lower: band.lower ? fmt(band.lower) : null,
      upper: fmt(band.upper),
      recoveryMargin: fmt(band.margin),
      marginClamped: band.clamped,
      recovering: known && breached && !outsideBand(m.actual, band),
      subjects: subjects.map((s) => ({ ticker: s.ticker, pct: fmt(s.pct), overCap: s.pct.gt(band.upper) })),
    };
  });
}
