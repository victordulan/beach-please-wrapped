"use client";

// Căutare în lineup, grupat pe zile (Task 4 Step 1). Numele vin doar din data/ (Art. 9.1).
import { useMemo, useState } from "react";
import { stageById } from "@/lib/festival";
import { SLOTS } from "@/lib/timetable";
import type { SetSlot } from "@/lib/types";

const hhmm = (iso: string) => iso.slice(11, 16);
// litere mici, fără diacritice, apoi doar [a-z0-9]: „bug mafia”, „bugmafia” și „b.u.g.” găsesc „B.U.G. Mafia”
const fold = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]/g, "");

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
        type="search"
        enterKeyHint="search"
        autoCorrect="off"
        placeholder="Caută un artist…"
        className="field"
      />
      {byDay.length === 0 && <p className="text-[15px] text-white/65">Niciun artist găsit.</p>}
      {byDay.map(([day, slots]) => (
        <div key={day} className="space-y-2.5">
          <p className="label">Ziua {day}</p>
          <div className="flex flex-wrap gap-2">
            {slots.map((s) => {
              const on = selected.has(s.id);
              return (
                <button
                  key={s.id}
                  onClick={() => onToggle(s)}
                  aria-pressed={on}
                  className={`press min-h-11 rounded-full px-4 py-2.5 text-left text-[15px] leading-tight font-bold ${
                    on ? "bg-[#73F94C] text-[#001030]" : "edge-2 bg-[#0B1B45] text-white"
                  }`}
                >
                  {on ? "✓ " : ""}
                  {s.artist}
                  <span className="ml-2 font-normal tabular-nums opacity-65">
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
