import type { DriftResult } from '@/lib/engine/drift';

export const RULE_TYPES = [
  ['asset_class', 'Asset class target'],
  ['single_stock', 'Single-stock cap'],
  ['sector', 'Sector cap'],
  ['top10', 'Top-10 cap'],
] as const;

export const ASSET_CLASSES = [
  ['usStock', 'US stocks'],
  ['nonUsStock', 'Non-US stocks'],
  ['bond', 'Bonds'],
  ['cash', 'Cash'],
  ['other', 'Other'],
] as const;

export const REASONS: Record<string, string> = {
  stale_prices: 'Prices are more than 2 business days old',
  low_coverage: 'Equity look-through coverage is below the threshold',
  no_data: 'No data for this rule',
};

/** The reason line for an unknown rule; the equity look-through coverage is named with its value. */
export function reasonText(reason: string, coveragePct: string | null): string {
  if (reason === 'low_coverage' && coveragePct !== null) {
    return `Equity look-through coverage is ${pct2(coveragePct)}%, below the threshold`;
  }
  if (reason === 'no_data' && coveragePct === null) return 'No stocks held: equity look-through coverage is not defined';
  return REASONS[reason];
}

const pct2 = (s: string) => Number(s).toFixed(2);

const pp = (s: string) => Number(s).toFixed(2);

/** "70.00 to 80.00%" for a two-sided band, "up to 10.00%" for a cap. */
export function bandText({ lower, upper }: Pick<DriftResult, 'lower' | 'upper'>): string {
  return lower === null ? `up to ${pp(upper)}%` : `${pp(lower)} to ${pp(upper)}%`;
}

export const pctText = (s: string | null) => (s === null ? 'n/a' : `${pp(s)}%`);
