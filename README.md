# FolioPrism

[![ci](https://img.shields.io/github/actions/workflow/status/SM4527/folioprism/ci.yml?branch=main&label=ci&logo=github)](https://github.com/SM4527/folioprism/actions/workflows/ci.yml)
[![License](https://img.shields.io/github/license/SM4527/folioprism?color=yellow)](LICENSE)
[![release](https://img.shields.io/github/v/release/SM4527/folioprism?color=orange)](https://github.com/SM4527/folioprism/releases)

A self-hosted portfolio web app. Enter your stocks, ETFs and mutual funds; FolioPrism unpacks each fund into its underlying stocks, aggregates the overlap, and shows how much of your portfolio sits in each stock and which funds it comes from. Single user, single portfolio, no account. Data stays on your machine.

- **Prism View:** asset allocation, sectors, regions, style box, valuation and bonds, all vs a benchmark.
- **Stock Intersection:** the Top 50 underlying stocks, each expandable into the funds it comes from, with child rows that always sum exactly to the parent.
- **Drift alerts:** your own targets and limits, checked against the look-through numbers.
- **Optional AI chat and API:** ask questions about the current analysis, or read it from other Prism apps.

![Prism View of the sample portfolio](docs/demo.gif)

*Sample portfolio on the sample stack, not real holdings.*

## Disclaimer

A personal research tool, not investment advice. Market data comes from unofficial Yahoo Finance and Google Finance sources and may be delayed or wrong; fund holdings come from public SEC N-PORT filings.

## How it works

```mermaid
flowchart LR
    YF["Yahoo / Google Finance"] --> FP["FolioPrism (Next.js + Postgres)"]
    SEC["SEC N-PORT Filings"] --> FP
    FP --> UI["Prism View & Stock Intersection"]
    FP -.->|"Optional"| LLM["Groq / OpenRouter"]
    FP -->|"Shared prism network"| SP["SignalPrism (Docker)"]
    FP -->|"Loopback 127.0.0.1"| MCP["prism-mcp (host)"]
```

### Related apps

| App | What it does with FolioPrism |
|---|---|
| [prism-mcp](https://github.com/SM4527/prism-mcp) | MCP server that reads FolioPrism's API over loopback, including drift as the `folioprism_drift` tool. |
| [SignalPrism](https://github.com/SM4527/signalprism) | Runs in Docker and joins the shared `prism` network to read holdings. |
| [PrismBrief](https://github.com/SM4527/prismbrief) | Generates scheduled Markdown briefs and drift alerts, reading FolioPrism through prism-mcp. |

### Tech stack

Next.js 16 (App Router, React 19) and TypeScript 6 with Tailwind v4, shadcn/ui and Recharts; Prisma 7 (`@prisma/adapter-pg`) on PostgreSQL 16; yahoo-finance2 for market data; decimal.js for all money math; Vitest for tests. Runs as two Docker containers (`folioprism-app` on Node 24, `folioprism-db`) with holdings in a named volume. Details in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Prerequisites

- Docker with Compose. On Windows, run the scripts from Git Bash or WSL.
- Node 24 and `npm ci`, only for the host scripts (fund and stock-facts refresh, screenshots) and development. The app itself runs on Node 24 inside the container.
- Optional, for the AI chat: a `GROQ_API_KEY` (Groq free tier) and/or an `OPENROUTER_API_KEY` (OpenRouter free model).
- Optional, for `scripts/refresh-funds.sh`: `OPENFIGI_API_KEY` and `SEC_USER_AGENT`.
- Optional, for `npm run shots`: Playwright Chromium (`npx playwright install chromium`).

## Run

There are two independent stacks. Start with the sample stack; add the personal stack only when you want to enter real holdings.

| | Sample stack (default) | Personal stack (optional) |
|---|---|---|
| Purpose | Try the app, develop, take screenshots | Your real holdings |
| URL | http://127.0.0.1:8420 | http://127.0.0.1:8430 |
| Scripts | `scripts/start.sh`, `stop.sh`, `restart.sh`, `logs.sh` | `scripts/personal-start.sh`, `personal-stop.sh`, `personal-restart.sh`, `personal-logs.sh` |
| Compose file | `docker/docker-compose.yml` | `docker/compose.personal.yml` |
| Starts with | Sample portfolio | Empty portfolio |
| `data/local/` overlay | Off (`LOCAL_OVERLAY=off`) | On (`LOCAL_OVERLAY=on`) |
| Banner | Yellow "Sample data" | Small blue "Personal" badge |
| Database volume | `folioprism_pgdata` | `folioprism_personal_pgdata` |

Create the shared network once before the first start: `docker network create prism` (other Prism apps, such as [SignalPrism](https://github.com/SM4527/signalprism), join it to read holdings). The start scripts create it if it is missing.

```bash
./scripts/start.sh                          # build + start, then open http://127.0.0.1:8420
./scripts/logs.sh                           # tail app and db logs
./scripts/stop.sh                           # holdings are kept in the folioprism_pgdata volume
./scripts/restart.sh
MARKET_DATA_MODE=mock ./scripts/restart.sh  # offline, curated market data
```

PostgreSQL is never exposed to the host. See [Setup (personal stack)](#setup-personal-stack) before entering real data.

Docker files live in `docker/`. To run compose by hand from the project root, use `docker compose -f docker/docker-compose.yml ...`; the app container still gets the root `.env`.

### Reset

`./scripts/reset-db.sh` asks you to type `yes`, then wipes all holdings and re-seeds the sample portfolio.

## Configure

Copy settings into `.env` in the project root (gitignored); [.env.example](.env.example) lists them. The app container reads the root `.env`, whether started by `./scripts/start.sh` or by a manual compose run. Keys exported only in the shell are not passed in, with the exception of `MARKET_DATA_MODE` (see below).

| Variable | Default | Purpose |
|---|---|---|
| `GROQ_API_KEY` | unset | Primary AI chat provider: Groq free tier, `openai/gpt-oss-120b`. |
| `OPENROUTER_API_KEY` | unset | Fallback AI chat provider: an OpenRouter free (`:free`) model. |
| `CHAT_FALLBACK` | `off` | `on` tries OpenRouter after a Groq failure; any other value counts as `off`. |
| `MARKET_DATA_MODE` | `live` | `mock` skips every live call and uses curated data. Read from the shell; a value in the root `.env` is honored only by the scripts. |
| `DATABASE_URL` | dev DB in `.env.example` | Only for host-side dev, tests and Prisma commands; points at the dev DB from `docker/compose.dev.yml` on `127.0.0.1:55432`. Compose sets its own for the containers. |
| `OPENFIGI_API_KEY` | unset | Optional, for `scripts/refresh-funds.sh`. |
| `SEC_USER_AGENT` | placeholder | Contact string SEC asks for, used by `scripts/refresh-funds.sh`. |
| `BACKUP_DIR` | unset | Extra copy destination for `scripts/personal-backup.sh`, outside the repo. |
| `LOCAL_DATA_DIR` | `data/local` | Folder the private overlay is read from. |
| `FOLIOPRISM_ALLOWED_HOSTS` | empty | Extra hostnames accepted in `Host` and `Origin`, comma-separated, matched exactly without the port. Always allowed without it: `localhost`, `127.0.0.1`, `[::1]`, `host.docker.internal`, and the app's own Docker names `folioprism-app`, `folioprism-personal-app` and `app`. Set it only for other names, such as a different network alias. |
| `LOCAL_CASH_TICKERS` | empty | Extra money-market tickers counted as cash at $1.00. Comma-separated, for example `AAAXX,BBBXX`. Not set by hand: `next.config.ts` fills it at build from the `cash.json` array in `LOCAL_DATA_DIR`, only when `LOCAL_OVERLAY=on` (see Private curated data). |
| `LOCAL_OVERLAY`, `SEED_SAMPLE` | set per stack | Set by the compose files (see the table above); not set in `.env`. The personal stack sets `SEED_SAMPLE=off`. |

Keys stay on the server. Without chat keys the chat panel is hidden and everything else works.

```ini
GROQ_API_KEY=...        # primary: Groq free tier, openai/gpt-oss-120b
OPENROUTER_API_KEY=...  # fallback: an OpenRouter free (:free) model
CHAT_FALLBACK=off       # off (default) or on; see Privacy
```

## Setup (personal stack)

To keep real holdings apart from development, run a second, independent stack with its own containers (`folioprism-personal-*`) and volume (`folioprism_personal_pgdata`). It loads `data/local/` and starts with an empty portfolio instead of the sample.

Before entering real holdings, enable the pre-push privacy guard once: `git config core.hooksPath .githooks` (see [Privacy](#privacy)).

```bash
./scripts/personal-start.sh     # build and start
./scripts/personal-stop.sh      # stop; data is kept
./scripts/personal-restart.sh
./scripts/personal-logs.sh
./scripts/personal-backup.sh    # pg_dump to backups/ (gitignored), plus a copy to BACKUP_DIR if set in .env
```

The default scripts never touch the personal stack, and the personal scripts never touch the default one. There is no personal reset script.

### Private curated data

Curated data for your own funds and stocks goes in `data/local/`, which is gitignored. Only the personal stack loads it (`LOCAL_OVERLAY=on`); the default stack, `npm run dev` and `npm run build` ignore it. Copy the layout from `data/local.example/`:

- `funds.json`: fund entries, same layout as `data/mock-funds.json`
- `stocks.json`: direct-stock facts, same layout as `data/mock-stocks.json`
- `cash.json`: extra money-market tickers priced at $1.00 and counted as cash
- `stock-facts.json`: written by `scripts/refresh-stock-facts.ts`; not edited by hand
- `fund-sources.json`: refresh sources for your own funds, same layout as `data/fund-sources.json`

Keep broker exports in `imports/` (gitignored).

## Privacy

- Single user, no account. Holdings stay in your local PostgreSQL volume, and both stacks listen on loopback only.
- The pre-push hook (enable with `git config core.hooksPath .githooks`) blocks files under `data/local/`, `imports/` or `backups/`, CSVs outside `tests/fixtures/`, PNGs outside `docs/screenshots/`, database dumps (`.dump`, `.sql.gz`, and `.sql` outside `prisma/migrations/`), and any ticker from your `data/local/` files that is not in the public fund data.
- Prism apps that read FolioPrism over loopback use percentages only by default.

### What leaves your machine

Market data requests go to Yahoo Finance, Google Finance and (for refresh scripts) SEC and OpenFIGI. The AI chat is the one place your portfolio itself can leave:

Each question sends a summary of the current analysis to the chat provider: holdings with dollar values, the top 25 underlying stocks and the Prism View. With real holdings, that is your portfolio. FolioPrism uses only the first configured provider (Groq if its key is set). It tries OpenRouter after a Groq failure only when `CHAT_FALLBACK=on` (default `off`; any other value counts as off). Each reply shows which provider answered, as "via Groq · openai/gpt-oss-120b". Lock down every provider whose key you set before using the chat on a personal stack.

**Groq** (console.groq.com → Settings)

- Data Controls: turn on Global ZDR (Zero Data Retention). Without it, Groq may store inputs and outputs for up to 30 days for reliability and compliance.
- Limits → Allowed models: allow only `openai/gpt-oss-120b`, so a leaked key can't be used with other models.

**OpenRouter** (openrouter.ai/settings/privacy)

- Turn off "Allow free endpoints that train on request data" and "Allow free endpoints that publish prompts". The second lets free providers publish prompts to public datasets.
- Keep paid-endpoint training, the 1% data discount and input/output logging off.
- Or leave `OPENROUTER_API_KEY` unset, or keep `CHAT_FALLBACK=off` with a Groq key set. The chat then never reaches OpenRouter and shows a busy message when Groq fails.

Provider settings change over time; check them against each provider's current docs.

### Fully local alternative

To ask questions without anything leaving your machine, use [Prism MCP](https://github.com/SM4527/prism-mcp) with a local model in LM Studio, or generate scheduled weekly Markdown briefs with [PrismBrief](https://github.com/SM4527/prismbrief). Both read FolioPrism's API over loopback (127.0.0.1) and use percentages only by default.

## Features

- **Prism View**, a portfolio look-through — asset allocation, 11 sectors in 3 super-sectors, world regions, 3x3 style box (calculated from holdings), valuation metrics, expense ratio, and bonds, all vs a benchmark (SPY, VTI or AGG).
- **Stock Intersection** — the Top 50 underlying stocks with % of portfolio and $ value, each expandable into the funds it comes from. Child rows always sum exactly to the parent: all aggregation uses `decimal.js` exact decimal arithmetic, so there is no floating-point drift across overlapping funds.
- **Drift alerts** — your own targets and limits, set in the Targets tab and checked against the look-through numbers (see [Drift alerts](#drift-alerts)).
- **AI chat (optional)** — ask questions like "what is my top 10 stock concentration?", answered from the current analysis (see [Configure](#configure)).
- **API for prism-mcp** — drift and analysis endpoints for other Prism apps (see [API endpoints](#api-endpoints)).

<details>
<summary>Screenshots</summary>

![AI chat answering questions about the sample portfolio](docs/screenshots/ai-chat.png)

![Stock Intersection: top 50 underlying stocks, expanded to show each fund's contribution](docs/screenshots/stock-intersection.png)

![Stock analysis: sectors and world regions versus the benchmark](docs/screenshots/stock-analysis.png)

![Bond analysis](docs/screenshots/bonds.png)

</details>

## Drift alerts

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

![Drift panel with one breached rule, sample portfolio](docs/screenshots/drift-panel.png)

## API endpoints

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

## Data sources and coverage

The Yahoo and Google Finance endpoints are unofficial and may rate-limit or change without notice. FolioPrism degrades in order instead of failing:

- **Quotes:** cache (15 minutes fresh), then Yahoo, then Google for tickers Yahoo missed, then the stale cache, then the curated `data/mock-quotes.json`. A ticker no source can price shows as unreachable or unknown.
- **Fund holdings:** curated funds in `data/mock-funds.json` first, then the 24-hour cache or Yahoo's top 10, otherwise the fund counts as 100% Other and the coverage note says so.
- **Offline:** `MARKET_DATA_MODE=mock ./scripts/restart.sh` skips every live call and uses only curated data. Direct stocks without curated facts show no sector or style rather than invented values.

### Refresh fund holdings

Fund constituents come from SEC N-PORT filings or issuer files, and the style box uses per-stock facts from Yahoo. Both run on the host (Node 24, `npm ci` once):

```bash
./scripts/refresh-funds.sh --public && ./scripts/restart.sh   # public funds into tracked data/, then test and commit
./scripts/refresh-funds.sh && ./scripts/personal-restart.sh   # personal funds into gitignored data/local/
npx tsx scripts/refresh-stock-facts.ts --include-local && ./scripts/personal-restart.sh  # real stock facts, personal stack only
```

Add `--dry-run` to `refresh-stock-facts.ts` to count tickers without any network call. SEC N-PORT parsing, OpenFIGI mapping, size breakpoints, `--allow-older` and scheduling are in [docs/DATA_PIPELINE.md](docs/DATA_PIPELINE.md).

### Import fund holdings (CSV)

On the Stock Intersection tab, the Fund holdings table under the coverage note has an import button for each held fund. Upload an issuer holdings CSV (max 2 MB) with a header row containing a ticker column (`ticker` or `symbol`) and a weight column in percent (for example `weight` or `% of net assets`), plus optional name and as-of date columns. Skipped rows are reported with their line and reason. An import replaces that fund's holdings; the remove button returns the fund to its curated or Yahoo holdings.

## Troubleshooting

- **Fund missing or incomplete:** import the issuer's holdings CSV for that fund (see above), or run `./scripts/refresh-funds.sh`.
- **Holdings without prices:** use dollar mode or the CSV import (`ticker,amount` or `ticker,shares`).
- **No live data:** use `MARKET_DATA_MODE=mock ./scripts/restart.sh` (see [Data sources and coverage](#data-sources-and-coverage)).
- **Stack won't start:** `./scripts/logs.sh` (or `personal-logs.sh`); the start scripts wait about two minutes for the health check.

## Development

```bash
npm ci
npm test
npm run lint
npm run privacy-scan   # same scan as the pre-push hook, on unpushed commits
npx tsc --noEmit       # also run by CI, after npx prisma generate and npx next typegen
```

### Screenshots

`npm run shots` regenerates `docs/screenshots/` from the sample stack on `127.0.0.1:8420` and never touches the personal stack. It fails if the "Sample data" banner is not visible before a capture. It needs:

- the default stack running (`./scripts/start.sh`)
- Node 24 (it runs the `.mts` script directly) and, once, `npx playwright install chromium`
- `GROQ_API_KEY` or `OPENROUTER_API_KEY` in `.env`, otherwise the chat panel is hidden and `ai-chat.png` cannot be captured

### Demo GIF

`npm run demo` records `docs/demo.gif` (Prism View, Stock Intersection, Drift panel; no chat, so no key) from the sample stack, and prints the GIF size and paths of a few extracted frames to check. It needs the default stack running, Playwright Chromium and `ffmpeg` on the PATH.

### Docs

- `planning/PLAN.md` — product spec
- `docs/ARCHITECTURE.md` — system and UI design
- `docs/DATA_PIPELINE.md` — fund and stock-facts refresh in depth
- `CHANGELOG.md` — release notes

## Built with Claude Code

FolioPrism was designed by Sivanandam Manickavasagam and built with [Claude Code](https://claude.com/claude-code): Claude agents planned, wrote, tested and reviewed the code phase by phase from written specs. The build followed the GSD workflow: research, phased plans, code review and verification for each phase.

## License

MIT. See [LICENSE](LICENSE).
