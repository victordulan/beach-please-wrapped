// Pachetul de poze demo pentru telefonul A (#27): pozele noastre (fără oameni) primesc orele din
// data/demo-pack-plan.json, pe sloturi reale din program, ca Wrapped-ul live să dea un rezultat știut dinainte.
//
// Rulare: node scripts/make-demo-pack.mjs <folder-intrare> [folder-ieșire = demo-pack/out]
// Cere macOS (`sips`) și exiftool (`brew install exiftool`).
//
// - pozele (HEIC/JPG/PNG) → JPEG, latura maximă 2048 px (memorie mică pe iPhone);
// - EXIF: DateTimeOriginal, CreateDate, ModifyDate + OffsetTime*=+03:00; GPS-ul și restul metadatelor de loc se șterg;
// - clipurile (MOV/MP4): QuickTime CreateDate (UTC, cum cere formatul) + Keys:CreationDate cu +03:00
//   și data fișierului (`touch`), pentru că pe iPhone, la clipuri, contează și lastModified;
// - manifest.json cu ce oră a primit fiecare fișier.
// Apoi: AirDrop pe telefonul A (păstrează EXIF-ul) și verificați în Photos că apar în iulie 2026.

import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { planShots } from "./demo-pack-plan.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const [inDir, outArg] = process.argv.slice(2);
if (!inDir) {
  console.error("Folosire: node scripts/make-demo-pack.mjs <folder-intrare> [folder-ieșire]");
  process.exit(1);
}
const outDir = resolve(outArg ?? join(root, "demo-pack", "out"));
const plan = JSON.parse(readFileSync(join(root, "data/demo-pack-plan.json"), "utf8"));

const PHOTO = /\.(heic|heif|jpe?g|png)$/i;
const VIDEO = /\.(mov|mp4|m4v)$/i;
const all = readdirSync(inDir).filter((f) => !f.startsWith(".")).sort();
const photos = all.filter((f) => PHOTO.test(f));
const videos = all.filter((f) => VIDEO.test(f));
console.log(`${photos.length} poze, ${videos.length} clipuri în ${inDir}`);

const shots = planShots(plan, photos.length, videos.length);
const photoShots = shots.filter((s) => s.kind === "photo");
const videoShots = shots.filter((s) => s.kind === "video");

rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });

const run = (cmd, args) => execFileSync(cmd, args, { stdio: ["ignore", "pipe", "pipe"] }).toString();
// "2026-07-11T01:22:00+03:00" → "2026:07:11 01:22:00"
const exifDate = (at) => at.slice(0, 19).replace("T", " ").replace(/-/g, ":");
// pentru `touch -t`: ora locală a festivalului, scrisă în fusul laptopului
const touchStamp = (at) => {
  const d = new Date(at);
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}${p(d.getHours())}${p(d.getMinutes())}.00`;
};

const manifest = [];
photos.forEach((f, k) => {
  const s = photoShots[k];
  const out = join(outDir, `BP26_${String(k + 1).padStart(3, "0")}.jpg`);
  run("sips", ["-s", "format", "jpeg", "-s", "formatOptions", "85", "-Z", "2048", join(inDir, f), "--out", out]);
  const d = exifDate(s.at);
  run("exiftool", [
    "-overwrite_original",
    "-gps:all=",
    "-xmp:geotag=",
    `-DateTimeOriginal=${d}`,
    `-CreateDate=${d}`,
    `-ModifyDate=${d}`,
    `-OffsetTimeOriginal=${plan.offset}`,
    `-OffsetTimeDigitized=${plan.offset}`,
    `-OffsetTime=${plan.offset}`,
    out,
  ]);
  run("touch", ["-t", touchStamp(s.at), out]);
  manifest.push({ from: f, to: basename(out), at: s.at, slot: s.slot });
});

videos.forEach((f, k) => {
  const s = videoShots[k];
  const out = join(outDir, `BP26_V${String(k + 1).padStart(2, "0")}${extname(f).toLowerCase()}`);
  copyFileSync(join(inDir, f), out);
  const d = exifDate(s.at);
  run("exiftool", [
    "-overwrite_original",
    "-api",
    "QuickTimeUTC=1",
    "-gps:all=",
    "-Keys:GPSCoordinates=",
    "-UserData:GPSCoordinates=",
    `-QuickTime:CreateDate=${d}${plan.offset}`,
    `-QuickTime:ModifyDate=${d}${plan.offset}`,
    `-QuickTime:TrackCreateDate=${d}${plan.offset}`,
    `-QuickTime:MediaCreateDate=${d}${plan.offset}`,
    `-Keys:CreationDate=${d}${plan.offset}`,
    out,
  ]);
  run("touch", ["-t", touchStamp(s.at), out]);
  manifest.push({ from: f, to: basename(out), at: s.at, slot: s.slot });
});

writeFileSync(join(outDir, "manifest.json"), JSON.stringify(manifest, null, 1) + "\n");
console.log(`✓ ${manifest.length} fișiere în ${outDir}`);
console.log("Verificare: npx vitest run tests/demo-pack.test.ts (citește EXIF-ul din folder)");
