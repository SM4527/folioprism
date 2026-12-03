import Decimal from 'decimal.js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SAMPLE_DRIFT_RULES, SAMPLE_HOLDINGS } from '../prisma/sample-data';

/*
 * The real loadAnalysis runs over the seeded sample holdings: the same holdings, fund resolution, direct-stock
 * metadata, style box and Prism View code as the live stack. Only the outside edges are fixed: the database,
 * fund imports, quotes (the curated mock quotes) and Yahoo metadata for the two direct stocks.
 */
const holdingRows = SAMPLE_HOLDINGS.map((h, i) => ({
  id: i + 1,
  portfolioId: 1,
  ticker: h.ticker,
  inputMode: h.inputMode,
  shares: h.shares && new Decimal(h.shares),
  dollarAmount: h.dollarAmount && new Decimal(h.dollarAmount),
}));

vi.mock('../src/lib/db', () => ({
  prisma: {
    portfolio: { findUniqueOrThrow: async () => ({ id: 1, name: 'My Portfolio', benchmarkTicker: 'SPY' }) },
    portfolioHolding: { findMany: async () => holdingRows },
  },
}));
vi.mock('../src/lib/fund-imports', () => ({ readImports: async () => new Map(), withImport: <T>(h: T) => h }));
vi.mock('../src/lib/market', async (importOriginal) => {
  const real = await importOriginal<typeof import('../src/lib/market')>();
  const { mockQuote } = await import('../src/lib/market/mock');
  return {
    ...real,
    getQuotes: async (tickers: string[]) =>
      new Map(tickers.map((t) => [t, { status: 'ok' as const, quote: mockQuote(t)! }])),
    // What Yahoo returns for the two direct stocks; the sample facts give their size and ratios.
    getMetadata: async (t: string) =>
      t === 'AAPL'
        ? { sector: 'technology', country: 'United States', marketCapMil: '4110120', pe: '37.37', pb: '5.01', ps: '9.0', pcf: '28.0' }
        : t === 'MSFT'
          ? { sector: 'technology', country: 'United States', marketCapMil: '2679810', pe: '24.7', pb: '8.3', ps: '11.0', pcf: '20.0' }
          : null,
  };
});

const { loadAnalysis } = await import('../src/lib/load-analysis');
const { DriftSettings, evaluateDrift } = await import('../src/lib/engine/drift');
const { ruleCreateSchema } = await import('../src/lib/drift-rule-input');
const { toEngineRule } = await import('../src/lib/drift-store');

/** Within two business days of the mock quote time (2026-11-18 21:00Z); stale prices would make every rule unknown. */
const NOW = new Date('2026-11-19T15:00:00Z');
const stored = SAMPLE_DRIFT_RULES.map((r, i) => ({ ...r, id: i + 1, previousStatus: null }));

describe('sample drift rules', () => {
  beforeEach(() => vi.stubEnv('MARKET_DATA_MODE', 'mock'));

  async function results() {
    const analysis = await loadAnalysis(true);
    return { analysis, out: evaluateDrift(analysis, stored.map((r) => toEngineRule(r as never)), DriftSettings.parse({}), {}, NOW) };
  }

  it('are valid rule bodies', () => {
    for (const r of SAMPLE_DRIFT_RULES) {
      expect(ruleCreateSchema.safeParse({ ...r, value: Number(r.value), width: Number(r.width) }).success).toBe(true);
    }
  });

  it('classify the direct stocks, so almost nothing is left in other', async () => {
    const { analysis } = await results();
    expect(Number(analysis.prismView.allocation.portfolio.other)).toBeLessThan(2);
  });

  it('breach exactly one rule, the single-stock cap, and every other rule is ok', async () => {
    const { out } = await results();
    expect(out.filter((r) => r.status === 'breached').map((r) => r.type)).toEqual(['single_stock']);
    expect(out.filter((r) => r.status === 'ok')).toHaveLength(out.length - 1);
  });

  it('keep every other rule at least 3 pp from its edge', async () => {
    const { out } = await results();
    for (const r of out.filter((x) => x.type !== 'single_stock')) {
      const actual = Number(r.actual);
      const room = Math.min(Number(r.upper) - actual, r.lower === null ? Infinity : actual - Number(r.lower));
      expect(room, r.label).toBeGreaterThanOrEqual(3);
    }
  });

  it('put the cap 1 to 1.5 pp below the top look-through stock', async () => {
    const { out } = await results();
    const r = out.find((x) => x.type === 'single_stock')!;
    const gap = Number(r.actual) - Number(r.target);
    expect(gap).toBeGreaterThanOrEqual(1);
    expect(gap).toBeLessThanOrEqual(1.5);
    expect(r.subjects.map((s) => [s.ticker, s.overCap])).toEqual([['AAPL', true]]);
  });

  it('would be unknown on stale prices, which is why the test pins now', async () => {
    const analysis = await loadAnalysis(true);
    const later = evaluateDrift(analysis, stored.map((r) => toEngineRule(r as never)), DriftSettings.parse({}), {}, new Date('2026-12-02T15:00:00Z'));
    expect(new Set(later.map((r) => r.status))).toEqual(new Set(['unknown']));
  });
});
