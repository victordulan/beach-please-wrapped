"use client";

// „Am ghicit bine?”: seturile găsite (bifate) + adaugi din lineup ce lipsește (Task 4 Step 1 și 3),
// brățara (Task 9 Step 2) și acordul pentru poze la AI (Art. 9.5, doar cu flag).
import { useState } from "react";
import ConsentAI from "@/components/ConsentAI";
import LineupPicker from "@/components/LineupPicker";
import { BottomBar, Check, Eyebrow, haptic, PrimaryButton, Screen, Title } from "@/components/wrapped/ui";
import WristbandConnect from "@/components/wrapped/WristbandConnect";
import { localHHMM, stageById } from "@/lib/festival";
import type { SetMatch, SetSlot } from "@/lib/types";
import type { Wristband } from "@/lib/wristband";

/** Ce a ales omul pe ecranul ăsta. Îl ține pagina, ca o eroare la generare să nu șteargă alegerile. */
export type ConfirmDraft = { removed: string[]; added: SetSlot[]; consent: boolean; wristband: Wristband | null };
export const EMPTY_DRAFT: ConfirmDraft = { removed: [], added: [], consent: false, wristband: null };

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export default function ConfirmScreen({
  matches,
  inWindowCount,
  totalCount,
  windowLabel,
  showConsent,
  initial = EMPTY_DRAFT,
  error,
  onDone,
  onBack,
}: {
  matches: SetMatch[];
  inWindowCount: number;
  totalCount: number;
  windowLabel: string;
  showConsent: boolean;
  initial?: ConfirmDraft;
  error?: string;
  onDone: (d: ConfirmDraft) => void;
  onBack: () => void;
}) {
  const [removed, setRemoved] = useState<Set<string>>(() => new Set(initial.removed));
  const [added, setAdded] = useState<SetSlot[]>(initial.added);
  const [lineup, setLineup] = useState(matches.length === 0 || initial.added.length > 0);
  const [consent, setConsent] = useState(initial.consent);
  const [wristband, setWristband] = useState<Wristband | null>(initial.wristband);

  const toggleMatch = (id: string) => {
    haptic();
    setRemoved((r) => {
      const n = new Set(r);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  };
  const matchIds = new Set(matches.map((m) => m.slotId));
  const selected = new Set([...matches.filter((m) => !removed.has(m.slotId)).map((m) => m.slotId), ...added.map((s) => s.id)]);
  const toggleSlot = (s: SetSlot) => {
    if (matchIds.has(s.id)) return toggleMatch(s.id);
    haptic();
    setAdded((a) => (a.some((x) => x.id === s.id) ? a.filter((x) => x.id !== s.id) : [...a, s]));
  };
  const count = selected.size;
  const canGo = count > 0 || inWindowCount > 0;

  return (
    <Screen className="pb-44">
      {/* antet: unde sunt și cum ies (wayfinding) */}
      <header className="material sticky top-0 z-20 flex items-center justify-between border-b border-white/10 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3">
        <button onClick={onBack} className="press -ml-1 rounded-full px-2 py-1 text-[15px] text-white/80">
          ‹ Alte poze
        </button>
        <span className="rounded-full bg-white/10 px-3 py-1 text-sm font-semibold tabular-nums">
          {plural(count, "set ales", "seturi alese")}
        </span>
      </header>

      <div className="space-y-6 px-5 pt-6">
        {error && (
          <p role="alert" className="rise rounded-2xl bg-[#D12696]/25 p-4 text-[15px] ring-1 ring-[#FD7FD2]/50">
            {error}
          </p>
        )}

        {totalCount === 0 ? (
          <div className="rise space-y-3">
            <Title>La ce concerte ai fost?</Title>
            <p className="text-[17px] leading-relaxed text-white/75">Alege din lineup și îți facem Wrapped-ul din ele.</p>
          </div>
        ) : inWindowCount === 0 ? (
          <div className="rise space-y-3">
            <Title>N-am găsit poze din {windowLabel}.</Title>
            <p className="text-[17px] leading-relaxed text-white/75">
              Am citit {plural(totalCount, "fișier", "fișiere")}, dar niciunul nu e de la festival. Alege din lineup la ce
              concerte ai fost și îți facem Wrapped-ul din ele.
            </p>
          </div>
        ) : (
          <div className="rise space-y-3">
            <Title>Am ghicit bine?</Title>
            <p className="text-[17px] leading-relaxed text-white/75">
              {matches.length
                ? `Din ${inWindowCount} poze și clipuri de la festival, te-am văzut la ${plural(matches.length, "set", "seturi")}. Atinge ce nu e corect.`
                : `Am găsit ${inWindowCount} poze de la festival, dar între seturi. Adaugă din lineup la ce concerte ai fost.`}
            </p>
          </div>
        )}

        {matches.length > 0 && (
          <section className="space-y-2">
            {matches.map((m, i) => {
              const on = !removed.has(m.slotId);
              return (
                <button
                  key={m.slotId}
                  onClick={() => toggleMatch(m.slotId)}
                  aria-pressed={on}
                  style={{ animationDelay: `${Math.min(i, 8) * 35}ms` }}
                  className={`press rise flex w-full items-center gap-3 rounded-3xl p-4 text-left ${
                    on ? "bg-[#0B1B45]" : "bg-[#0B1B45]/40"
                  }`}
                >
                  <span className={`min-w-0 flex-1 transition-opacity duration-200 ${on ? "" : "opacity-45"}`}>
                    <span
                      className="block truncate text-2xl leading-tight font-black uppercase"
                      style={{ fontFamily: "var(--font-display)", fontStretch: "75%", fontVariationSettings: '"wdth" 75' }}
                    >
                      {m.artist}
                    </span>
                    <span className="text-sm text-[#A9A6C0] tabular-nums">
                      Ziua {m.day} · {localHHMM(m.firstAt)} · {stageById(m.stageId)?.name ?? m.stageId} ·{" "}
                      {plural(m.mediaIds.length, "poză", "poze")}
                    </span>
                  </span>
                  <Check on={on} />
                </button>
              );
            })}
          </section>
        )}

        <section className="space-y-3">
          {matches.length > 0 && <Eyebrow>{lineup ? "Adaugă din lineup" : "Lipsește ceva?"}</Eyebrow>}
          {lineup ? (
            <div className="rise">
              <LineupPicker selected={selected} onToggle={toggleSlot} />
            </div>
          ) : (
            <button
              onClick={() => {
                haptic();
                setLineup(true);
              }}
              className="press w-full rounded-3xl border-2 border-dashed border-white/20 p-4 font-bold text-white/80"
            >
              + Adaugă un set din lineup
            </button>
          )}
        </section>

        <section className="space-y-3">
          <Eyebrow>Extra</Eyebrow>
          <WristbandConnect value={wristband} onChange={setWristband} />
          {showConsent && inWindowCount > 0 && <ConsentAI checked={consent} onChange={setConsent} />}
        </section>
      </div>

      <BottomBar>
        <PrimaryButton
          disabled={!canGo}
          onClick={() => {
            haptic("success");
            onDone({ removed: [...removed], added, consent, wristband });
          }}
        >
          {canGo ? "Fă-mi Wrapped-ul" : "Alege cel puțin un set"}
        </PrimaryButton>
        <p className="mt-2 text-center text-xs text-white/50">
          {count > 0 ? plural(count, "set", "seturi") : "Fără seturi"}
          {wristband ? " · cu brățara" : ""} · totul se calculează pe telefonul tău
        </p>
      </BottomBar>
    </Screen>
  );
}
