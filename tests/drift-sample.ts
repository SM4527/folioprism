import { buildAnalysis } from '../src/lib/analysis';
import { SAMPLE_HOLDINGS } from '../prisma/sample-data';
import { curatedAggregates, curatedFund, curatedStock, mockQuote } from '../src/lib/market/mock';

/** The seeded sample portfolio analysed offline from the curated data, share classes merged. */
export function sampleAnalysis() {
  const holdings = SAMPLE_HOLDINGS.map((h, i) => ({
    id: i + 1,
    ticker: h.ticker,
    inputMode: h.inputMode,
    ...(h.shares ? { shares: h.shares } : { dollarAmount: `${h.dollarAmount}.00` }),
  }));
  const quotes = new Map(holdings.map((h) => [h.ticker, { status: 'ok' as const, quote: mockQuote(h.ticker)! }]));
  const funds: Parameters<typeof buildAnalysis>[3]['funds'] = {};
  const metadata: Parameters<typeof buildAnalysis>[3]['metadata'] = {};
  for (const { ticker } of holdings) {
    const fund = curatedFund(ticker);
    if (fund) funds[ticker] = { ...fund, aggregates: curatedAggregates(ticker) ?? null };
    else metadata[ticker] = curatedStock(ticker) ?? null;
  }
  return buildAnalysis({ name: 'My Portfolio', benchmarkTicker: 'SPY' }, holdings, quotes, { funds, metadata, benchmark: null }, true);
}

/** Within two business days of the sample's mock quote time (2026-11-18 21:00Z). */
export const SAMPLE_NOW = new Date('2026-11-19T15:00:00Z');
