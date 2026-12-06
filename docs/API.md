# API endpoints

[← Back to README](../README.md)

Every page and API route rejects requests whose `Host` or `Origin` is not local (DNS-rebinding protection) with a 403. Local means localhost, 127.0.0.1, [::1], `host.docker.internal`, this app's own Docker names (`folioprism-app`, `folioprism-personal-app`, `app`) and anything in `FOLIOPRISM_ALLOWED_HOSTS`. A request with no `Origin` is fine. Routes marked "local only" also check this themselves. Routes that read a body also require `Content-Type: application/json`, or `text/csv` for the CSV routes.

| Route | Methods | Notes |
|---|---|---|
| `/api/health` | GET | Health check used by Docker. |
| `/api/analysis` | GET | Priced holdings, portfolio summary, Top 50 intersection and Prism View. Optional `?mergeShareClasses=1`. |
| `/api/exposure` | GET | `?ticker=A,B,C` (up to 100): each ticker's look-through % of the portfolio, direct and via each fund, with its rank in the full list, beyond the Top 50. Percentages only; reads cached data, never fetches or writes. Optional `?mergeShareClasses=0`. |
| `/api/drift` | GET | `{ asOf, priceTime, coveragePct, bandMode, rules }`. Percentages only, local only. Updates stored drift status (derived state only; no user data changes). |
| `/api/drift/rules`, `/api/drift/rules/[id]` | GET, POST; PATCH, DELETE | Drift rules; POST, PATCH and DELETE are local only. |
| `/api/drift/settings` | GET, PATCH | Band mode, recovery margin and coverage threshold; PATCH is local only. |
| `/api/portfolio` | GET, PATCH | Portfolio name and benchmark; PATCH is local only. |
| `/api/holdings`, `/api/holdings/[id]` | GET, POST; PATCH, DELETE | Holdings; writes are local only. |
| `/api/holdings/import` | POST | CSV import (`ticker,amount` or `ticker,shares`), local only. |
| `/api/funds/[ticker]/holdings` | POST, DELETE | Import or remove a fund's holdings CSV, local only. |
| `/api/chat` | POST | AI chat; 404 when no key is configured, local only. |

[prism-mcp](https://github.com/SM4527/prism-mcp) reads these endpoints, and [PrismBrief](https://github.com/SM4527/prismbrief) reads them through prism-mcp.
