"use client";

// Căutare în lineup, grupat pe zile (Task 4 Step 1). Numele vin doar din data/ (Art. 9.1).
import { useMemo, useState } from "react";
import { stageById } from "@/lib/festival";
import { SLOTS } from "@/lib/timetable";
import type { SetSlot } from "@/lib/types";

const hhmm = (iso: string) => iso.slice(11, 16);
const fold = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");

export default function LineupPicker({
  selected,
  onToggle,
}: {
  selected: Set<string>;
  onToggle: (slot: SetSlot) => void;
}) {
  const [q, setQ] = useState("");
  const byDay = useMemo(() => {
    const f = fold(q.trim());
    const hits = SLOTS.filter((s) => !f || fold(s.artist).includes(f)).sort((a, b) => a.start.localeCompare(b.start));
    const m = new Map<number, SetSlot[]>();
    for (const s of hits) m.set(s.day, [...(m.get(s.day) ?? []), s]);
    return [...m.entries()].sort((a, b) => a[0] - b[0]);
  }, [q]);

  return (
    <div className="space-y-4">
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Caută un artist…"
        className="w-full rounded-2xl bg-zinc-900 p-4 text-lg outline-none ring-fuchsia-500 focus:ring-2"
      />
      {byDay.length === 0 && <p className="text-zinc-500">Niciun artist găsit.</p>}
      {byDay.map(([day, slots]) => (
        <div key={day} className="space-y-2">
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-zinc-400">Ziua {day}</p>
          <div className="flex flex-wrap gap-2">
            {slots.map((s) => {
              const on = selected.has(s.id);
              return (
                <button
                  key={s.id}
                  onClick={() => onToggle(s)}
                  className={`rounded-full px-4 py-2 text-left text-sm font-bold transition ${
                    on ? "bg-fuchsia-600 text-white" : "bg-zinc-900 text-zinc-200"
                  }`}
                >
                  {on ? "✓ " : ""}
                  {s.artist}
                  <span className="ml-2 font-normal opacity-60">
                    {hhmm(s.start)} · {stageById(s.stageId)?.name ?? s.stageId}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
