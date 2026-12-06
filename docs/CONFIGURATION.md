# Configuration, personal stack and data

[← Back to README](../README.md)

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
- **Stack won't start:** `./scripts/logs.sh` (or `personal-logs.sh`); the start scripts wait about two minutes for the health check.
