// Vârfurile de mosh salvate pe telefon (intră în Wrapped, slide-ul 4).

import type { MoshPeak } from "@/lib/types";

export const MOSH_PEAKS_KEY = "bpw.moshPeaks";
const MAX_PEAKS = 50;

type StoredPeak = Omit<MoshPeak, "at"> & { at: string };

function storage(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

export function loadMoshPeaks(): MoshPeak[] {
  const s = storage();
  if (!s) return [];
  try {
    const raw = JSON.parse(s.getItem(MOSH_PEAKS_KEY) ?? "[]") as StoredPeak[];
    if (!Array.isArray(raw)) return [];
    return raw
      .map((p) => ({ ...p, at: new Date(p.at) }))
      .filter((p) => typeof p.score === "number" && !Number.isNaN(p.at.getTime()));
  } catch {
    return [];
  }
}

export function saveMoshPeak(p: MoshPeak): void {
  const s = storage();
  if (!s) return;
  const all = [...loadMoshPeaks(), p].slice(-MAX_PEAKS);
  const out: StoredPeak[] = all.map((x) => ({ ...x, at: x.at.toISOString() }));
  try {
    s.setItem(MOSH_PEAKS_KEY, JSON.stringify(out));
  } catch {
    // stocare plină sau mod privat: vârful se pierde, Mosh Mode merge mai departe
  }
}
