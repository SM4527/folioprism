/** The sample portfolio and drift rules seeded into the default stack. Made-up targets, sample tickers only. */
export const SAMPLE_HOLDINGS = [
  { ticker: "VTI", inputMode: "DOLLARS", shares: null, dollarAmount: "40000" },
  { ticker: "FXAIX", inputMode: "DOLLARS", shares: null, dollarAmount: "30000" },
  { ticker: "QQQ", inputMode: "SHARES", shares: "50", dollarAmount: null },
  { ticker: "SCHD", inputMode: "DOLLARS", shares: null, dollarAmount: "10000" },
  { ticker: "BND", inputMode: "DOLLARS", shares: null, dollarAmount: "15000" },
  { ticker: "AAPL", inputMode: "SHARES", shares: "25", dollarAmount: null },
  { ticker: "MSFT", inputMode: "SHARES", shares: "15", dollarAmount: null },
] as const;

/**
 * Sample drift rules (percent). Exactly one is breached: the single-stock cap sits about 1.2 pp
 * below the top look-through stock, close enough to read as real and far enough not to flip with price moves.
 */
export const SAMPLE_DRIFT_RULES = [
  { type: "asset_class", label: "US stocks", assetClass: "usStock", sector: null, value: "75", width: "5" },
  { type: "asset_class", label: "Bonds", assetClass: "bond", sector: null, value: "10", width: "3" },
  { type: "sector", label: "Technology", assetClass: null, sector: "technology", value: "40", width: "0" },
  { type: "sector", label: "Healthcare", assetClass: null, sector: "healthcare", value: "15", width: "0" },
  { type: "top10", label: "Top 10 stocks", assetClass: null, sector: null, value: "45", width: "0" },
  { type: "single_stock", label: "Single-stock cap", assetClass: null, sector: null, value: "10", width: "0" },
] as const;

/** Look-through coverage of the sample is about 89%, so its threshold sits below the 90% default. */
export const SAMPLE_COVERAGE_THRESHOLD = "80";
