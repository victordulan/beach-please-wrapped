// CSV-ul programului → data/bp2026-timetable.json + data/setlists.json (plan, Task 2 Step 1).
// Rulare: node scripts/build-timetable.mjs [cale/spre/program.csv]
// Implicit citește ../research/bp2026-program.csv (relativ la app-wrapped).

import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const csvPath = resolve(process.argv[2] ?? resolve(root, "../research/bp2026-program.csv"));
const setlistSrc = JSON.parse(readFileSync(resolve(root, "scripts/setlists-src.json"), "utf8"));
// numele festivalului vine dintr-un singur loc: data/festival.json
const brand = JSON.parse(readFileSync(resolve(root, "data/festival.json"), "utf8"));

const OFFSET = "+03:00";
const STAGES = [
  { id: "main", name: "Main Stage", priority: 1 },
  { id: "essence", name: "Essence Stage", priority: 2 },
  { id: "nibiru", name: "Nibiru Arena", priority: 3 },
];
const stageByName = Object.fromEntries(STAGES.map((s) => [s.name, s]));

// CSV simplu cu ghilimele (RFC 4180).
function parseCsv(text) {
  const rows = [];
  let row = [], field = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') q = false;
      else field += c;
    } else if (c === '"') q = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field); field = "";
      if (row.some((f) => f !== "")) rows.push(row);
      row = [];
    } else field += c;
  }
  row.push(field);
  if (row.some((f) => f !== "")) rows.push(row);
  const [head, ...body] = rows;
  return body.map((r) => Object.fromEntries(head.map((h, i) => [h.trim(), (r[i] ?? "").trim()])));
}

const addDay = (date) => {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
};

// Rânduri fără artist real: ar umple potrivirea cu „artistul” greșit.
const PLACEHOLDER = /\((artist unknown|no artists named)\)/i;

const rows = parseCsv(readFileSync(csvPath, "utf8"));
const slots = [];
const skipped = [];
for (const r of rows) {
  const word = r.confidence.split(";")[0].trim().toLowerCase();
  if (word === "cancelled") { skipped.push(`${r.artist} (anulat)`); continue; }
  if (PLACEHOLDER.test(r.artist)) { skipped.push(`${r.artist} (fără artist)`); continue; }
  const stage = stageByName[r.stage];
  if (!stage) throw new Error(`Scenă necunoscută: ${r.stage}`);
  const m = /^Day (\d)/.exec(r.day);
  if (!m) throw new Error(`Zi necunoscută: ${r.day}`);
  const day = Number(m[1]) + 1; // Day 0 → ziua 1
  const confidence = word.endsWith("-actual") ? "high" : word;
  if (!["high", "medium", "low"].includes(confidence)) throw new Error(`Confidence necunoscut: ${word}`);
  const endDate = r.end < r.start ? addDay(r.date) : r.date;
  const id = `d${day}-${stage.id}-${r.start.replace(":", "")}`;
  if (slots.some((s) => s.id === id)) throw new Error(`Id duplicat: ${id}`);
  slots.push({
    id,
    artist: r.artist,
    stageId: stage.id,
    day,
    start: `${r.date}T${r.start}:00${OFFSET}`,
    end: `${endDate}T${r.end}:00${OFFSET}`,
    confidence,
  });
}
slots.sort((a, b) => a.start.localeCompare(b.start) || a.stageId.localeCompare(b.stageId));

// Setlist-urile: artist + ziua din research (Ziua N = „Day N” din CSV = ziua N+1 în aplicație).
const setlists = {};
for (const s of setlistSrc) {
  const day = s.csvDay + 1;
  const hit = slots.filter((x) => x.day === day && x.artist.toLowerCase().startsWith(s.artist.toLowerCase()));
  if (hit.length !== 1) throw new Error(`Setlist ${s.artist} ziua ${day}: ${hit.length} sloturi`);
  setlists[hit[0].id] = s.songs;
}

const festival = {
  id: "bp2026",
  name: `${brand.name} ${brand.edition}`,
  windowStart: "2026-07-08T12:00:00+03:00",
  windowEnd: "2026-07-13T08:00:00+03:00",
  timezoneOffset: OFFSET,
  stages: STAGES,
  dayStartHour: 12,
  dayEndHour: 8,
};

writeFileSync(resolve(root, "data/bp2026-timetable.json"), JSON.stringify({ festival, slots }, null, 1) + "\n");
writeFileSync(resolve(root, "data/setlists.json"), JSON.stringify(setlists, null, 1) + "\n");
console.log(`${slots.length} sloturi, ${Object.keys(setlists).length} setlist-uri. Scoase: ${skipped.join(", ")}`);
