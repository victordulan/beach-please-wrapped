"use client";

// „Am ghicit bine?”: seturile găsite (bifate) + adaugi din lineup ce lipsește (Task 4 Step 1 și 3),
// brățara (Task 9 Step 2) și acordul pentru poze la AI (Art. 9.5, doar cu flag).
import { useState } from "react";
import ConsentAI from "@/components/ConsentAI";
import LineupPicker from "@/components/LineupPicker";
import {
  BottomBar,
  Check,
  displayFont,
  ErrorDot,
  Eyebrow,
  haptic,
  PrimaryButton,
  Screen,
  SecondaryButton,
  Title,
} from "@/components/wrapped/ui";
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
    <Screen className="pb-[calc(12rem+env(safe-area-inset-bottom))]">
      {/* antet: unde sunt și cum ies (wayfinding) */}
      <header className="material sticky top-0 z-20 flex items-center justify-between border-b border-white/[0.09] px-3 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2">
        <button onClick={onBack} className="press flex min-h-11 items-center rounded-full px-2 text-[15px] font-semibold text-white/65">
          {totalCount === 0 ? "‹ Înapoi" : "‹ Alte poze"}
        </button>
        <span className="edge inline-flex h-8 items-center rounded-full bg-white/[0.08] px-3 text-[11px] font-extrabold tracking-[0.08em] text-white/80 uppercase tabular-nums">
          {plural(count, "set ales", "seturi alese")}
        </span>
      </header>

      <div className="space-y-8 px-5 pt-6">
        {error && (
          <p role="alert" className="rise edge flex gap-3 rounded-[20px] bg-[#0B1B45] p-4 text-[15px] leading-snug">
            <ErrorDot />
            <span>{error}</span>
          </p>
        )}

        {totalCount === 0 ? (
          <div className="rise space-y-4">
            <Title>La ce concerte ai fost?</Title>
            <p className="text-[17px] leading-[1.4] tracking-[-0.01em] text-pretty text-white/65">Alege din lineup și îți facem Wrapped-ul din ele.</p>
          </div>
        ) : inWindowCount === 0 ? (
          <div className="rise space-y-4">
            <Title>N-am găsit poze din {windowLabel}.</Title>
            <p className="text-[17px] leading-[1.4] tracking-[-0.01em] text-pretty text-white/65">
              Am citit {plural(totalCount, "fișier", "fișiere")}, dar niciunul nu e de la festival. Alege din lineup la ce
              concerte ai fost și îți facem Wrapped-ul din ele.
            </p>
          </div>
        ) : (
          <div className="rise space-y-4">
            <Title>Am ghicit bine?</Title>
            <p className="text-[17px] leading-[1.4] tracking-[-0.01em] text-pretty text-white/65">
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
                  className={`press rise flex min-h-[72px] w-full items-center gap-3 rounded-[20px] px-4 py-3.5 text-left ${
                    on ? "edge-2 bg-[#0B1B45]" : "edge bg-[#0B1B45]/40"
                  }`}
                >
                  <span className={`ease-ui min-w-0 flex-1 transition-opacity ${on ? "" : "opacity-45"}`}>
                    <span className="block truncate text-[26px] leading-[0.95] font-black uppercase" style={displayFont()}>
                      {m.artist}
                    </span>
                    <span className="mt-1 block text-[14px] text-white/65 tabular-nums">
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
            <SecondaryButton
              onClick={() => {
                haptic();
                setLineup(true);
              }}
            >
              + Adaugă un set din lineup
            </SecondaryButton>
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
        <p className="mt-2.5 text-center text-[13px] text-balance text-white/48">
          {count > 0 ? plural(count, "set", "seturi") : "Fără seturi"}
          {wristband ? " · cu brățara" : ""} ·{" "}
          {consent
            ? "la AI pleacă statistici și cel mult 24 de poze micșorate, cu fețele blurate"
            : "pozele rămân pe telefon; la AI pleacă doar statistici"}
        </p>
      </BottomBar>
    </Screen>
  );
}
