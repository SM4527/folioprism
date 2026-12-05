import Decimal from 'decimal.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import mockFunds from '../data/mock-funds.json';

const writes = vi.hoisted(() => ({
  marketDataCache: { upsert: vi.fn(), create: vi.fn(), update: vi.fn(), delete: vi.fn(), deleteMany: vi.fn(), createMany: vi.fn(), updateMany: vi.fn() },
  fundHoldingsImport: { upsert: vi.fn(), create: vi.fn(), update: vi.fn(), delete: vi.fn(), deleteMany: vi.fn() },
  portfolioHolding: { create: vi.fn(), update: vi.fn(), upsert: vi.fn(), delete: vi.fn(), deleteMany: vi.fn() },
  portfolio: { upsert: vi.fn(), update: vi.fn(), create: vi.fn() },
  $transaction: vi.fn(),
  $executeRaw: vi.fn(),
  $queryRaw: vi.fn(),
}));
const reads = vi.hoisted(() => ({
  holdings: [] as { id: number; ticker: string; inputMode: 'SHARES' | 'DOLLARS'; shares: unknown; dollarAmount: unknown }[],
  cache: [] as { ticker: string; dataType: string; payloadJson: unknown; fetchedAt: Date }[],
}));
const prisma = vi.hoisted(() => ({
  portfolio: { findUniqueOrThrow: vi.fn(), ...writes.portfolio },
  portfolioHolding: { findMany: vi.fn(), ...writes.portfolioHolding },
  marketDataCache: { findMany: vi.fn(), ...writes.marketDataCache },
  fundHoldingsImport: { findMany: vi.fn(), ...writes.fundHoldingsImport },
  $transaction: writes.$transaction,
  $executeRaw: writes.$executeRaw,
  $queryRaw: writes.$queryRaw,
}));
vi.mock('../src/lib/db', () => ({ prisma }));
vi.mock('next/server', () => ({ connection: async () => {} }));
vi.mock('../src/lib/market/yahoo', async () => ({
  ...(await vi.importActual<object>('../src/lib/market/yahoo')),
  fetchYahooQuotes: vi.fn(),
  fetchYahooHoldings: vi.fn(),
  fetchYahooMetadata: vi.fn(),
}));
vi.mock('../src/lib/market/google', () => ({ fetchGoogleQuote: vi.fn() }));

const route = await import('../src/app/api/exposure/route');
const { loadAnalysis } = await import('../src/lib/load-analysis');
const { fetchYahooQuotes, fetchYahooHoldings, fetchYahooMetadata } = await import('../src/lib/market/yahoo');
const { fetchGoogleQuote } = await import('../src/lib/market/google');
const { SAMPLE_HOLDINGS } = await import('../prisma/sample-data');

const money = (v: string | null) => (v === null ? null : new Decimal(v));
const setHoldings = (list: readonly { ticker: string; inputMode: string; shares: string | null; dollarAmount: string | null }[]) => {
  reads.holdings = list.map((h, i) => ({
    id: i + 1,
    ticker: h.ticker,
    inputMode: h.inputMode as 'SHARES' | 'DOLLARS',
    shares: money(h.shares),
    dollarAmount: money(h.dollarAmount),
  }));
};

const fetchSpy = vi.fn();
const get = (query: string, headers: Record<string, string> = { host: 'localhost:8420' }) =>
  route.GET(new Request(`http://localhost:8420/api/exposure${query}`, { method: 'GET', headers }));

const resultSchema = z.strictObject({
  ticker: z.string(),
  held: z.boolean(),
  totalPct: z.string(),
  directPct: z.string(),
  viaFunds: z.array(z.strictObject({ fund: z.string(), pct: z.string() })),
  inTop50: z.boolean(),
  rank: z.number().int().nullable(),
  mergedWith: z.array(z.string()),
});
/** Equivalent of the strict schema prism-mcp v0.5.4 applies to this response. */
const exposureSchema = z.strictObject({
  asOf: z.string(),
  priceTime: z.string().nullable(),
  coveragePct: z.string().nullable(),
  mergeShareClasses: z.boolean(),
  results: z.array(resultSchema),
});

const body = async (res: Response) => exposureSchema.parse(await res.json());

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv('MARKET_DATA_MODE', 'mock');
  vi.stubGlobal('fetch', fetchSpy);
  reads.cache = [];
  setHoldings(SAMPLE_HOLDINGS);
  prisma.portfolio.findUniqueOrThrow.mockResolvedValue({ id: 1, name: 'My Portfolio', benchmarkTicker: 'SPY' });
  prisma.portfolioHolding.findMany.mockImplementation(async () => reads.holdings);
  prisma.marketDataCache.findMany.mockImplementation(async ({ where }: { where: { dataType: string; ticker: { in: string[] } } }) =>
    reads.cache.filter((r) => r.dataType === where.dataType && where.ticker.in.includes(r.ticker)),
  );
  prisma.fundHoldingsImport.findMany.mockResolvedValue([]);
});
afterEach(() => vi.unstubAllEnvs());

function expectNothingFetchedOrWritten() {
  for (const fn of [fetchYahooQuotes, fetchYahooHoldings, fetchYahooMetadata, fetchGoogleQuote, fetchSpy]) expect(fn).not.toHaveBeenCalled();
  for (const group of Object.values(writes)) {
    for (const fn of typeof group === 'function' ? [group] : Object.values(group)) expect(fn).not.toHaveBeenCalled();
  }
}

describe('GET /api/exposure response', () => {
  it('matches the strict prism-mcp schema and echoes normalized tickers in the asked order', async () => {
    const res = await get('?ticker=aapl,BRK-B,zzzz,AAPL');
    expect(res.status).toBe(200);
    const out = await body(res);
    expect(out.mergeShareClasses).toBe(true);
    expect(out.results.map((r) => r.ticker)).toEqual(['AAPL', 'BRK.B', 'ZZZZ']);
    expect(out.priceTime).toMatch(/^\d{4}-\d\d-\d\dT/);
    expect(out.coveragePct).toMatch(/^\d+\.\d{4}$/);
    expect(JSON.stringify(out)).not.toMatch(/cents|dollar|totalCents|valueCents/i);
  });

  it('returns zeros for a ticker that is not held', async () => {
    const out = await body(await get('?ticker=ZZZZ'));
    expect(out.results[0]).toEqual({ ticker: 'ZZZZ', held: false, totalPct: '0.0000', directPct: '0.0000', viaFunds: [], inTop50: false, rank: null, mergedWith: [] });
  });

  it('splits direct and fund exposure that sum to the total at 4dp', async () => {
    const out = await body(await get('?ticker=AAPL'));
    const r = out.results[0];
    expect(r.held).toBe(true);
    expect(r.directPct).not.toBe('0.0000');
    expect(r.viaFunds.length).toBeGreaterThan(0);
    const sum = r.viaFunds.reduce((s, f) => s.plus(f.pct), new Decimal(r.directPct));
    expect(sum.toFixed(4)).toBe(r.totalPct);
  });

  it('reports a fund-only stock beyond the Top 50 with its real percent and rank', async () => {
    const smallest = mockFunds.VTI.constituents[400].ticker;
    const r = (await body(await get(`?ticker=${smallest}`))).results[0];
    expect(r).toMatchObject({ held: true, inTop50: false, directPct: '0.0000' });
    expect(r.rank).toBeGreaterThan(50);
    expect(r.viaFunds.map((f) => f.fund)).toContain('VTI');
    expect(new Decimal(r.totalPct).gt(0)).toBe(true);
  });
});

describe('share classes', () => {
  it('echoes the asked ticker and lists siblings; rank and percent are the group', async () => {
    const out = await body(await get('?ticker=GOOG,GOOGL,BRK.A'));
    const [goog, googl, brka] = out.results;
    expect(goog).toMatchObject({ ticker: 'GOOG', mergedWith: ['GOOGL'] });
    expect(googl).toMatchObject({ ticker: 'GOOGL', mergedWith: ['GOOG'] });
    expect(brka.mergedWith).toEqual(['BRK.B']);
    expect([goog.totalPct, goog.rank]).toEqual([googl.totalPct, googl.rank]);
  });

  it('keeps classes apart with mergeShareClasses=0', async () => {
    const out = await body(await get('?ticker=GOOG,GOOGL&mergeShareClasses=0'));
    expect(out.mergeShareClasses).toBe(false);
    const [goog, googl] = out.results;
    expect(goog.mergedWith).toEqual([]);
    expect(googl.mergedWith).toEqual([]);
    expect(goog.totalPct).not.toBe(googl.totalPct);
  });
});

describe('consistency with /api/analysis', () => {
  it.each([true, false])('every Top 50 row matches at mergeShareClasses=%s', async (merge) => {
    const analysis = await loadAnalysis(merge);
    const rows = analysis.intersection.rows;
    expect(rows).toHaveLength(50);
    const out = await body(await get(`?ticker=${rows.map((r) => r.ticker).join(',')}&mergeShareClasses=${merge ? 1 : 0}`));
    rows.forEach((row, i) => {
      const r = out.results[i];
      const direct = row.children.filter((c) => c.sourceName === 'Direct Holding');
      const viaFunds = row.children.filter((c) => c.sourceName !== 'Direct Holding').map((c) => ({ fund: c.sourceTicker, pct: c.portfolioPct }));
      expect(r.totalPct).toBe(row.portfolioPct);
      expect(r.rank).toBe(i + 1);
      expect(r.inTop50).toBe(true);
      expect(r.viaFunds).toEqual(viaFunds);
      expect(r.directPct).toBe(direct.reduce((s, c) => s.plus(c.portfolioPct), new Decimal(0)).toFixed(4));
    });
    expect(out.priceTime).toBe(analysis.summary.asOf);
    expect(out.coveragePct).toBe(analysis.intersection.coverage.equityLookThroughPct);
  });
});

describe('input validation', () => {
  it.each(['', '?ticker=', '?ticker=,', '?ticker=AA%20PL', '?ticker=TOOLONGTICKER1', '?ticker=BRK/B', '?ticker=A$', '?ticker=AAPL&mergeShareClasses=2'])(
    'rejects %j with 400',
    async (query) => {
      const res = await get(query);
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ error: expect.any(String) });
    },
  );

  it('accepts 100 distinct tickers, de-duplicated, and rejects 101', async () => {
    const list = Array.from({ length: 101 }, (_, i) => `T${i}`);
    expect((await get(`?ticker=${list.slice(0, 100).join(',')},T0`)).status).toBe(200);
    expect((await get(`?ticker=${list.join(',')}`)).status).toBe(400);
  });

  it('exports only GET, so Next answers every other method with 405', () => {
    expect(Object.keys(route).filter((k) => /^(POST|PUT|PATCH|DELETE)$/.test(k))).toEqual([]);
  });

  it('refuses a non-loopback host before touching the database', async () => {
    const res = await get('?ticker=AAPL', { host: 'evil.example' });
    expect(res.status).toBe(403);
    expect(prisma.portfolioHolding.findMany).not.toHaveBeenCalled();
  });
});

describe('no data', () => {
  it('answers 503 no_data without holdings, and coveragePct is null with no stocks', async () => {
    setHoldings([]);
    const res = await get('?ticker=AAPL');
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: 'no_data' });
    setHoldings([{ ticker: 'CASH', inputMode: 'DOLLARS', shares: null, dollarAmount: '1000' }]);
    const cash = (await get('?ticker=AAPL')) as Response;
    expect(cash.status).toBe(200);
    expect((await body(cash)).coveragePct).toBeNull();
  });
});

describe('read-only over cached data', () => {
  it('fetches nothing and writes nothing in mock mode', async () => {
    await get('?ticker=AAPL,GOOG,ZZZZ');
    expectNothingFetchedOrWritten();
  });

  it('fetches nothing and writes nothing in live mode, treating missing cache like analysis', async () => {
    vi.stubEnv('MARKET_DATA_MODE', 'live');
    const cachedQuote = { currency: 'USD', quoteType: 'ETF', asOf: '2026-12-04T21:00:00.000Z', source: 'yahoo', stale: false };
    reads.cache = [{ ticker: 'XFND', dataType: 'QUOTE', payloadJson: { ...cachedQuote, price: '10', name: 'Example Fund' }, fetchedAt: new Date() }];
    setHoldings([
      { ticker: 'AAPL', inputMode: 'SHARES', shares: '10', dollarAmount: null },
      { ticker: 'XFND', inputMode: 'DOLLARS', shares: null, dollarAmount: '1000' },
      { ticker: 'NEWCO', inputMode: 'SHARES', shares: '5', dollarAmount: null },
    ]);
    const out = await body(await get('?ticker=AAPL,NEWCO,XFND'));
    const [aapl, newco] = out.results;
    expect(aapl.held).toBe(true);
    expect(newco).toMatchObject({ held: false, totalPct: '0.0000' });
    const analysisCoverage = (await loadAnalysisReadOnly()).intersection.coverage.equityLookThroughPct;
    expect(out.coveragePct).toBe(analysisCoverage);
    expect(new Decimal(out.coveragePct!).lt(100)).toBe(true);
    expectNothingFetchedOrWritten();
  });

  it('rebuilds when holdings change', async () => {
    const before = (await body(await get('?ticker=MSFT'))).results[0].totalPct;
    expect((await body(await get('?ticker=MSFT')))).toMatchObject({ results: [{ totalPct: before }] });
    setHoldings(SAMPLE_HOLDINGS.filter((h) => h.ticker !== 'MSFT'));
    const after = (await body(await get('?ticker=MSFT'))).results[0];
    expect(after.directPct).toBe('0.0000');
    expect(after.totalPct).not.toBe(before);
  });
});

/** Analysis of the same inputs with live fetchers stubbed to find nothing, so only the cache is in play. */
async function loadAnalysisReadOnly() {
  vi.mocked(fetchYahooQuotes).mockResolvedValue(null);
  vi.mocked(fetchYahooHoldings).mockResolvedValue(null);
  vi.mocked(fetchYahooMetadata).mockResolvedValue(null);
  vi.mocked(fetchGoogleQuote).mockResolvedValue('unreachable');
  const analysis = await loadAnalysis(true);
  vi.clearAllMocks();
  return analysis;
}
