import { createHash } from 'node:crypto';
import Decimal from 'decimal.js';
import { lookThroughList, okQuotes } from '@/lib/analysis';
import { TOP_N } from '@/lib/engine/intersection';
import { groupTicker, shareClassSiblings } from '@/lib/engine/ticker';
import type { IntersectionRow } from '@/lib/engine/types';
import { cachedSource, loadInputs } from '@/lib/load-analysis';

export interface ExposureResult {
  ticker: string;
  held: boolean;
  totalPct: string;
  directPct: string;
  viaFunds: { fund: string; pct: string }[];
  inTop50: boolean;
  rank: number | null;
  mergedWith: string[];
}

export interface Exposure {
  asOf: string;
  priceTime: string | null;
  coveragePct: string | null;
  mergeShareClasses: boolean;
  results: ExposureResult[];
}

interface Snapshot {
  rows: Map<string, { row: IntersectionRow; rank: number }>;
  funds: Set<string>;
  priceTime: string | null;
  coveragePct: string | null;
  noData: boolean;
}

const PCT = (d: { toFixed(dp: number): string }) => d.toFixed(4);

let memo: { key: string; snapshot: Snapshot } | undefined;

/** The full ranking, rebuilt only when the holdings, prices, fund holdings (imports included) or merge flag change. */
async function snapshot(mergeShareClasses: boolean): Promise<Snapshot> {
  const { holdings, quotes, market } = await loadInputs(cachedSource);
  const key = createHash('sha1')
    .update(JSON.stringify([holdings, [...okQuotes(quotes)], market.funds, mergeShareClasses]))
    .digest('hex');
  if (memo?.key === key) return memo.snapshot;
  const { result, coveragePct, priceTime } = lookThroughList(holdings, quotes, market.funds, mergeShareClasses);
  const rows = new Map(result.rows.map((row, i) => [row.ticker, { row, rank: i + 1 }]));
  const snap = { rows, funds: new Set(Object.keys(market.funds)), priceTime, coveragePct, noData: result.totalCents === 0n };
  memo = { key, snapshot: snap };
  return snap;
}

function resultFor(ticker: string, snap: Snapshot, merge: boolean): ExposureResult {
  const hit = snap.rows.get(groupTicker(ticker, merge));
  const mergedWith = merge ? shareClassSiblings(ticker) : [];
  if (!hit) return { ticker, held: false, totalPct: '0.0000', directPct: '0.0000', viaFunds: [], inTop50: false, rank: null, mergedWith };
  const { row, rank } = hit;
  const isFund = (c: { sourceTicker: string }) => snap.funds.has(c.sourceTicker);
  const direct = row.children.filter((c) => !isFund(c)).reduce((sum, c) => sum.plus(c.portfolioPct), new Decimal(0));
  return {
    ticker,
    held: true,
    totalPct: PCT(row.portfolioPct),
    directPct: PCT(direct),
    viaFunds: row.children.filter(isFund).map((c) => ({ fund: c.sourceTicker, pct: PCT(c.portfolioPct) })),
    inTop50: rank <= TOP_N,
    rank,
    mergedWith,
  };
}

/** Look-through exposure for the asked tickers, read only from stored holdings and cached market data; null when there is no data. */
export async function exposureFor(tickers: string[], mergeShareClasses: boolean): Promise<Exposure | null> {
  const snap = await snapshot(mergeShareClasses);
  if (snap.noData) return null;
  return {
    asOf: new Date().toISOString(),
    priceTime: snap.priceTime,
    coveragePct: snap.coveragePct,
    mergeShareClasses,
    results: tickers.map((t) => resultFor(t, snap, mergeShareClasses)),
  };
}
