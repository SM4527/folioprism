/** Share classes merged under one ticker when mergeShareClasses is on (D-15). */
export const SHARE_CLASS_MAP: Record<string, string> = { GOOG: 'GOOGL', 'BRK.A': 'BRK.B' };

/** The other tickers that share one issuer with this one, sorted; empty when none. */
export function shareClassSiblings(ticker: string): string[] {
  const group = groupTicker(ticker, true);
  const members = [group, ...Object.keys(SHARE_CLASS_MAP).filter((k) => SHARE_CLASS_MAP[k] === group)];
  return members.filter((t) => t !== ticker).sort();
}

/** Trim, uppercase and map `-` and `/` to `.` (D-14). */
export function canonicalTicker(raw: string): string {
  return raw.trim().toUpperCase().replace(/[-/]/g, '.');
}

/** The ticker a stock is grouped under in the intersection. */
export function groupTicker(ticker: string, merge: boolean): string {
  return merge ? (SHARE_CLASS_MAP[ticker] ?? ticker) : ticker;
}

/** Extra money markets from the local cash.json, inlined at build by next.config.ts (env in tests). */
const LOCAL_CASH = (process.env.LOCAL_CASH_TICKERS ?? '').split(',').filter(Boolean);

/** Money-market funds counted as cash and priced at a fixed $1.00 NAV (D-09). */
export const MONEY_MARKET = new Set(['SPAXX', 'FDRXX', 'VMFXX', 'SWVXX', 'SPRXX', ...LOCAL_CASH]);

/** A canonical ticker: 1-12 letters, digits or dots (D-08). */
export const TICKER_RE = /^[A-Z0-9.]{1,12}$/;

/** True for CASH and money-market tickers. */
export function isCashLike(ticker: string): boolean {
  return ticker === 'CASH' || MONEY_MARKET.has(ticker);
}
