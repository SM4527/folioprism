/**
 * Records docs/demo.gif from the sample stack. Run: npm run demo
 * Only ever talks to the default stack on 127.0.0.1:8420; it first asserts the Sample data banner is visible.
 * Needs the default stack running, Playwright Chromium and ffmpeg on PATH. No AI chat, so no API key is needed.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';

const BASE = 'http://127.0.0.1:8420';
const OUT = 'docs/demo.gif';
const VIEWPORT = { width: 1280, height: 800 };
const MAX_BYTES = 5 * 1024 * 1024;
const FRAMES = 4;

const work = mkdtempSync(path.join(tmpdir(), 'folioprism-demo-'));

const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: VIEWPORT,
  colorScheme: 'light',
  recordVideo: { dir: work, size: VIEWPORT },
});
const started = Date.now();
const page = await context.newPage();
await page.goto(BASE);
await page.getByRole('tab', { name: 'Stock Intersection' }).waitFor();
await page.getByRole('note').filter({ hasText: 'Sample data' }).first().waitFor({ state: 'visible', timeout: 5000 });

// Prism View: wait for loaded data (no skeletons, a $ amount, the expense ratio card), then remember when that happened
await page.getByRole('tab', { name: 'Prism View' }).click();
await page.getByText('Weighted expense ratio').waitFor();
await page.getByText(/\$\d[\d,]*/).first().waitFor();
await page.locator('[data-slot="skeleton"]').first().waitFor({ state: 'detached' }).catch(() => {});
await page.waitForTimeout(300);
const loadedAt = (Date.now() - started) / 1000;

// Prism View: instant jumps of about one viewport, each held 1.2 s, ending on Stock Analysis
await page.waitForTimeout(2500);
for (let i = 0; i < 2; i++) {
  await page.evaluate(() => window.scrollBy({ top: window.innerHeight * 0.9, behavior: 'instant' }));
  await page.waitForTimeout(1200);
}
await page.getByText('Stock Analysis').first().evaluate((el) => el.scrollIntoView({ behavior: 'instant', block: 'start' }));
await page.waitForTimeout(1200);

// Stock Intersection: expand all, hold 2 s, then a single jump down the table
await page.evaluate(() => window.scrollTo(0, 0));
await page.getByRole('tab', { name: 'Stock Intersection' }).click();
await page.getByRole('button', { name: 'Expand all' }).click();
await page.waitForTimeout(2000);
await page.evaluate(() => window.scrollBy({ top: 400, behavior: 'instant' }));
await page.waitForTimeout(1200);

// Drift panel, held about 1.5 s
await page.evaluate(() => window.scrollTo(0, 0));
await page.getByRole('heading', { name: 'Drift', exact: true }).scrollIntoViewIfNeeded();
await page.waitForTimeout(2000);

// Back to the top of Prism View so the loop is seamless
await page.evaluate(() => window.scrollTo(0, 0));
await page.getByRole('tab', { name: 'Prism View' }).click();
await page.getByText('Weighted expense ratio').waitFor();
await page.waitForTimeout(300);

await context.close();
await browser.close();

const video = path.join(work, readdirSync(work).find((f) => f.endsWith('.webm'))!);
const palette = path.join(work, 'palette.png');
const ffmpeg = (...args: string[]) => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...args]);
const trim = ['-ss', loadedAt.toFixed(2)]; // drop everything before the page was fully loaded

function encode(fps: number) {
  const filters = `fps=${fps},scale=800:-1:flags=lanczos`;
  ffmpeg(...trim, '-i', video, '-vf', `${filters},palettegen=stats_mode=diff`, palette);
  ffmpeg(...trim, '-i', video, '-i', palette, '-lavfi', `${filters}[x];[x][1:v]paletteuse=dither=bayer:bayer_scale=5`, OUT);
  return statSync(OUT).size;
}

let fps = 10;
let bytes = encode(fps);
if (bytes > MAX_BYTES) {
  fps = 8;
  bytes = encode(fps);
}
const seconds = Number(
  execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', OUT]).toString(),
);

const framesDir = path.join(work, 'frames');
mkdirSync(framesDir);
const frames: string[] = [];
for (let i = 0; i < FRAMES; i++) {
  const file = path.join(framesDir, `frame-${i + 1}.png`);
  ffmpeg('-ss', String(((i + 0.5) * seconds) / FRAMES), '-i', OUT, '-frames:v', '1', file);
  frames.push(file);
}

console.log(`wrote ${OUT}: ${(bytes / 1024 / 1024).toFixed(2)} MB, ${seconds.toFixed(1)} s, ${fps} fps`);
console.log(`frames to check:\n${frames.join('\n')}`);
if (bytes > MAX_BYTES) {
  console.error('GIF is over 5 MB: still over even at 8 fps');
  process.exit(1);
}
