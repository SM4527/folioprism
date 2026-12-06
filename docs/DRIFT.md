# Drift alerts

[← Back to README](../README.md)

Set your own targets and limits in the **Targets** tab, and the **Drift** panel above the tabs shows each rule's target, actual, band and status. It collapses to one line when every rule is in range and opens when any rule is breached, recovering or unknown.

Rules live in FolioPrism's own database (the `drift_rules` table), so they survive restarts and are separate per stack. Everything is in percentages; no dollar amounts are stored or returned.

| Rule | Measured on |
|---|---|
| Asset class target with a band | Prism View asset allocation, % of the portfolio |
| Single-stock cap | Look-through weight of the largest stock, share classes merged (GOOGL and GOOG count once) |
| Top-10 cap | Combined look-through weight of the ten largest stocks, share classes merged |
| Sector cap | Prism View sectors, as % of stocks (not of the whole portfolio) |

- **Bands:** the band is added on top of a cap. A 5% cap with a band of 5 alerts at 10%; use band 0 for a hard cap. By default the band is in percentage points; a setting switches all rules to a percent of the target. A breached rule counts as recovered only once it is back inside by the recovery margin (default 0.5 points), so a value on the edge does not flip back and forth.
- **When the numbers are not trusted**, a rule reports `unknown` with the reason instead of a status:
  - `stale_prices`: prices are more than 2 business days old (all rules).
  - `low_coverage`: equity look-through coverage is below the threshold (default 80%; sector and single-stock rules). It is covered stock exposure over stock exposure, so cash and bonds do not lower it.
  - `no_data`: the analysis has nothing for the rule, such as sector rules with no stocks held.
- A single-stock cap sees only the top 50 look-through rows, which is where anything near a cap sits.
- The sample stack seeds a rule set with one deliberately breached rule. Your personal stack starts with none.
- **Pushes:** `GET /api/drift` is loopback-only and updates the stored, derived drift status (no user data changes). FolioPrism never sends pushes itself. [prism-mcp](https://github.com/SM4527/prism-mcp) exposes drift as the `folioprism_drift` tool, and [PrismBrief](https://github.com/SM4527/prismbrief)'s watchdog sends a Pushover alert through prism-mcp when rules are breached and when they are back in range (needs FolioPrism 1.4.0+ and prism-mcp 0.4.0+).

![Drift panel with one breached rule, sample portfolio](screenshots/drift-panel.png)
