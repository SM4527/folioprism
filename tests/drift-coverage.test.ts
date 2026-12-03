import { describe, expect, it } from 'vitest';
import { buildAnalysis } from '../src/lib/analysis';
import { DriftRule, DriftSettings, evaluateDrift } from '../src/lib/engine/drift';
import type { HoldingRow } from '../src/lib/holdings';
import type { FundHoldings, QuoteResult, StockMetadata } from '../src/lib/market/types';

const NOW = new Date('2026-11-19T15:00:00Z');
const quote = (type: string): QuoteResult => ({
  status: 'ok',
  quote: { price: '100.00', currency: 'USD', name: 'n', quoteType: type, asOf: '2026-11-18T21:00:00.000Z', source: 'yahoo', stale: false },
});
const quotes = new Map<string, QuoteResult>([
  ['AAPL', quote('EQUITY')],
  ['STKFUND', quote('MUTUALFUND')],
  ['BONDFUND', quote('MUTUALFUND')],
]);
const aapl: StockMetadata = { sector: 'technology', country: 'United States', marketCapMil: '4000000', pe: '30', pb: '5', ps: '8', pcf: '20' };

/** A fund with constituents as [ticker, weightPct] and a known equity share, or null aggregates when unknown. */
function fund(weights: [string, string][], equityPct: string | null): FundHoldings {
  return {
    name: 'Fund',
    source: 'curated',
    constituents: weights.map(([ticker, weightPct]) => ({ ticker, name: ticker, weightPct })),
    aggregates:
      equityPct === null
        ? null
        : { assetAllocation: null, equityPct, sectors: null, regions: null, styleBox: null, valuation: null, expenseRatioPct: null, bond: null },
  };
}

const dollars = (id: number, ticker: string, amount: string): HoldingRow => ({ id, ticker, inputMode: 'DOLLARS', dollarAmount: amount });

function drift(holdings: HoldingRow[], funds: Record<string, FundHoldings>) {
  const analysis = buildAnalysis(
    { name: 'P', benchmarkTicker: 'SPY' },
    holdings,
    quotes,
    { funds, metadata: { AAPL: aapl }, benchmark: null },
    true,
  );
  const rules = [
    { id: 1, type: 'single_stock', label: 'Cap', cap: 90 },
    { id: 2, type: 'sector', label: 'Tech', sector: 'technology', cap: 99 },
    { id: 3, type: 'asset_class', label: 'Cash', assetClass: 'cash', target: 50, width: 5 },
  ].map((r) => DriftRule.parse(r));
  return { analysis, results: evaluateDrift(analysis, rules, DriftSettings.parse({}), {}, NOW) };
}

describe('equity look-through coverage', () => {
  it('ignores cash and bonds: a portfolio half in cash with full stock coverage evaluates every rule', () => {
    const { analysis, results } = drift(
      [dollars(1, 'CASH', '40000.00'), dollars(2, 'BONDFUND', '10000.00'), dollars(3, 'STKFUND', '30000.00'), dollars(4, 'AAPL', '20000.00')],
      { STKFUND: fund([['AAPL', '60'], ['MSFT', '40']], '100'), BONDFUND: fund([], '0') },
    );
    expect(Number(analysis.intersection.coverage.lookThroughPct)).toBeLessThan(80);
    expect(analysis.intersection.coverage.equityLookThroughPct).toBe('100.0000');
    expect(results.map((r) => r.status)).not.toContain('unknown');
  });

  it('a stock fund missing holdings gives low_coverage on single-stock and sector rules only', () => {
    const { analysis, results } = drift(
      [dollars(1, 'CASH', '50000.00'), dollars(2, 'STKFUND', '50000.00')],
      { STKFUND: fund([['AAPL', '20']], '100') },
    );
    expect(analysis.intersection.coverage.equityLookThroughPct).toBe('20.0000');
    expect(results.map((r) => [r.status, r.reason])).toEqual([
      ['unknown', 'low_coverage'],
      ['unknown', 'low_coverage'],
      ['ok', null],
    ]);
  });

  it('counts only the equity part of a fund with an equity share', () => {
    const { analysis } = drift([dollars(1, 'STKFUND', '100000.00')], { STKFUND: fund([['AAPL', '30'], ['MSFT', '30']], '60') });
    expect(analysis.intersection.coverage.equityLookThroughPct).toBe('100.0000');
  });

  it('counts a fund with an unknown equity share in full', () => {
    const { analysis } = drift([dollars(1, 'AAPL', '50000.00'), dollars(2, 'STKFUND', '50000.00')], { STKFUND: fund([], null) });
    expect(analysis.intersection.coverage.equityLookThroughPct).toBe('50.0000');
  });

  it('is null with no stock exposure, so the rules are no_data and not low_coverage', () => {
    const { analysis, results } = drift([dollars(1, 'CASH', '50000.00'), dollars(2, 'BONDFUND', '50000.00')], { BONDFUND: fund([], '0') });
    expect(analysis.intersection.coverage.equityLookThroughPct).toBeNull();
    expect(results.map((r) => [r.status, r.reason])).toEqual([
      ['unknown', 'no_data'],
      ['unknown', 'no_data'],
      ['ok', null],
    ]);
  });
});
