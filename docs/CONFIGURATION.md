# Configuration, personal stack and data

[← Back to README](../README.md)

## Running the stacks

### Prerequisites

- Docker with Compose. On Windows, run the scripts from Git Bash or WSL.
- Node 24 and `npm ci`, only for the host scripts (fund and stock-facts refresh, screenshots) and development. The app itself runs on Node 24 inside the container.
- Optional, for the AI chat: a `GROQ_API_KEY` (Groq free tier) and/or an `OPENROUTER_API_KEY` (OpenRouter free model).
- Optional, for `scripts/refresh-funds.sh`: `OPENFIGI_API_KEY` and `SEC_USER_AGENT`.
- Optional, for `npm run shots`: Playwright Chromium (`npx playwright install chromium`).

### Run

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

The start scripts create the shared `prism` network if it is missing (other Prism apps, such as [SignalPrism](https://github.com/SM4527/signalprism), join it to read holdings). To create it yourself: `docker network create prism`.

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

### Quick start image

To try the sample portfolio without cloning or building, use the published image (Intel/AMD and ARM). It needs only Docker with Compose.

```bash
curl -fsSL -o folioprism.yml https://raw.githubusercontent.com/SM4527/folioprism/main/docker/compose.quickstart.yml
docker compose -f folioprism.yml up -d --wait
```

Then open http://127.0.0.1:8420.

- Stop, keeping your holdings: `docker compose -f folioprism.yml down`
- Update: `docker compose -f folioprism.yml pull`, then the `up` command again
- Remove, **including all holdings**: `docker compose -f folioprism.yml down -v`

In Windows PowerShell, type `curl.exe` instead of `curl`. It has its own project and database volume, so it never touches the other stacks. It uses port 8420, the same as the sample stack, so only one of the two can run at a time.

## Configure

Copy settings into `.env` in the project root (gitignored); [.env.example](../.env.example) lists them. The app container reads the root `.env`, whether started by `./scripts/start.sh` or by a manual compose run. Keys exported only in the shell are not passed in, with the exception of `MARKET_DATA_MODE` (see below).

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

Before entering real holdings, enable the pre-push privacy guard once: `git config core.hooksPath .githooks` (see [Privacy](PRIVACY.md)).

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

Add `--dry-run` to `refresh-stock-facts.ts` to count tickers without any network call. SEC N-PORT parsing, OpenFIGI mapping, size breakpoints, `--allow-older` and scheduling are in [docs/DATA_PIPELINE.md](DATA_PIPELINE.md).

### Import fund holdings (CSV)

On the Stock Intersection tab, the Fund holdings table under the coverage note has an import button for each held fund. Upload an issuer holdings CSV (max 2 MB) with a header row containing a ticker column (`ticker` or `symbol`) and a weight column in percent (for example `weight` or `% of net assets`), plus optional name and as-of date columns. Skipped rows are reported with their line and reason. An import replaces that fund's holdings; the remove button returns the fund to its curated or Yahoo holdings.

## Troubleshooting

- **Fund missing or incomplete:** import the issuer's holdings CSV for that fund (see above), or run `./scripts/refresh-funds.sh`.
- **Holdings without prices:** use dollar mode or the CSV import (`ticker,amount` or `ticker,shares`).
- **No live data:** use `MARKET_DATA_MODE=mock ./scripts/restart.sh` (see [Data sources and coverage](#data-sources-and-coverage)).
- **`failed to get build context local`** (personal stack, before 1.6.0): run `mkdir -p data/local`, then start again. The folder can stay empty.
- **Stack won't start:** `./scripts/logs.sh` (or `personal-logs.sh`); the start scripts wait about two minutes for the health check.
