"use client";

// Căutare în lineup, grupat pe zile (Task 4 Step 1). Numele vin doar din data/ (Art. 9.1).
import { useMemo, useState } from "react";
import { Check } from "@/components/wrapped/ui";
import { stageById } from "@/lib/festival";
import { SLOTS } from "@/lib/timetable";
import type { SetSlot } from "@/lib/types";

const hhmm = (iso: string) => iso.slice(11, 16);
// litere mici, fără diacritice, apoi doar [a-z0-9]: „a b c”, „abc” și „a.b.c.” găsesc „A.B.C. Crew”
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
      {/* ca un program de festival: ora mare în stânga, artistul și scena, bifa în dreapta; un bloc per zi */}
      {byDay.map(([day, slots]) => (
        <section key={day} className="space-y-2">
          <h3 className="label">Ziua {day}</h3>
          <div className="edge divide-y divide-white/[0.09] overflow-hidden rounded-[20px] bg-[#0B1B45]">
            {slots.map((s) => {
              const on = selected.has(s.id);
              return (
                <button
                  key={s.id}
                  onClick={() => onToggle(s)}
                  aria-pressed={on}
                  className="press flex min-h-[60px] w-full items-center gap-3.5 px-4 py-2.5 text-left [contain-intrinsic-size:auto_60px] [content-visibility:auto] active:bg-white/[0.04]"
                >
                  <span
                    className={`w-[52px] shrink-0 text-[22px] leading-none font-black tabular-nums ${on ? "text-[#FD7FD2]" : "text-white/48"}`}
                    style={{ fontFamily: "var(--font-display)", fontStretch: "62%", fontVariationSettings: '"wdth" 62' }}
                  >
                    {hhmm(s.start)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[16px] leading-tight font-semibold break-words text-white">{s.artist}</span>
                    <span className="block text-[13px] text-white/48">{stageById(s.stageId)?.name ?? s.stageId}</span>
                  </span>
                  <Check on={on} />
                </button>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
