"use client";

// QA pentru cardul „Momentele tale” (design-v2 §6.15). Povestea demo n-are poze, așa că aici scena primește 1–6 poze
// sintetice: gradiente și forme abstracte desenate pe canvas, fără oameni (Art. 9.5), la orice cadru.
//   /qa/moments?frame=100&n=6                  6 poze (aspecte amestecate), cadrul 100
//   &n=5                                       5 poze: a 6-a celulă e placa „Ultima poză”
//   &aspect=portrait|landscape|mixed           aspectul pozelor (implicit amestecat)
//   &ai=1                                      legendă scrisă de AI, cu eticheta AI; &cap=… alt text
//   &times=1                                   orele pozelor (x.photoTimes)
//   &last=0                                    fără x.lastShot (la 5 poze: fără placă)
//   &scene=wristband&big=…&sub=…&badge=…       cardul brățării cu alt slide (cazuri-limită); &badge= gol = fără „Simulat”
// Captura: când pozele sunt gata, <body data-ready="1">.
import { Thumbnail } from "@remotion/player";
import { useEffect, useMemo, useState } from "react";
import { FPS, STORY_H, STORY_W, WrappedComposition } from "@/components/story/remotion/WrappedComposition";
import type { StoryExtras } from "@/components/story/remotion/scenes";
import { personaFromStats } from "@/lib/ai/personas";
import { DEMO } from "@/lib/demo";
import { framesOf } from "@/lib/quizFlow";
import { buildStoryExtras } from "@/lib/storyExtras";
import type { SlideData } from "@/lib/types";

const NO_FACES = { selfieShare: 0, groupShare: 0, facesAvailable: false };
const QA_AI_CAPTION = "Lumini de scenă, nisip în buzunare și refrene strigate până la ultimul rând.";
const QA_TIMES = ["22:25", "23:44", "01:09", "20:41", "21:12", "04:12"];

type Size = { w: number; h: number };
const ASPECTS: Record<string, Size[]> = {
  mixed: [
    { w: 810, h: 1080 }, // 3:4
    { w: 1080, h: 810 }, // 4:3
    { w: 608, h: 1080 }, // 9:16
    { w: 1000, h: 1000 }, // 1:1
    { w: 1080, h: 720 }, // 3:2
    { w: 810, h: 1080 }, // 3:4
  ],
  portrait: Array.from({ length: 6 }, () => ({ w: 810, h: 1080 })),
  landscape: Array.from({ length: 6 }, () => ({ w: 1080, h: 810 })),
};

/** PRNG determinist (mulberry32): aceleași poze la fiecare captură. */
function rng(seed: number) {
  let s = seed;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Paint = (g: CanvasRenderingContext2D, w: number, h: number, r: () => number) => void;
const vgrad = (g: CanvasRenderingContext2D, h: number, stops: [number, string][]) => {
  const l = g.createLinearGradient(0, 0, 0, h);
  for (const [a, c] of stops) l.addColorStop(a, c);
  return l;
};

// Șase „cadre” abstracte de festival: apus pe mare, lumini de scenă, bokeh, plajă ziua, confetti, lasere.
const PAINTS: Paint[] = [
  (g, w, h) => {
    g.fillStyle = vgrad(g, h, [[0, "#2b1456"], [0.45, "#ff5f7e"], [0.62, "#ffb36b"], [0.63, "#1d2f6f"], [1, "#0b1433"]]);
    g.fillRect(0, 0, w, h);
    g.fillStyle = "#ffe2a8";
    g.beginPath();
    g.arc(w * 0.5, h * 0.6, Math.min(w, h) * 0.16, Math.PI, 0);
    g.fill();
    g.fillStyle = "rgba(255, 200, 140, 0.35)";
    for (let k = 0; k < 6; k++) g.fillRect(w * (0.3 + k * 0.02), h * (0.66 + k * 0.045), w * (0.4 - k * 0.04), 6);
  },
  (g, w, h, r) => {
    g.fillStyle = vgrad(g, h, [[0, "#05061a"], [1, "#1a0b2e"]]);
    g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = "lighter";
    const cols = ["rgba(80,200,255,0.30)", "rgba(255,70,200,0.30)", "rgba(140,120,255,0.28)"];
    for (let k = 0; k < 7; k++) {
      const x = w * (0.08 + k * 0.14);
      const spread = w * (0.12 + r() * 0.1);
      const l = g.createLinearGradient(x, 0, x, h);
      l.addColorStop(0, cols[k % 3]);
      l.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = l;
      g.beginPath();
      g.moveTo(x - 6, 0);
      g.lineTo(x + 6, 0);
      g.lineTo(x + spread, h);
      g.lineTo(x - spread, h);
      g.fill();
    }
    g.globalCompositeOperation = "source-over";
  },
  (g, w, h, r) => {
    g.fillStyle = vgrad(g, h, [[0, "#140a2a"], [1, "#3a1440"]]);
    g.fillRect(0, 0, w, h);
    const cols = ["255,170,80", "255,90,160", "250,220,120", "120,180,255"];
    for (let k = 0; k < 46; k++) {
      const x = r() * w;
      const y = r() * h;
      const rad = 20 + r() * 90;
      const c = cols[k % cols.length];
      const rg = g.createRadialGradient(x, y, 0, x, y, rad);
      rg.addColorStop(0, `rgba(${c},0.55)`);
      rg.addColorStop(0.7, `rgba(${c},0.35)`);
      rg.addColorStop(1, `rgba(${c},0)`);
      g.fillStyle = rg;
      g.beginPath();
      g.arc(x, y, rad, 0, Math.PI * 2);
      g.fill();
    }
  },
  (g, w, h) => {
    g.fillStyle = vgrad(g, h, [[0, "#7cc8ff"], [0.48, "#cdeeff"], [0.5, "#1f9bb0"], [0.66, "#58c7c9"], [0.67, "#f2dcae"], [1, "#e7c58c"]]);
    g.fillRect(0, 0, w, h);
    const umb = (x: number, y: number, s: number, c: string) => {
      g.fillStyle = c;
      g.beginPath();
      g.moveTo(x - s, y);
      g.quadraticCurveTo(x, y - s * 0.9, x + s, y);
      g.fill();
      g.fillStyle = "#6b5a44";
      g.fillRect(x - 3, y, 6, s * 1.1);
    };
    umb(w * 0.3, h * 0.74, w * 0.12, "#ff5b6e");
    umb(w * 0.68, h * 0.8, w * 0.1, "#ffd24a");
  },
  (g, w, h, r) => {
    g.fillStyle = vgrad(g, h, [[0, "#ffd6ec"], [1, "#ffb4d8"]]);
    g.fillRect(0, 0, w, h);
    const cols = ["#ee43df", "#3a1260", "#ffffff", "#ff8a00", "#2a7bff", "#d12696"];
    for (let k = 0; k < 150; k++) {
      g.save();
      g.translate(r() * w, r() * h);
      g.rotate(r() * Math.PI);
      g.fillStyle = cols[k % cols.length];
      g.fillRect(-10, -4, 20 + r() * 14, 8);
      g.restore();
    }
  },
  (g, w, h) => {
    g.fillStyle = "#03040c";
    g.fillRect(0, 0, w, h);
    const vx = w * 0.5;
    const vy = h * 0.32;
    g.lineWidth = 3;
    for (let k = 0; k <= 16; k++) {
      g.strokeStyle = k % 2 ? "rgba(90,255,140,0.7)" : "rgba(80,160,255,0.7)";
      g.beginPath();
      g.moveTo(vx, vy);
      g.lineTo((k / 16) * w, h);
      g.stroke();
    }
    g.fillStyle = "rgba(255,255,255,0.85)";
    g.beginPath();
    g.arc(vx, vy, 10, 0, Math.PI * 2);
    g.fill();
  },
];

/** Poza sintetică `k` (JPEG): cadrul abstract plus cifra pozei în centru, ca ordinea să se vadă în capturi. */
function synthPhoto(k: number, size: Size): Promise<Blob | null> {
  const c = document.createElement("canvas");
  c.width = size.w;
  c.height = size.h;
  const g = c.getContext("2d");
  if (!g) return Promise.resolve(null);
  PAINTS[k % PAINTS.length](g, size.w, size.h, rng(7 + k * 101));
  g.font = `900 ${Math.round(Math.min(size.w, size.h) * 0.3)}px system-ui, sans-serif`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.lineWidth = 10;
  g.strokeStyle = "rgba(0,0,0,0.35)";
  g.strokeText(String(k + 1), size.w / 2, size.h / 2);
  g.fillStyle = "rgba(255,255,255,0.85)";
  g.fillText(String(k + 1), size.w / 2, size.h / 2);
  return new Promise((res) => c.toBlob(res, "image/jpeg", 0.88));
}

export default function QaMoments() {
  const [q, setQ] = useState<URLSearchParams | null>(null);
  const [photos, setPhotos] = useState<Blob[] | null>(null);
  const [vw, setVw] = useState(390);
  useEffect(() => {
    setQ(new URLSearchParams(window.location.search)); // eslint-disable-line react-hooks/set-state-in-effect
    const onResize = () => setVw(window.innerWidth);
    onResize();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const n = Math.max(0, Math.min(6, Number(q?.get("n") ?? 6) || 0));
  const aspect = q?.get("aspect") ?? "mixed";
  const wristband = q?.get("scene") === "wristband";
  useEffect(() => {
    if (!q) return;
    let alive = true;
    const sizes = ASPECTS[aspect] ?? ASPECTS.mixed;
    Promise.all(Array.from({ length: wristband ? 0 : n }, (_, k) => synthPhoto(k, sizes[k]))).then((bs) => {
      if (!alive) return;
      setPhotos(bs.filter((b): b is Blob => !!b));
      document.body.dataset.ready = "1";
    });
    return () => {
      alive = false;
    };
  }, [q, n, aspect, wristband]);

  const extras = useMemo<StoryExtras | null>(() => {
    if (!q) return null;
    const st = DEMO.stats;
    const base = buildStoryExtras(st, personaFromStats(st, NO_FACES), DEMO.festivalName);
    const x: StoryExtras = { ...base, demo: true };
    if (q.get("last") === "0") delete x.lastShot;
    if (q.get("times") === "1") x.photoTimes = QA_TIMES.slice(0, n);
    return x;
  }, [q, n]);

  const slide = useMemo<SlideData | null>(() => {
    if (!q || !photos) return null;
    if (wristband)
      return {
        key: "wristband",
        title: "Brățara ta",
        big: q.get("big") ?? "4 intrări",
        sub: q.get("sub") ?? "4 reîncărcări. Cel mai mult ai dat pe mâncare.",
        badge: q.has("badge") ? q.get("badge") || undefined : "date demo",
      };
    const ai = q.get("ai") === "1";
    return { key: "moments", title: "Momentele tale", big: "", sub: ai ? (q.get("cap") ?? QA_AI_CAPTION) : undefined, aiNote: ai || undefined, photos };
  }, [q, photos, wristband]);

  if (!q || !slide || !extras) return null;
  const frames = framesOf(slide.key);
  const frame = Math.max(0, Math.min(frames - 1, Number(q.get("frame") ?? 100) || 0));
  const width = Math.min(vw, (window.innerHeight * STORY_W) / STORY_H);
  return (
    <main className="flex min-h-dvh items-center justify-center bg-black">
      <Thumbnail
        component={WrappedComposition}
        inputProps={{ slides: [slide], extras }}
        compositionWidth={STORY_W}
        compositionHeight={STORY_H}
        durationInFrames={frames}
        fps={FPS}
        frameToDisplay={frame}
        style={{ width, height: (width * STORY_H) / STORY_W, display: "block" }}
      />
    </main>
  );
}
