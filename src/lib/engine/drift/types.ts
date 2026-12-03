import { z } from 'zod';
import { ALLOCATION_KEYS, SECTORS } from '../taxonomy';
import type { AllocationKey, SectorKey } from '../taxonomy';

const pct = z.number().min(0).max(100);
const rule = { id: z.number().int(), label: z.string().min(1), width: z.number().min(0).default(0) };

/** One drift rule. Targets, caps and widths are percentages. */
export const DriftRule = z.discriminatedUnion('type', [
  z.object({ ...rule, type: z.literal('asset_class'), assetClass: z.enum(ALLOCATION_KEYS), target: pct }),
  z.object({ ...rule, type: z.literal('single_stock'), cap: pct }),
  z.object({ ...rule, type: z.literal('sector'), sector: z.enum(SECTORS), cap: pct }),
  z.object({ ...rule, type: z.literal('top10'), cap: pct }),
]);
export type DriftRule = z.infer<typeof DriftRule>;

/** One setting for the whole rule set. */
export const DriftSettings = z.object({
  bandMode: z.enum(['absolute', 'relative']).default('absolute'),
  /** Percentage points inside the band a breached rule must be back before it counts as recovered. */
  recoveryMargin: z.number().min(0).default(0.5),
  /** Equity look-through coverage (%) below which single-stock and sector rules are unknown. */
  coverageThreshold: z.number().min(0).max(100).default(80),
});
export type DriftSettings = z.infer<typeof DriftSettings>;

export const DriftStatus = z.enum(['ok', 'breached', 'unknown']);
export type DriftStatus = z.infer<typeof DriftStatus>;

export const UnknownReason = z.enum(['stale_prices', 'low_coverage', 'no_data']);
export type UnknownReason = z.infer<typeof UnknownReason>;

const pctString = z.string();

/** The result for one rule; percentages are 4dp strings. */
export const DriftResult = z.object({
  id: z.number().int(),
  type: z.enum(['asset_class', 'single_stock', 'sector', 'top10']),
  label: z.string(),
  status: DriftStatus,
  reason: UnknownReason.nullable(),
  /** What the percentages are a share of: the whole portfolio, or its stock (equity) part. */
  base: z.enum(['portfolio', 'equity']),
  /** The target, or the cap for cap rules. */
  target: pctString,
  actual: pctString.nullable(),
  /** Null for cap rules. */
  lower: pctString.nullable(),
  upper: pctString,
  /** Margin in pp applied to this rule (after clamping). */
  recoveryMargin: pctString,
  marginClamped: z.boolean(),
  /** Breached but back inside the band, waiting out the recovery margin. */
  recovering: z.boolean(),
  /**
   * Single-stock rules, while breached: every ticker above the recovery line (cap minus margin), largest first.
   * overCap is false for tickers in the margin zone, still above the recovery line but not above the cap.
   */
  subjects: z.array(z.object({ ticker: z.string(), pct: pctString, overCap: z.boolean() })),
});
export type DriftResult = z.infer<typeof DriftResult>;

/** Last evaluated status by rule id; only `breached` changes the next result. */
export type PreviousStatus = Record<number, DriftStatus | undefined>;

/**
 * The slice of the analysis the engine reads. Build it with mergeShareClasses=1
 * (GET /api/analysis?mergeShareClasses=1) so single-stock and top-10 rules see
 * each company once, not once per share class.
 */
export interface DriftInput {
  summary: { asOf: string | null };
  intersection: {
    rows: { ticker: string; portfolioPct: string }[];
    /** Covered stock exposure over stock exposure; null when the portfolio holds no stocks. */
    coverage: { equityLookThroughPct: string | null };
  };
  prismView: {
    allocation: { portfolio: Record<AllocationKey, string> };
    sectors: { portfolio: { leaves: Record<SectorKey, string> } | null };
  };
}
