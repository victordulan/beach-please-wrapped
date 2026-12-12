"use client";

// „Am ghicit bine?”: seturile găsite (bifate) + adaugi din lineup ce lipsește (Task 4 Step 1 și 3).
import { useState } from "react";
import ConsentAI from "@/components/ConsentAI";
import LineupPicker from "@/components/LineupPicker";
import { localHHMM, stageById } from "@/lib/festival";
import type { SetMatch, SetSlot } from "@/lib/types";

export default function ConfirmScreen({
  matches,
  inWindowCount,
  totalCount,
  windowLabel,
  showConsent,
  onDone,
  onBack,
}: {
  matches: SetMatch[];
  inWindowCount: number;
  totalCount: number;
  windowLabel: string;
  showConsent: boolean;
  onDone: (removed: Set<string>, added: SetSlot[], consent: boolean) => void;
  onBack: () => void;
}) {
  const [removed, setRemoved] = useState<Set<string>>(new Set());
  const [added, setAdded] = useState<SetSlot[]>([]);
  const [lineup, setLineup] = useState(matches.length === 0);
  const [consent, setConsent] = useState(false);

  const toggleMatch = (id: string) =>
    setRemoved((r) => {
      const n = new Set(r);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const matchIds = new Set(matches.map((m) => m.slotId));
  const selected = new Set([...matches.filter((m) => !removed.has(m.slotId)).map((m) => m.slotId), ...added.map((s) => s.id)]);
  const toggleSlot = (s: SetSlot) => {
    if (matchIds.has(s.id)) return toggleMatch(s.id);
    setAdded((a) => (a.some((x) => x.id === s.id) ? a.filter((x) => x.id !== s.id) : [...a, s]));
  };
  const count = selected.size;

  return (
    <main className="min-h-dvh space-y-6 bg-black p-6 pb-40 text-white">
      <button onClick={onBack} className="text-sm text-zinc-400">
        ← Alege alte poze
      </button>

      {totalCount === 0 ? (
        <div className="space-y-2">
          <h1 className="text-4xl font-black leading-tight">La ce concerte ai fost?</h1>
          <p className="text-zinc-300">Alege din lineup și îți facem Wrapped-ul din ele.</p>
        </div>
      ) : inWindowCount === 0 ? (
        <div className="space-y-2">
          <h1 className="text-4xl font-black leading-tight">N-am găsit poze din {windowLabel}.</h1>
          <p className="text-zinc-300">
            Am citit {totalCount} {totalCount === 1 ? "fișier" : "fișiere"}, dar niciunul nu e de la festival. Nicio grijă:
            alege din lineup la ce concerte ai fost și îți facem Wrapped-ul din ele.
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          <h1 className="text-4xl font-black leading-tight">Am ghicit bine?</h1>
          <p className="text-zinc-300">
            {matches.length
              ? `Din ${inWindowCount} poze și clipuri de la festival, te-am văzut la ${matches.length} ${matches.length === 1 ? "set" : "seturi"}. Debifează ce nu e corect.`
              : `Am găsit ${inWindowCount} poze de la festival, dar între seturi. Adaugă din lineup la ce concerte ai fost.`}
          </p>
        </div>
      )}

      {matches.length > 0 && (
        <div className="space-y-2">
          {matches.map((m) => {
            const on = !removed.has(m.slotId);
            return (
              <button
                key={m.slotId}
                onClick={() => toggleMatch(m.slotId)}
                className={`flex w-full items-center justify-between rounded-2xl p-4 text-left transition ${
                  on ? "bg-zinc-900" : "bg-zinc-950 opacity-40"
                }`}
              >
                <span>
                  <span className="block text-xl font-black">{m.artist}</span>
                  <span className="text-sm text-zinc-400">
                    Ziua {m.day} · {localHHMM(m.firstAt)} · {stageById(m.stageId)?.name ?? m.stageId} · {m.mediaIds.length}{" "}
                    {m.mediaIds.length === 1 ? "poză" : "poze"}
                  </span>
                </span>
                <span
                  className={`flex h-8 w-8 items-center justify-center rounded-full text-lg font-black ${
                    on ? "bg-fuchsia-600" : "border-2 border-zinc-600"
                  }`}
                >
                  {on ? "✓" : ""}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {lineup ? (
        <LineupPicker selected={selected} onToggle={toggleSlot} />
      ) : (
        <button onClick={() => setLineup(true)} className="w-full rounded-2xl border-2 border-dashed border-zinc-700 p-4 font-bold text-zinc-300">
          + Adaugă un set din lineup
        </button>
      )}

      {showConsent && inWindowCount > 0 && <ConsentAI checked={consent} onChange={setConsent} />}

      <div className="fixed inset-x-0 bottom-0 bg-gradient-to-t from-black via-black to-transparent p-6 pt-10">
        <button
          disabled={count === 0 && inWindowCount === 0}
          onClick={() => onDone(removed, added, consent)}
          className="w-full rounded-2xl bg-gradient-to-r from-fuchsia-600 to-orange-500 p-5 text-2xl font-black disabled:opacity-40"
        >
          {count === 0 && inWindowCount === 0 ? "Alege cel puțin un set" : "Fă-mi Wrapped-ul"}
        </button>
      </div>
    </main>
  );
}
