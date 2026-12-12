// Capturi și video de rezervă pentru deck (#25). Rulează pe producție cu ?qa (nu umflă cifrele), doar date demo/simulate.
// Folosește Chrome-ul instalat (playwright-core, channel "chrome"); pentru video: `npx playwright-core install ffmpeg` o dată.
//
// Rulare: node scripts/capture-demo.mjs [baseUrl]
//   implicit: https://beach-please-wrapped.vercel.app
//   rezultatul: docs/demo-assets/ (PNG-uri 9:16 și 16:9 + story.webm)

import { mkdirSync, readdirSync, renameSync, rmSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const BASE = (process.argv[2] ?? "https://beach-please-wrapped.vercel.app").replace(/\/$/, "");
const OUT = resolve(root, "docs/demo-assets");
mkdirSync(OUT, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const saved = [];
const shot = async (page, name) => {
  await page.screenshot({ path: join(OUT, name) });
  saved.push(name);
  console.log("✓", name);
};

const browser = await chromium.launch({ channel: "chrome", headless: true });
const phone = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true };

// ── 1. Povestea, slide cu slide (9:16, 390×844 @3) ──────────────────────────────────────────────
{
  const ctx = await browser.newContext(phone);
  const page = await ctx.newPage();
  await page.goto(`${BASE}/wrapped?demo&qa`, { waitUntil: "networkidle" });
  await page.waitForSelector("div.h-1.flex-1", { timeout: 30_000 });
  const n = await page.locator("div.h-1.flex-1").count();
  for (let i = 0; i < n; i++) {
    await wait(2800); // animațiile de intrare s-au așezat
    const quiz = page.getByRole("button", { name: /^Varianta 1/ });
    if (await quiz.count()) {
      await shot(page, `story-${String(i + 1).padStart(2, "0")}-quiz.png`);
      await quiz.click();
      await wait(1600);
      await shot(page, `story-${String(i + 1).padStart(2, "0")}-quiz-raspuns.png`);
    } else {
      await shot(page, `story-${String(i + 1).padStart(2, "0")}.png`);
    }
    if (i < n - 1) await page.keyboard.press("ArrowRight");
  }
  await page.goto(`${BASE}/mosh?qa`, { waitUntil: "networkidle" });
  await wait(1500);
  await shot(page, "mosh-intrare.png");
  await ctx.close();
}

// ── 2. Ecranele mari (16:9, 1280×720) ───────────────────────────────────────────────────────────
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  await page.goto(`${BASE}/stage?qa`, { waitUntil: "networkidle" });
  await wait(2000);
  await shot(page, "stage.png");
  await page.keyboard.press("s");
  await wait(800);
  await shot(page, "stage-sala.png");
  await page.keyboard.press("s");
  await page.keyboard.press("v");
  await wait(1200);
  await shot(page, "stage-vitrina.png");

  await page.goto(`${BASE}/battle?sim`, { waitUntil: "networkidle" });
  await wait(3000);
  await shot(page, "battle-simulare.png");

  await page.goto(`${BASE}/dashboard?qa`, { waitUntil: "networkidle" });
  await wait(4000);
  await shot(page, "dashboard.png");
  await page.getByRole("button", { name: "Pentru artiști" }).click();
  await wait(1200);
  await shot(page, "dashboard-artisti.png");

  await page.goto(`${BASE}/email`, { waitUntil: "networkidle" });
  await wait(1000);
  await shot(page, "email.png");
  await ctx.close();
}

// ── 3. Video de rezervă: toată povestea, cu tap pe quiz (390×844) ──────────────────────────────
{
  const tmp = join(OUT, "_video");
  rmSync(tmp, { recursive: true, force: true });
  const ctx = await browser.newContext({ ...phone, deviceScaleFactor: 2, recordVideo: { dir: tmp, size: { width: 390, height: 844 } } });
  const page = await ctx.newPage();
  await page.goto(`${BASE}/wrapped?demo&qa`, { waitUntil: "networkidle" });
  const t0 = Date.now();
  let quizDone = false;
  while (Date.now() - t0 < 70_000) {
    if (!quizDone) {
      const quiz = page.getByRole("button", { name: /^Varianta 3/ });
      if (await quiz.count()) {
        await wait(1200); // se vede întrebarea
        await quiz.click();
        quizDone = true;
      }
    }
    const ended = await page.evaluate(() => {
      const bars = [...document.querySelectorAll("div.h-1.flex-1 > div")];
      return bars.length > 0 && bars.every((b) => b.style.width === "100%");
    });
    if (ended) break;
    await wait(400);
  }
  await wait(2500); // ultimul slide, așezat
  await ctx.close();
  const file = readdirSync(tmp).find((f) => f.endsWith(".webm"));
  if (file) {
    renameSync(join(tmp, file), join(OUT, "story.webm"));
    saved.push("story.webm");
    console.log("✓ story.webm", (statSync(join(OUT, "story.webm")).size / 1e6).toFixed(1), "MB");
  }
  rmSync(tmp, { recursive: true, force: true });
}

await browser.close();
console.log(`\n${saved.length} fișiere în docs/demo-assets/`);
