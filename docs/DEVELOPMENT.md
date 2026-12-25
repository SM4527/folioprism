# Development

[← Back to README](../README.md)

```bash
npm ci
npm test
npm run lint
npm run privacy-scan   # same scan as the pre-push hook, on unpushed commits
npx tsc --noEmit       # also run by CI, after npx prisma generate and npx next typegen
```

## Docker images

- `.github/workflows/image.yml` builds and tests the image on amd64 and arm64 for pull requests that touch Docker files, and also publishes it on a `v*` tag.
- `.github/workflows/image-check.yml` is run by hand after a release to pull the public image without signing in and test it.
- `scripts/smoke-image.sh <image>` starts the quick start stack from an image, checks the sample data, then removes the stack and its volume (for CI and Codespaces).

## Screenshots

`npm run shots` regenerates `docs/screenshots/` from the sample stack on `127.0.0.1:8420` and never touches the personal stack. It fails if the "Sample data" banner is not visible before a capture. It needs:

- the default stack running (`./scripts/start.sh`)
- Node 24 (it runs the `.mts` script directly) and, once, `npx playwright install chromium`
- `GROQ_API_KEY` or `OPENROUTER_API_KEY` in `.env`, otherwise the chat panel is hidden and `ai-chat.png` cannot be captured

## Demo GIF

`npm run demo` records `docs/demo.gif` (Prism View, Stock Intersection, Drift panel; no chat, so no key) from the sample stack, and prints the GIF size and paths of a few extracted frames to check. It needs the default stack running, Playwright Chromium and `ffmpeg` on the PATH.

## Docs

- `planning/PLAN.md` — product spec
- `docs/ARCHITECTURE.md` — system and UI design
- `docs/DATA_PIPELINE.md` — fund and stock-facts refresh in depth
- `docs/CONFIGURATION.md`, `docs/PRIVACY.md`, `docs/DRIFT.md`, `docs/API.md` — reference moved out of the README
- `CHANGELOG.md` — release notes
