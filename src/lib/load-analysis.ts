import { buildAnalysis, type Analysis } from '@/lib/analysis';
import { prisma } from '@/lib/db';
import { isCashLike } from '@/lib/engine/ticker';
import { readImports, withImport } from '@/lib/fund-imports';
import { PORTFOLIO_ID, toHoldingRow } from '@/lib/holdings';
import { getCachedHoldings, getCachedQuotes, getHoldings, getMetadata, getQuotes, type FundHoldings, type QuoteResult, type StockMetadata } from '@/lib/market';
import { curatedFund, curatedStock, isCurated } from '@/lib/market/mock';
import { sizeThresholds } from '@/lib/market/size-breakpoints';
import { calculatedStyleBox, curatedWithStyle, stockCells } from '@/lib/market/stock-facts';

/** Where market data comes from: live (fetching, writing the cache) or the cache only. */
export interface MarketSource {
  quotes: (tickers: string[]) => Promise<Map<string, QuoteResult>>;
  holdings: (ticker: string, name: string) => Promise<FundHoldings>;
  metadata: (ticker: string) => Promise<StockMetadata | null>;
}

const liveSource: MarketSource = { quotes: getQuotes, holdings: getHoldings, metadata: getMetadata };

/** Cache reads only: never fetches, never writes. Stock metadata is not needed for exposure. */
export const cachedSource: MarketSource = { quotes: getCachedQuotes, holdings: getCachedHoldings, metadata: async () => null };

/** FUND if curated or quoted as ETF / MUTUALFUND, else STOCK (D-11). */
function isFund(ticker: string, result: QuoteResult | undefined): boolean {
  const type = result?.status === 'ok' ? result.quote.quoteType : undefined;
  return isCurated(ticker) || type === 'ETF' || type === 'MUTUALFUND';
}

/** Fund holdings for every fund; an imported file replaces its constituents (D-11, DEC-06). */
async function resolveFunds(source: MarketSource, tickers: string[], quotes: Map<string, QuoteResult>): Promise<Record<string, FundHoldings>> {
  const funds = tickers.filter((t) => isFund(t, quotes.get(t)));
  const nameOf = (t: string) => {
    const r = quotes.get(t);
    return r?.status === 'ok' ? r.quote.name : t;
  };
  const [holdings, imports] = await Promise.all([Promise.all(funds.map((t) => source.holdings(t, nameOf(t)))), readImports(funds)]);
  const resolve = (t: string, h: FundHoldings) => withStyleBox(imports.has(t) ? withImport(h, imports.get(t)!) : h);
  return Object.fromEntries(funds.map((t, i) => [t, resolve(t, holdings[i])]));
}

/** The fund with its style box calculated from the constituents it is analysed with, uploads included. */
function withStyleBox(h: FundHoldings): FundHoldings {
  return h.aggregates ? { ...h, aggregates: { ...h.aggregates, styleBox: calculatedStyleBox(h.constituents, h.aggregates.equityPct) } } : h;
}

/** A direct stock's facts-based style, unless a curated style already sets it; size stays from its market cap. */
function withFactsStyle(ticker: string, m: StockMetadata | null): StockMetadata | null {
  const cell = stockCells().get(ticker);
  return m && cell && !m.style ? { ...m, style: cell.style } : m;
}

/** Metadata for priced or curated direct stocks, read in the request so the Prism View can use it (D-05, pitfall 4). */
async function resolveMetadata(source: MarketSource, tickers: string[], quotes: Map<string, QuoteResult>): Promise<Record<string, StockMetadata | null>> {
  const known = (t: string) => quotes.get(t)?.status === 'ok' || curatedStock(t) !== undefined;
  const stocks = tickers.filter((t) => known(t) && !isFund(t, quotes.get(t)));
  const metadata = await Promise.all(stocks.map(source.metadata));
  return Object.fromEntries(stocks.map((t, i) => [t, withFactsStyle(t, metadata[i])]));
}

/** The portfolio, its priced holdings and the market data the analysis needs. */
export async function loadInputs(source: MarketSource = liveSource) {
  const [portfolio, stored] = await Promise.all([
    prisma.portfolio.findUniqueOrThrow({ where: { id: PORTFOLIO_ID } }),
    prisma.portfolioHolding.findMany({ where: { portfolioId: PORTFOLIO_ID }, orderBy: { id: 'asc' } }),
  ]);
  const holdings = stored.map(toHoldingRow);
  const tickers = holdings.map((h) => h.ticker).filter((t) => !isCashLike(t));
  const quotes = await source.quotes(tickers);
  const [funds, metadata] = await Promise.all([resolveFunds(source, tickers, quotes), resolveMetadata(source, tickers, quotes)]);
  const market = {
    funds,
    metadata,
    benchmark: curatedWithStyle(portfolio.benchmarkTicker),
    benchmarkHoldingsAsOf: curatedFund(portfolio.benchmarkTicker)?.provenance.asOf ?? null,
    sizeThresholds: sizeThresholds(),
  };
  return { portfolio, holdings, quotes, market };
}

/** The full analysis of the default portfolio, shared by /api/analysis and /api/chat (D-14, D-16). */
export async function loadAnalysis(mergeShareClasses: boolean): Promise<Analysis> {
  const { portfolio, holdings, quotes, market } = await loadInputs();
  return buildAnalysis(portfolio, holdings, quotes, market, mergeShareClasses);
}
