/** A small analysis for plumbing tests: one stock at 12% against a 10% cap, fresh prices at MINI_NOW. */
export const miniAnalysis = {
  summary: { asOf: '2026-11-18T21:00:00.000Z' },
  intersection: {
    rows: [
      { ticker: 'ACME', portfolioPct: '12.0000' },
      { ticker: 'BOLT', portfolioPct: '3.0000' },
    ],
    coverage: { equityLookThroughPct: '95.0000' },
  },
  prismView: {
    allocation: { portfolio: { cash: '0', usStock: '80', nonUsStock: '10', bond: '10', other: '0' } },
    sectors: { portfolio: null },
  },
};

export const MINI_NOW = new Date('2026-11-19T15:00:00Z');
