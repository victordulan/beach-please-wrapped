"use client";

// „Am ghicit bine?”: seturile găsite (bifate) + adaugi din lineup ce lipsește (Task 4 Step 1 și 3),
// brățara (Task 9 Step 2) și acordul pentru poze la AI (Art. 9.5, doar cu flag).
// Concertul e o estimare din ora pozelor: la seturile cu poze făcute când cânta și altă scenă arătăm alternativa
// („sau X pe Scena?”), iar un tap mută acolo pozele din timpul ei (lib/wrapped/flow.ts → applySwaps).
import { useMemo, useState } from "react";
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
import { plural } from "@/lib/crew";
import { localHHMM, stageById } from "@/lib/festival";
import { ambiguousMediaCount, type SetAlternative, setAlternatives } from "@/lib/timetable";
import type { SetMatch, SetSlot } from "@/lib/types";
import { applyEdits, type SetSwaps } from "@/lib/wrapped/flow";
import type { Wristband } from "@/lib/wristband";

/** Ce a ales omul pe ecranul ăsta. Îl ține pagina, ca o eroare la generare să nu șteargă alegerile. */
export type ConfirmDraft = {
  removed: string[];
  added: SetSlot[];
  consent: boolean;
  wristband: Wristband | null;
  /** slotId găsit de noi → setul de pe altă scenă ales de om („sau X pe Scena?”). Lipsă = nicio schimbare. */
  swaps?: SetSwaps;
};
export const EMPTY_DRAFT: ConfirmDraft = { removed: [], added: [], consent: false, wristband: null, swaps: {} };

type TimedMedia = { id: string; capturedAt: Date | null; kind?: "photo" | "video" };
const stageName = (id: string) => stageById(id)?.name ?? id;

export default function ConfirmScreen({
  matches,
  media = [],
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
  /** Pozele din fereastra festivalului (id + ora): alternativele de scenă și mutarea pozelor. */
  media?: TimedMedia[];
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
  const [swaps, setSwaps] = useState<SetSwaps>(initial.swaps ?? {});

  // ce mai cânta pe alte scene la ora pozelor fiecărui set; câte poze cad pe ore cu mai multe scene
  const alternatives = useMemo(() => new Map(matches.map((m) => [m.slotId, setAlternatives(m, media)])), [matches, media]);
  const ambiguous = useMemo(() => ambiguousMediaCount(media), [media]);
  const timeOf = useMemo(() => new Map(media.map((m) => [m.id, m.capturedAt])), [media]);
  const hasVideo = media.some((m) => m.kind === "video");

  const chooseStage = (from: SetMatch, to: SetSlot | null) => {
    haptic();
    setSwaps((sw) => {
      const n = { ...sw };
      if (!to || to.id === from.slotId) delete n[from.slotId];
      else n[from.slotId] = to;
      return n;
    });
  };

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
  // exact ce primește Wrapped-ul (aceeași funcție ca la „Fă-mi Wrapped-ul”), ca numărul de sus să nu mintă
  const view = applyEdits(matches, removed, added, swaps, media);
  const selected = new Set(view.map((m) => m.slotId));
  const toggleSlot = (s: SetSlot) => {
    if (matchIds.has(s.id)) return toggleMatch(s.id);
    haptic();
    if (!added.some((x) => x.id === s.id)) {
      // setul vine dintr-o schimbare de scenă: debifat în lineup = înapoi la setul găsit de noi
      const from = Object.keys(swaps).filter((k) => swaps[k].id === s.id && !removed.has(k));
      if (from.length) {
        setSwaps((sw) => Object.fromEntries(Object.entries(sw).filter(([k]) => !from.includes(k))));
        return;
      }
    }
    setAdded((a) => (a.some((x) => x.id === s.id) ? a.filter((x) => x.id !== s.id) : [...a, s]));
  };
  const count = view.length;
  const canGo = count > 0 || inWindowCount > 0;

  return (
    <Screen className="pb-[calc(12rem+env(safe-area-inset-bottom))]">
      {/* antet: unde sunt și cum ies (wayfinding) */}
      <header className="material sticky top-0 z-20 flex items-center justify-between border-b border-white/[0.09] px-3 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2">
        <button onClick={onBack} className="press flex min-h-11 items-center rounded-full px-2 text-[15px] font-semibold text-white/65">
          {totalCount === 0 ? "‹ Înapoi" : "‹ Alte poze"}
        </button>
        <span className="edge inline-flex h-8 items-center rounded-full bg-white/[0.08] px-3 text-[13px] font-semibold text-white/80 tabular-nums">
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
                ? `Din ${plural(inWindowCount, "poză sau clip", "poze și clipuri")} de la festival, după ora lor, te-am pus la ${plural(matches.length, "set", "seturi")}. Atinge ce nu e corect.`
                : `Am găsit ${plural(inWindowCount, "poză", "poze")} de la festival, dar între seturi. Adaugă din lineup la ce concerte ai fost.`}
            </p>
            {matches.length > 0 && ambiguous > 0 && (
              <p className="edge flex gap-3 rounded-[16px] bg-white/[0.05] px-4 py-3 text-[15px] leading-snug text-pretty text-white/80" data-ambiguous={ambiguous}>
                <span aria-hidden className="mt-[0.45em] h-2 w-2 shrink-0 rounded-full bg-white/60" />
                <span>
                  {ambiguous} din {plural(inWindowCount, hasVideo ? "poză sau clip" : "poză", hasVideo ? "poze și clipuri" : "poze")}{" "}
                  {ambiguous === 1 ? "cade" : "cad"} pe ore cu mai multe scene. Am ales scena mai mare; verifică mai jos.
                </span>
              </p>
            )}
          </div>
        )}

        {matches.length > 0 && (
          // o singură listă cu rânduri despărțite de hairline (nu un teanc de carduri identice)
          <section className="rise edge divide-y divide-white/[0.09] overflow-hidden rounded-[20px] bg-[#0B1B45]">
            {matches.map((m) => {
              const on = !removed.has(m.slotId);
              const alts = alternatives.get(m.slotId) ?? [];
              const to = swaps[m.slotId];
              const moved = to ? alts.find((a) => a.slot.id === to.id) : undefined;
              const swapped = !!(to && moved);
              // ce arată rândul: setul ales (cu pozele mutate) sau cel găsit de noi
              const shown = swapped
                ? { artist: to.artist, stageId: to.stageId, day: to.day, at: firstTime(moved!, timeOf) ?? new Date(to.start), photos: moved!.mediaIds.length }
                : { artist: m.artist, stageId: m.stageId, day: m.day, at: m.firstAt, photos: m.mediaIds.length };
              const rest = swapped ? m.mediaIds.length - moved!.mediaIds.length : 0;
              // variantele: celelalte scene (și setul găsit de noi, după o schimbare), cel mult 2
              const options: { slot: SetSlot | null; artist: string; stageId: string }[] = [
                ...(swapped ? [{ slot: null, artist: m.artist, stageId: m.stageId }] : []),
                ...alts.filter((a) => a.slot.id !== to?.id).map((a) => ({ slot: a.slot, artist: a.slot.artist, stageId: a.slot.stageId })),
              ].slice(0, 2);
              return (
                <div key={m.slotId} data-match={m.slotId} data-swapped={swapped ? to.id : undefined}>
                  <button
                    onClick={() => toggleMatch(m.slotId)}
                    aria-pressed={on}
                    className={`press flex min-h-[76px] w-full items-center gap-3 px-4 text-left active:bg-white/[0.04] ${on && options.length ? "pt-3.5 pb-2" : "py-3.5"}`}
                  >
                    <span className={`ease-ui min-w-0 flex-1 transition-opacity ${on ? "" : "opacity-40"}`}>
                      <span className="line-clamp-2 block text-[30px] leading-[0.92] font-black break-words uppercase" style={displayFont(62)}>
                        {shown.artist}
                      </span>
                      <span className="mt-1 block text-[14px] text-white/65 tabular-nums">
                        Ziua {shown.day}, {localHHMM(shown.at)}, {stageName(shown.stageId)}. {plural(shown.photos, "poză", "poze")}.
                      </span>
                      {swapped && (
                        <span className="mt-0.5 block text-[13px] text-white/48">
                          Ales de tine, în loc de {m.artist}
                          {rest > 0 ? ` (${plural(rest, "poză rămâne", "poze rămân")} acolo)` : ""}.
                        </span>
                      )}
                    </span>
                    <Check on={on} />
                  </button>
                  {on && options.length > 0 && (
                    <div className="flex flex-wrap gap-2 px-4 pb-3.5">
                      {options.map((o) => (
                        <button
                          key={o.slot?.id ?? m.slotId}
                          onClick={() => chooseStage(m, o.slot)}
                          className="press inline-flex min-h-10 max-w-full items-center rounded-full bg-white/[0.08] px-3.5 text-left text-[14px] leading-tight font-semibold text-white/80 shadow-[inset_0_0_0_1px_rgb(255_255_255/0.1)] active:bg-white/[0.14]"
                        >
                          <span className="min-w-0 truncate">
                            {o.slot ? "sau " : "înapoi la "}
                            {o.artist} pe {stageName(o.stageId)}
                            {o.slot ? "?" : ""}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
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
          <WristbandConnect value={wristband} onChange={setWristband} />
          {showConsent && inWindowCount > 0 && <ConsentAI checked={consent} onChange={setConsent} />}
        </section>
      </div>

      <BottomBar>
        <PrimaryButton
          disabled={!canGo}
          onClick={() => {
            haptic("success");
            onDone({ removed: [...removed], added, consent, wristband, swaps });
          }}
        >
          {canGo ? "Fă-mi Wrapped-ul" : "Alege cel puțin un set"}
        </PrimaryButton>
        <p className="mt-2.5 text-center text-[13px] text-balance text-white/48">
          {consent
            ? "La AI pleacă statisticile și cel mult 24 de poze mici, cu fețele blurate."
            : "Pozele rămân pe telefon. La AI pleacă doar statisticile."}
        </p>
      </BottomBar>
    </Screen>
  );
}

/** Ora primei poze mutate pe setul ales (pentru rândul de după schimbare). */
function firstTime(a: SetAlternative, timeOf: Map<string, Date | null>): Date | null {
  const ts = a.mediaIds.map((id) => timeOf.get(id)?.getTime()).filter((t): t is number => t != null && !Number.isNaN(t));
  return ts.length ? new Date(Math.min(...ts)) : null;
}
