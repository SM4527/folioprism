# FolioPrism

[![release](https://img.shields.io/github/v/release/SM4527/folioprism?color=orange)](https://github.com/SM4527/folioprism/releases)
[![ci](https://img.shields.io/github/actions/workflow/status/SM4527/folioprism/ci.yml?branch=main&label=ci&logo=github)](https://github.com/SM4527/folioprism/actions/workflows/ci.yml)
[![license](https://img.shields.io/github/license/SM4527/folioprism?label=license&color=yellow)](LICENSE)

**Own VTI, QQQ and a target-date fund? Find out how much Apple you actually hold, and which funds it comes from.**

FolioPrism is a self-hosted portfolio look-through. Enter your stocks, ETFs and mutual funds; it unpacks every fund into its underlying stocks, adds up the overlap, and shows your real exposure by stock, sector, region and style. Single user, no account, data stays on your machine.

![Apple is 11.30% of the sample portfolio: 6.23% held directly, the rest through QQQ, VTI and FXAIX](docs/screenshots/look-through.png)

*Sample portfolio, not real holdings. It holds 6.23% in Apple directly, but 11.30% once QQQ, VTI and FXAIX are counted.*

## Try it with sample data

Needs [Docker](https://docs.docker.com/get-started/get-docker/). Works on Intel/AMD and ARM. Nothing to clone or build.

```bash
curl -fsSL -o folioprism.yml https://raw.githubusercontent.com/SM4527/folioprism/main/docker/compose.quickstart.yml
docker compose -f folioprism.yml up -d --wait
```

In Windows PowerShell, type `curl.exe` instead of `curl`.

Open **http://127.0.0.1:8420**. A sample portfolio is already loaded. No account or API keys needed.

**What to look at first:** open the **Stock Intersection** tab and expand Apple to see which funds it comes from. Then add a fund you own and watch the totals change.

Stop it with `docker compose -f folioprism.yml down`. Updating and removing it: [Quick start image](docs/CONFIGURATION.md#quick-start-image).

Yahoo being flaky? Set the environment variable `MARKET_DATA_MODE=mock` before the `up` command to use only the bundled sample data.

Useful? A ⭐ helps other people find it. Something broken or confusing? [Tell me](https://github.com/SM4527/folioprism/issues/new/choose).

## What you get

- **Prism View:** asset allocation, 11 sectors, world regions, a 3x3 style box calculated from holdings, valuation metrics, expense ratio and bonds, all compared with a benchmark (SPY, VTI or AGG).
- **Stock Intersection:** your top 50 underlying stocks, each expandable into the funds it comes from. Child rows always sum exactly to the parent: all money math uses `decimal.js`, with no floating-point drift. Funds are unpacked from curated SEC N-PORT data, else Yahoo's top 10; a fund with no holdings data counts as "Other", and the coverage note shows how much of the portfolio was looked through ([details](docs/CONFIGURATION.md#data-sources-and-coverage)).
- **Drift alerts:** set your own targets and caps (single stock, top 10, sector, asset class) and see what's breached. [How drift works →](docs/DRIFT.md)
- **Optional AI chat:** ask "what is my top 10 stock concentration?" using a Groq or OpenRouter free-tier key. Hidden when no key is set.
- **Light and dark mode:** switch between Light, Dark and System in the top bar.
- **Local API:** read-only endpoints for other Prism apps. [API reference →](docs/API.md)

<details>
<summary>Demo and more screenshots</summary>

![Tour of the sample portfolio](docs/demo.gif)

![Stock Intersection: top 50 underlying stocks, expanded to show each fund's contribution](docs/screenshots/stock-intersection.png)

![Stock analysis: sectors and world regions versus the benchmark](docs/screenshots/stock-analysis.png)

![Drift panel with one breached rule, sample portfolio](docs/screenshots/drift-panel.png)

![AI chat answering questions about the sample portfolio](docs/screenshots/ai-chat.png)

![Bond analysis](docs/screenshots/bonds.png)

</details>

## Use it with your real portfolio

Real holdings go in a separate **personal stack** with its own containers and database, on http://127.0.0.1:8430. The sample stack is never touched.

This part builds from source, so it needs Git as well as Docker. On Windows, use Git Bash or WSL. The first start can take several minutes.

```bash
git clone https://github.com/SM4527/folioprism.git
cd folioprism
git config core.hooksPath .githooks   # once: pre-push guard that blocks private data
./scripts/personal-start.sh
./scripts/personal-backup.sh          # pg_dump to backups/ (gitignored)
```

Add holdings by hand or import a CSV (`ticker,amount` or `ticker,shares`). Setup, `.env` settings and private fund data: [docs/CONFIGURATION.md](docs/CONFIGURATION.md).

**Build the sample stack yourself:** from the same folder, `./scripts/start.sh` builds and starts it on http://127.0.0.1:8420, and `./scripts/stop.sh` stops it. Use this one to pair it with [SignalPrism](https://github.com/SM4527/signalprism) or to change the code. It shares port 8420 with the quick start above, so stop one before starting the other.

## Privacy

- Holdings stay in a local PostgreSQL volume. Both stacks listen on loopback only, and PostgreSQL is never exposed to the host.
- Market data requests go to Yahoo Finance, Google Finance, and (for refresh scripts) SEC and OpenFIGI.
- **The AI chat is the only place your portfolio can leave your machine.** It's off unless you add a key. Lock down your provider first: [docs/PRIVACY.md](docs/PRIVACY.md).
- Want answers with nothing leaving your machine? Use [Prism MCP](https://github.com/SM4527/prism-mcp) with a local model in LM Studio.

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

Fund holdings come from public SEC N-PORT filings and issuer files; prices come from unofficial Yahoo and Google Finance endpoints, falling back to cache and curated data instead of failing. Details: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), [docs/DATA_PIPELINE.md](docs/DATA_PIPELINE.md).

**Tech stack:** Next.js 16 (React 19), TypeScript 6, Tailwind v4, shadcn/ui, Recharts, Prisma 7 on PostgreSQL 16, `yahoo-finance2`, `decimal.js`, Vitest. Runs as two Docker containers.

## The Prism suite

FolioPrism works alone. These sibling apps build on it:

| App | What it adds |
|---|---|
| [SignalPrism](https://github.com/SM4527/signalprism) | Phone alerts when insiders buy stock in companies you hold (SEC Form 4). |
| [Prism MCP](https://github.com/SM4527/prism-mcp) | Ask a local or cloud AI assistant about your portfolio through MCP. |
| [PrismBrief](https://github.com/SM4527/prismbrief) | A scheduled weekly Markdown brief and a daily watchdog with Pushover alerts. |

## Docs

- [Configuration, personal stack and data sources](docs/CONFIGURATION.md): `.env` settings, private fund data, refreshing and importing fund holdings, troubleshooting
- [Privacy](docs/PRIVACY.md): what leaves your machine, and locking down AI chat providers
- [Drift alerts](docs/DRIFT.md): rule types, bands, and `unknown` states
- [API endpoints](docs/API.md)
- [Development](docs/DEVELOPMENT.md): tests, screenshots, demo GIF
- [Architecture](docs/ARCHITECTURE.md) · [Data pipeline](docs/DATA_PIPELINE.md) · [Changelog](CHANGELOG.md)

## Disclaimer

A personal research tool, not investment advice. Market data comes from unofficial sources and may be delayed or wrong.

## Built with Claude Code

Designed by Sivanandam Manickavasagam and built with [Claude Code](https://claude.com/claude-code): Claude agents planned, wrote, tested and reviewed the code phase by phase from written specs, following the GSD workflow (research, phased plans, code review and verification for each phase).

## Feedback

Tried the sample stack or your own portfolio? [Open an issue](https://github.com/SM4527/folioprism/issues/new/choose) to report a bug, a fund whose holdings look wrong or missing, or a feature you'd like. Please leave out your own holdings and amounts; screenshots and logs from the sample stack are fine to paste.

## License

MIT. See [LICENSE](LICENSE).
