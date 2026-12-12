import type { MoshPeak } from "@/lib/types";

const KEY = "bpw.moshPeaks";

type Stored = Omit<MoshPeak, "at"> & { at: string };

export function loadMoshPeaks(): MoshPeak[] {
  if (typeof localStorage === "undefined") return [];
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "[]") as Stored[];
    return raw.map((p) => ({ ...p, at: new Date(p.at) }));
  } catch {
    return [];
  }
}

export function saveMoshPeak(p: MoshPeak): void {
  if (typeof localStorage === "undefined") return;
  const all = loadMoshPeaks();
  all.push(p);
  const stored: Stored[] = all.map((x) => ({ ...x, at: x.at.toISOString() }));
  localStorage.setItem(KEY, JSON.stringify(stored));
}
