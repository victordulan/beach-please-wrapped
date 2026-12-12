// Performanța poveștii pe un Android mediu (#24): Moto G Power emulat, CPU 6× mai lent, toată povestea din
// /wrapped?demo&qa (fără să umfle cifrele), cu tap pe quiz. Măsoară long tasks și cadrele (requestAnimationFrame).
// Folosește Chrome-ul instalat (playwright-core, channel "chrome"), fără să descarce un browser.
//
// Rulare: node scripts/perf-story.mjs [url] [eticheta]
//   url implicit: http://localhost:3124/wrapped?demo&qa (build de producție: npm run build && npm start -- -p 3124)
//   rezultatul: docs/perf/<eticheta>.json + un rezumat în consolă

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const url = process.argv[2] ?? "http://localhost:3124/wrapped?demo&qa";
const label = process.argv[3] ?? "story";
const CPU = 6;
const STORY_MS = 75_000; // toată povestea la 6×, cu marjă

const browser = await chromium.launch({ channel: "chrome", headless: true });
const context = await browser.newContext({
  viewport: { width: 412, height: 823 },
  deviceScaleFactor: 1.75,
  isMobile: true,
  hasTouch: true,
  userAgent:
    "Mozilla/5.0 (Linux; Android 11; moto g power (2022)) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36",
});
const page = await context.newPage();
const cdp = await context.newCDPSession(page);
await cdp.send("Emulation.setCPUThrottlingRate", { rate: CPU });

// înainte de orice script al paginii: long tasks + timpul dintre cadre
await page.addInitScript(() => {
  const perf = { long: [], frames: [], start: performance.now() };
  window.__perf = perf;
  try {
    new PerformanceObserver((l) => {
      for (const e of l.getEntries()) perf.long.push({ at: Math.round(e.startTime), ms: Math.round(e.duration) });
    }).observe({ type: "longtask", buffered: true });
  } catch {}
  let prev = performance.now();
  const tick = (t) => {
    if (t - prev > 50) (perf.jank ??= []).push({ at: Math.round(prev), ms: Math.round(t - prev) });
    perf.frames.push(t - prev);
    prev = t;
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
});

await page.goto(url, { waitUntil: "load" });
const t0 = Date.now();
let quizDone = false;
while (Date.now() - t0 < STORY_MS) {
  if (!quizDone) {
    const opt = page.getByRole("button", { name: /^Varianta 1/ });
    if (await opt.count()) {
      await opt.click();
      quizDone = true;
    }
  }
  await page.waitForTimeout(500);
}

const perf = await page.evaluate(() => window.__perf);
await browser.close();

// primele 2 s sunt încărcarea paginii (fonturi, JS), nu animație: le raportăm separat
const frames = perf.frames.slice(1);
const sorted = [...frames].sort((a, b) => a - b);
const pct = (p) => Math.round(sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))]);
const fps = (ms) => Math.round(1000 / ms);
const long = perf.long;
const summary = {
  url,
  cpuThrottle: CPU,
  device: "Moto G Power (emulat), 412×823 @1.75",
  quizTapped: quizDone,
  frames: frames.length,
  medianFrameMs: pct(50),
  p95FrameMs: pct(95),
  p99FrameMs: pct(99),
  medianFps: fps(pct(50)),
  p95Fps: fps(pct(95)),
  jankyFramesOver50ms: frames.filter((f) => f > 50).length,
  longTasks: long.length,
  longTasksOver100ms: long.filter((t) => t.ms > 100).length,
  longestTaskMs: long.reduce((m, t) => Math.max(m, t.ms), 0),
  jankAt: (perf.jank ?? []).map((j) => `${(j.at / 1000).toFixed(1)}s:${j.ms}ms`).join(" "),
  longTasksOver100msAfterLoad: long.filter((t) => t.ms > 100 && t.at > 3000).map((t) => t),
};
mkdirSync(resolve(root, "docs/perf"), { recursive: true });
writeFileSync(resolve(root, `docs/perf/${label}.json`), JSON.stringify({ summary, long }, null, 1) + "\n");
console.log(JSON.stringify(summary, null, 1));
