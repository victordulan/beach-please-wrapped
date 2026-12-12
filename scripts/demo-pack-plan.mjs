// Planul pachetului de poze demo (#27) → orele exacte ale fiecărei poze și ale fiecărui clip. Pur, fără fișiere.
// Folosit de scripts/make-demo-pack.mjs și de tests/demo-pack.test.ts (ca rezultatul să fie știut dinainte).

/** "2026-07-09" + "17:50" + "+03:00" → "2026-07-09T17:50:00+03:00" */
const iso = (date, hhmm, offset) => `${date}T${hhmm}:00${offset}`;
const toMin = (hhmm) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};
const toHHMM = (min) => `${String(Math.floor(min / 60) % 24).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;

/**
 * @param {{ offset: string, sets: { slot: string, date: string, first: string, last: string, extra?: number, video?: string }[] }} plan
 * @param {number} photos câte poze avem (minimum 2 pe set: prima și ultima dau durata setului)
 * @param {number} videos câte clipuri avem (se pun pe seturile cu `video`, în ordine)
 * @returns {{ at: string, kind: "photo" | "video", slot: string }[]}
 */
export function planShots(plan, photos, videos = 0) {
  const sets = plan.sets;
  if (photos < sets.length * 2) throw new Error(`Trebuie cel puțin ${sets.length * 2} poze (2 pe set), avem ${photos}.`);
  // pozele în plus: întâi după `extra` (în ordine), apoi câte una pe rând, ca să nu rămână nimic nefolosit
  const extra = sets.map(() => 0);
  let left = photos - sets.length * 2;
  for (let k = 0; k < sets.length && left > 0; k++) {
    const n = Math.min(sets[k].extra ?? 0, left);
    extra[k] += n;
    left -= n;
  }
  for (let k = 0; left > 0; k = (k + 1) % sets.length, left--) extra[k]++;

  const out = [];
  sets.forEach((s, k) => {
    const a = toMin(s.first);
    // set peste miezul nopții (ex. 23:50 → 00:10): ultima oră e a doua zi; aici nu avem așa ceva, dar ținem cont
    const b = toMin(s.last) >= a ? toMin(s.last) : toMin(s.last) + 24 * 60;
    const times = [a];
    for (let i = 1; i <= extra[k]; i++) times.push(Math.round(a + ((b - a) * i) / (extra[k] + 1)));
    times.push(b);
    for (const t of times) out.push({ at: iso(s.date, toHHMM(t), plan.offset), kind: "photo", slot: s.slot });
  });
  const withVideo = sets.filter((s) => s.video).slice(0, videos);
  for (const s of withVideo) out.push({ at: iso(s.date, s.video, plan.offset), kind: "video", slot: s.slot });
  if (videos > withVideo.length) throw new Error(`Planul are loc pentru ${withVideo.length} clipuri, avem ${videos}.`);
  return out;
}
