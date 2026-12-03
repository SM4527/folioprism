import Decimal from 'decimal.js';
import type { DriftRule, DriftSettings, DriftStatus } from './types';

export interface Band {
  target: Decimal;
  /** Null for caps. */
  lower: Decimal | null;
  upper: Decimal;
  /** Margin in pp after clamping, and whether clamping happened. */
  margin: Decimal;
  clamped: boolean;
}

const targetOf = (rule: DriftRule) => new Decimal(rule.type === 'asset_class' ? rule.target : rule.cap);

/** Band edges for a rule; the recovery margin is clamped to half the band for two-sided rules. */
export function bandOf(rule: DriftRule, settings: DriftSettings): Band {
  const target = targetOf(rule);
  const width = new Decimal(rule.width);
  const half = settings.bandMode === 'absolute' ? width : target.times(width).div(100);
  const margin = new Decimal(settings.recoveryMargin);
  if (rule.type !== 'asset_class') return { target, lower: null, upper: target.plus(half), margin, clamped: false };
  const clamped = margin.gt(half);
  return { target, lower: target.minus(half), upper: target.plus(half), margin: clamped ? half : margin, clamped };
}

/** True when the value is beyond an inclusive band edge. */
export const outsideBand = (actual: Decimal, { lower, upper }: Band) => (lower !== null && actual.lt(lower)) || actual.gt(upper);

/** Inclusive band; a breached rule stays breached until it is back inside by the margin. */
export function bandStatus(actual: Decimal, band: Band, wasBreached: boolean): DriftStatus {
  const { lower, upper } = band;
  if (outsideBand(actual, band)) return 'breached';
  if (!wasBreached) return 'ok';
  const recovered = (!lower || actual.gte(lower.plus(band.margin))) && actual.lte(upper.minus(band.margin));
  return recovered ? 'ok' : 'breached';
}
