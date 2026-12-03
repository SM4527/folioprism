import Decimal from 'decimal.js';
import type { DriftInput, DriftRule } from './types';

export interface Measure {
  actual: Decimal;
  /** Single-stock rules: every stock, largest first. */
  ranked: { ticker: string; pct: Decimal }[];
}

const byPctDesc = (a: Decimal, b: Decimal) => b.comparedTo(a);

/** The measured percentage for a rule, or null when the analysis has no data for it. */
export function measure(rule: DriftRule, input: DriftInput): Measure | null {
  if (rule.type === 'asset_class') {
    return { actual: new Decimal(input.prismView.allocation.portfolio[rule.assetClass]), ranked: [] };
  }
  if (rule.type === 'sector') {
    const sectors = input.prismView.sectors.portfolio;
    return sectors ? { actual: new Decimal(sectors.leaves[rule.sector]), ranked: [] } : null;
  }
  const ranked = input.intersection.rows
    .map((r) => ({ ticker: r.ticker, pct: new Decimal(r.portfolioPct) }))
    .sort((a, b) => byPctDesc(a.pct, b.pct));
  if (ranked.length === 0) return null;
  if (rule.type === 'single_stock') return { actual: ranked[0].pct, ranked };
  return { actual: Decimal.sum(...ranked.slice(0, 10).map((r) => r.pct)), ranked: [] };
}
