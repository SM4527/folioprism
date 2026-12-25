# Changelog

## Unreleased

- Follow-up: test that uploaded holdings change the style box (needs DB-backed test).
- Read issuer .xlsx holdings files so SPY can use its daily full list (replaces --allow-older for SPY).

## 1.6.1

- Ready-made Docker images for Intel/AMD and ARM at `ghcr.io/sm4527/folioprism`, and `docker/compose.quickstart.yml` to try the sample portfolio without cloning or building. No change to the app itself.
- Text files now check out with LF line endings on every system, so a Windows clone passes every test.

## 1.6.0

- Dark mode: a button in the top bar switches between Light, Dark and System. Light stays the default and looks the same as before. The choice is saved in the browser, so there is no setting, database or API change.
- Fixed: `./scripts/personal-start.sh` failed on a fresh clone with `failed to get build context local`, because the gitignored `data/local/` folder did not exist. The script now creates it, empty.

## 1.5.0

- New `GET /api/exposure?ticker=A,B,C`: for up to 100 tickers, the total look-through percent of the portfolio, the direct percent, the percent via each fund, `inTop50`, the rank in the full look-through list and the share-class tickers merged into it, plus `asOf`, `priceTime` and `coveragePct`. It reaches stocks held through funds that fall outside the Top 50. Percentages only (4 decimals), no dollar amounts.
- It is read-only: it uses stored holdings and cached prices and fund holdings only, never fetches, never writes. No existing response changes; clients detect the endpoint by its 404 on older versions.

## 1.4.1

- Security: every page and API route now rejects requests whose `Host` or `Origin` is not local, with a 403 and no echo of the rejected value. This closes DNS rebinding, where a malicious site points its own domain at 127.0.0.1 and reads the portfolio through your browser; before, only `GET /api/drift` and the write routes checked. A new `src/proxy.ts` applies one shared allowlist (`src/lib/guard.ts`), and the per-route checks use the same function. Static assets are not covered.
- Allowed by default: localhost, 127.0.0.1, [::1], `host.docker.internal`, and the app's own Docker names (`folioprism-app`, `folioprism-personal-app`, `app`). Callers that use any other name, for example another alias on the shared `prism` network, must be listed in the new `FOLIOPRISM_ALLOWED_HOSTS` (comma-separated, in the root `.env`).

## 1.4.0

- Drift alerts: set targets and limits (asset class targets with bands; single-stock, sector and top-10 caps) and see them in the new Drift panel above the tabs and the Targets tab. Single-stock and top-10 rules use look-through weights with share classes merged; sector caps are % of stocks. A cap's band is added on top of the cap (band 0 for a hard cap).
- `GET /api/drift` returns each rule's target, actual, band and status, percentages only and loopback only. It updates stored drift status (derived state only; no user data changes).
- Rules report `unknown` on prices more than 2 business days old, on low equity look-through coverage (default threshold 80%), or when there is no data. The analysis has a new `equityLookThroughPct` (covered stock exposure over stock exposure), so cash and bonds do not count against coverage.
- The sample stack seeds a rule set with one deliberately breached rule; `npm run shots` also captures the Drift panel.
- Two new migrations (`drift_rules` and `drift_settings`, then the coverage default). Back up the personal database before upgrading it: `./scripts/personal-backup.sh`.
- Also since 1.3.0: CI workflow, shared prism network and restart policy in the compose files, SECURITY.md, and code-scanning fixes.

## 1.3.0

- Style boxes are calculated from each fund's holdings (market cap, P/E, P/B and dividend yield), not stored; funds with under 60% of holdings classified show a labeled one-cell estimate.
- Size is relative to the US market (largest 70% of value Large, next 20% Mid, rest Small), with cut-offs from VTI's public holdings and a hand-entered market total in `data/size-breakpoints.json`.
- Removed stored style boxes and their third-party source notes from `data/mock-funds.json`; `styleBox` is optional in `data/local/funds.json`.
- New `scripts/refresh-stock-facts.ts` writes Yahoo stock facts to the gitignored `data/local/stock-facts.json`; the default stack uses synthetic sample facts.
- Weight missing from a truncated holdings list counts as Not classified (and against the 60% rule) instead of being spread over the listed stocks.
- SPY uses its full N-PORT holdings (501, as of 2026-06-30) via the new explicit `refresh-funds --allow-older` flag; the banner shows the benchmark's holdings date.
- Pre-push hook now reports git and scan errors correctly.

## 1.2.0

- Renamed X-Ray to Prism View; removed third-party product references from code and docs.

## Earlier releases

v1.0 and v1.1 were earlier releases from before this changelog; only v1.1 is tagged in git.
