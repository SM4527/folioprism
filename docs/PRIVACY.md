# Privacy

[← Back to README](../README.md)

- Single user, no account. Holdings stay in your local PostgreSQL volume, and both stacks listen on loopback only.
- The pre-push hook (enable with `git config core.hooksPath .githooks`) blocks files under `data/local/`, `imports/` or `backups/`, CSVs outside `tests/fixtures/`, PNGs outside `docs/screenshots/`, database dumps (`.dump`, `.sql.gz`, and `.sql` outside `prisma/migrations/`), and any ticker from your `data/local/` files that is not in the public fund data.
- Prism apps that read FolioPrism over loopback use percentages only by default.

## What leaves your machine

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

## Fully local alternative

To ask questions without anything leaving your machine, use [Prism MCP](https://github.com/SM4527/prism-mcp) with a local model in LM Studio, or generate scheduled weekly Markdown briefs with [PrismBrief](https://github.com/SM4527/prismbrief). Both read FolioPrism's API over loopback (127.0.0.1) and use percentages only by default.
