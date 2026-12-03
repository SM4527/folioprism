import { describe, it, expect } from 'vitest';
import { DriftRule, DriftSettings, evaluateDrift } from '../../src/lib/engine/drift';
import type { DriftInput, PreviousStatus } from '../../src/lib/engine/drift';
import { SECTORS } from '../../src/lib/engine/taxonomy';
import type { SectorKey } from '../../src/lib/engine/taxonomy';

const NOW = new Date('2026-12-02T15:00:00Z'); // Wed 10:00 New York
const FRESH = '2026-12-02T14:30:00Z';

const allocation = { cash: '2.0000', usStock: '60.0000', nonUsStock: '20.0000', bond: '18.0000', other: '0.0000' };
const leaves = Object.fromEntries(SECTORS.map((k) => [k, '0.0000'])) as Record<SectorKey, string>;
leaves.technology = '25.0000';
leaves.healthcare = '10.0000';

function input(over: Partial<{ asOf: string | null; coverage: string | null; rows: [string, string][]; usStock: string; sectors: boolean }> = {}): DriftInput {
  const rows = over.rows ?? [['ACME', '4.0000'], ['BOLT', '3.0000']];
  return {
    summary: { asOf: over.asOf === undefined ? FRESH : over.asOf },
    intersection: {
      rows: rows.map(([ticker, portfolioPct]) => ({ ticker, portfolioPct })),
      coverage: { equityLookThroughPct: over.coverage === undefined ? '97.0000' : over.coverage },
    },
    prismView: {
      allocation: { portfolio: { ...allocation, usStock: over.usStock ?? allocation.usStock } },
      sectors: { portfolio: over.sectors === false ? null : { leaves } },
    },
  };
}

const settings = (s: Partial<DriftSettings> = {}) => DriftSettings.parse(s);
const asset = (width: number, target = 60) =>
  DriftRule.parse({ id: 1, type: 'asset_class', label: 'US stock', assetClass: 'usStock', target, width });
const stock = (cap: number, width = 0) => DriftRule.parse({ id: 2, type: 'single_stock', label: 'Stock cap', cap, width });
const sector = (cap: number) => DriftRule.parse({ id: 3, type: 'sector', label: 'Tech cap', sector: 'technology', cap });
const top10 = (cap: number) => DriftRule.parse({ id: 4, type: 'top10', label: 'Top 10', cap });

const run = (i: DriftInput, rules: DriftRule[], s = settings(), prev: PreviousStatus = {}, now = NOW) =>
  evaluateDrift(i, rules, s, prev, now);
const one = (...args: Parameters<typeof run>) => run(...args)[0];

describe('band modes', () => {
  it('absolute: width is percentage points', () => {
    const r = one(input(), [asset(5)]);
    expect([r.lower, r.upper, r.status]).toEqual(['55.0000', '65.0000', 'ok']);
  });

  it('relative: width is a percent of the target', () => {
    const r = one(input(), [asset(10)], settings({ bandMode: 'relative' }));
    expect([r.lower, r.upper]).toEqual(['54.0000', '66.0000']);
  });

  it('relative band of a small target is narrow', () => {
    const r = one(input(), [asset(10, 2)], settings({ bandMode: 'relative' }));
    expect([r.lower, r.upper]).toEqual(['1.8000', '2.2000']);
  });

  it('a cap has no lower edge and a cap in relative mode scales with the cap', () => {
    const r = one(input(), [stock(5, 20)], settings({ bandMode: 'relative' }));
    expect([r.lower, r.upper, r.target]).toEqual([null, '6.0000', '5.0000']);
  });
});

describe('edge of band', () => {
  it.each([
    ['65.0000', 'ok'],
    ['65.0001', 'breached'],
    ['55.0000', 'ok'],
    ['54.9999', 'breached'],
  ])('usStock %s is %s', (usStock, status) => {
    expect(one(input({ usStock }), [asset(5)]).status).toBe(status);
  });

  it('a cap equal to the value is ok, above it is breached', () => {
    expect(one(input({ rows: [['ACME', '5.0000']] }), [stock(5)]).status).toBe('ok');
    expect(one(input({ rows: [['ACME', '5.0001']] }), [stock(5)]).status).toBe('breached');
  });
});

describe('recovery margin', () => {
  const step = (usStock: string, prev: PreviousStatus) => one(input({ usStock }), [asset(5)], settings(), prev).status;

  it('stays breached inside the margin and recovers beyond it', () => {
    const breached = { 1: 'breached' } as const;
    expect(step('64.6000', breached)).toBe('breached');
    expect(step('64.5000', breached)).toBe('ok');
    expect(step('55.4000', breached)).toBe('breached');
    expect(step('55.5000', breached)).toBe('ok');
  });

  it('does not flap around the edge', () => {
    let prev: PreviousStatus = {};
    const seen: string[] = [];
    for (const v of ['64.9000', '65.1000', '64.9000', '64.7000', '64.4000', '64.9000']) {
      const status = step(v, prev);
      seen.push(status);
      prev = { 1: status };
    }
    expect(seen).toEqual(['ok', 'breached', 'breached', 'breached', 'ok', 'ok']);
  });

  it('applies to caps', () => {
    const rows = (p: string): [string, string][] => [['ACME', p]];
    const s = (p: string) => one(input({ rows: rows(p) }), [stock(5)], settings(), { 2: 'breached' }).status;
    expect(s('4.6000')).toBe('breached');
    expect(s('4.5000')).toBe('ok');
  });

  it('clamps to half the band for two-sided rules and flags it', () => {
    const r = one(input(), [asset(0.3)]);
    expect([r.recoveryMargin, r.marginClamped]).toEqual(['0.3000', true]);
    const normal = one(input(), [asset(5)]);
    expect([normal.recoveryMargin, normal.marginClamped]).toEqual(['0.5000', false]);
    expect(one(input(), [stock(5)]).marginClamped).toBe(false);
  });

  it('only a previous breached matters; previous unknown is treated as ok', () => {
    expect(step('64.9000', { 1: 'unknown' })).toBe('ok');
  });
});

describe('single-stock rule', () => {
  it('lists every ticker over the cap, largest first', () => {
    const rows: [string, string][] = [['BOLT', '5.5000'], ['ACME', '7.2000'], ['CORE', '4.0000'], ['DUNE', '6.0000']];
    const r = one(input({ rows }), [stock(5)]);
    expect(r.status).toBe('breached');
    expect(r.actual).toBe('7.2000');
    expect(r.subjects).toEqual([
      { ticker: 'ACME', pct: '7.2000', overCap: true },
      { ticker: 'DUNE', pct: '6.0000', overCap: true },
      { ticker: 'BOLT', pct: '5.5000', overCap: true },
    ]);
    expect(r.recovering).toBe(false);
  });

  it('while recovering, subjects are the tickers above the recovery line', () => {
    const rows: [string, string][] = [['ACME', '4.8000'], ['BOLT', '4.0000']];
    const r = one(input({ rows }), [stock(5)], settings(), { 2: 'breached' });
    expect([r.status, r.recovering]).toEqual(['breached', true]);
    expect(r.subjects).toEqual([{ ticker: 'ACME', pct: '4.8000', overCap: false }]);
  });

  it('marks margin-zone tickers apart from those over the cap', () => {
    const rows: [string, string][] = [['ACME', '5.2000'], ['BOLT', '4.8000'], ['CORE', '4.0000']];
    const r = one(input({ rows }), [stock(5)], settings(), { 2: 'breached' });
    expect(r.subjects).toEqual([
      { ticker: 'ACME', pct: '5.2000', overCap: true },
      { ticker: 'BOLT', pct: '4.8000', overCap: false },
    ]);
  });

  it('a stock over the cap is not recovering; ok has no subjects', () => {
    const over = one(input({ rows: [['ACME', '5.2000']] }), [stock(5)]);
    expect([over.status, over.recovering]).toEqual(['breached', false]);
    const ok = one(input({ rows: [['ACME', '4.8000']] }), [stock(5)]);
    expect([ok.status, ok.recovering, ok.subjects]).toEqual(['ok', false, []]);
  });

  it('recovery is checked against the largest stock', () => {
    const rows: [string, string][] = [['ACME', '4.7000'], ['BOLT', '4.0000']];
    expect(one(input({ rows }), [stock(5)], settings(), { 2: 'breached' }).status).toBe('breached');
  });

  it('two share classes each under the cap breach once merged', () => {
    const split: [string, string][] = [['ACME.A', '3.0000'], ['ACME.B', '3.0000']];
    const merged: [string, string][] = [['ACME', '6.0000']];
    expect(one(input({ rows: split }), [stock(5)]).status).toBe('ok');
    expect(one(input({ rows: merged }), [stock(5)]).status).toBe('breached');
  });
});

describe('top-10 rule', () => {
  it('sums the ten largest even when rows arrive unsorted', () => {
    const pcts = [1, 9, 2, 8, 3, 7, 4, 6, 5, 10, 0.5, 0.4];
    const rows = pcts.map((p, i): [string, string] => [`S${i}`, p.toFixed(4)]);
    const r = one(input({ rows }), [top10(54)]);
    expect(r.actual).toBe('55.0000');
    expect(r.status).toBe('breached');
    expect(one(input({ rows }), [top10(55)]).status).toBe('ok');
  });
});

describe('sector rule', () => {
  it('reads the share of equity and says so', () => {
    const r = one(input(), [sector(20)]);
    expect([r.actual, r.base, r.status]).toEqual(['25.0000', 'equity', 'breached']);
    expect(one(input(), [asset(5)]).base).toBe('portfolio');
  });
});

describe('unknown', () => {
  it('stale prices make every rule unknown', () => {
    const stale = input({ asOf: '2026-11-27T21:00:00Z' }); // Fri close, Wed is 3 business days on
    const results = run(stale, [asset(5), stock(5), sector(20), top10(50)]);
    expect(results.map((r) => [r.status, r.reason, r.actual])).toEqual(Array(4).fill(['unknown', 'stale_prices', null]));
  });

  it('missing price time is stale', () => {
    expect(one(input({ asOf: null }), [asset(5)]).reason).toBe('stale_prices');
  });

  it.each([
    ['Fri close seen on Mon (1 day)', '2026-11-27T21:00:00Z', '2026-11-30T15:00:00Z', 'ok'],
    ['Tue close seen on Thu (2 days)', '2026-12-01T21:00:00Z', '2026-12-03T15:00:00Z', 'ok'],
    ['Tue close seen on Fri (3 days)', '2026-12-01T21:00:00Z', '2026-12-04T15:00:00Z', 'unknown'],
    ['Fri close seen on Wed (3 days)', '2026-11-27T21:00:00Z', '2026-12-02T15:00:00Z', 'unknown'],
  ])('%s', (_name, asOf, now, status) => {
    expect(one(input({ asOf }), [asset(5)], settings(), {}, new Date(now)).status).toBe(status);
  });

  it('counts days in New York time, not UTC', () => {
    // Tue 10:00 NY to Thu 22:00 NY; already Friday in UTC (3 days there, 2 in New York).
    const r = one(input({ asOf: '2026-12-01T15:00:00Z' }), [asset(5)], settings(), {}, new Date('2026-12-04T03:00:00Z'));
    expect(r.status).toBe('ok');
  });

  it('low coverage hits single-stock and sector rules only', () => {
    const low = input({ coverage: '79.9999' });
    const results = run(low, [asset(5), stock(5), sector(20), top10(50)]);
    expect(results.map((r) => [r.status, r.reason])).toEqual([
      ['ok', null],
      ['unknown', 'low_coverage'],
      ['unknown', 'low_coverage'],
      ['ok', null],
    ]);
  });

  it('without stock exposure, single-stock and sector rules are no_data, not low_coverage', () => {
    const results = run(input({ coverage: null }), [asset(5), stock(5), sector(20), top10(50)]);
    expect(results.map((r) => [r.status, r.reason])).toEqual([
      ['ok', null],
      ['unknown', 'no_data'],
      ['unknown', 'no_data'],
      ['ok', null],
    ]);
  });

  it('defaults the coverage threshold to 80%', () => {
    expect(settings().coverageThreshold).toBe(80);
    expect(one(input({ coverage: '85.0000' }), [stock(5)]).status).toBe('ok');
    expect(one(input({ coverage: '79.0000' }), [stock(5)]).reason).toBe('low_coverage');
  });

  it('coverage at the threshold is trusted', () => {
    expect(one(input({ coverage: '80.0000' }), [stock(5)]).status).toBe('ok');
  });

  it('stale prices win over low coverage', () => {
    expect(one(input({ asOf: null, coverage: '10.0000' }), [stock(5)]).reason).toBe('stale_prices');
  });

  it('no data: no equity sectors, or no stock rows', () => {
    expect(one(input({ sectors: false }), [sector(20)]).reason).toBe('no_data');
    expect(one(input({ rows: [] }), [stock(5)]).reason).toBe('no_data');
    expect(one(input({ rows: [] }), [top10(50)]).reason).toBe('no_data');
  });
});
