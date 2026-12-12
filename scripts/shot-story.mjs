// Capturi deterministe ale scenelor din poveste, prin ruta /qa/story (redesign: fiecare agent își vede munca).
// Rulare: node scripts/shot-story.mjs <outDir> [--slides mosh,quiz] [--frames 20,60,150] [--base http://localhost:3123] [--persona night_shift] [--answer 2]
//   fără --slides: toate scenele; fișiere: <outDir>/<slide>-f<frame>.png (1080×1920 redus la 540×960)
//   --sheet: o singură imagine cu toate scenele la cadrele date
//   --reduced: prefers-reduced-motion: reduce (spec §12)
//   --q "&night=1&x=%7B...%7D": query în plus, pus ca atare în URL (night, nick, x, demo…)
//   --tag nume: sufix în numele fișierelor, ca variantele să nu se suprascrie
import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright-core";

const args = process.argv.slice(2);
const outDir = resolve(args[0] ?? "qa-shots");
const opt = (name, def) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : def;
};
const base = opt("base", "http://localhost:3123").replace(/\/$/, "");
const frames = opt("frames", "20,60,150").split(",").map(Number);
const persona = opt("persona", "");
const answer = opt("answer", "");
const sheet = args.includes("--sheet");
const reduced = args.includes("--reduced");
const q = opt("q", "");
const tag = opt("tag", "");
mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch({ channel: "chrome", headless: true });
const extra = `${persona ? `&persona=${persona}` : ""}${answer ? `&answer=${answer}` : ""}${q}`;

if (sheet) {
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: 1, reducedMotion: reduced ? "reduce" : "no-preference" });
  await page.goto(`${base}/qa/story?sheet&frames=${frames.join(",")}${extra}`, { waitUntil: "networkidle" });
  await page.addStyleTag({ content: "nextjs-portal{display:none!important}" });
  await page.waitForTimeout(2500);
  const file = join(outDir, `sheet-f${frames.join("_")}.png`);
  await page.screenshot({ path: file, fullPage: true });
  console.log(file);
} else {
  const page = await browser.newPage({ viewport: { width: 540, height: 960 }, deviceScaleFactor: 1, reducedMotion: reduced ? "reduce" : "no-preference" });
  let slides = opt("slides", "");
  if (!slides) {
    await page.goto(`${base}/qa/story?slide=__list__`, { waitUntil: "networkidle" });
    const txt = (await page.textContent("body")) ?? "";
    slides = (txt.split("Chei:")[1] ?? "").trim();
  }
  for (const s of slides.split(",").map((x) => x.trim()).filter(Boolean)) {
    for (const f of frames) {
      await page.goto(`${base}/qa/story?slide=${s}&frame=${f}${extra}`, { waitUntil: "networkidle" });
      await page.addStyleTag({ content: "nextjs-portal{display:none!important}" }); // bulina de dev a Next
      await page.waitForTimeout(1200);
      const file = join(outDir, `${s}-f${f}${reduced ? "-rm" : ""}${answer ? `-a${answer}` : ""}${persona ? `-${persona}` : ""}${tag ? `-${tag}` : ""}.png`);
      await page.screenshot({ path: file });
      console.log(file);
    }
  }
}
await browser.close();
