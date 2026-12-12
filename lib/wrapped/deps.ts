// Dependențele reale ale fluxului: Task 3 și 6 (laptopul 2) + semnale și clipuri (laptopul 1).
import { analyzeVideoMosh } from "@/lib/media/videoMosh";
import { computeSignals, faceDetectorWithin } from "@/lib/media/signals";
import { readCapturedAt } from "@/lib/media/readTime";
import { guessSongAt } from "@/lib/mosh/song";
import { buildWrappedStats } from "@/lib/stats";
import { inWindow, matchMedia } from "@/lib/timetable";
import type { PipelineDeps } from "@/lib/wrapped/flow";

export const realDeps: PipelineDeps = {
  readCapturedAt,
  inWindow,
  matchMedia,
  buildWrappedStats,
  computeSignals,
  prepareSignals: () => faceDetectorWithin(), // W2: detectorul nu mai mănâncă bugetul de 5 s al semnalelor
  analyzeVideoMosh: (m, signal) => analyzeVideoMosh(m, guessSongAt, signal),
};
