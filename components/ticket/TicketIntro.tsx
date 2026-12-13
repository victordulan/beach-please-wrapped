"use client";

// Wrapped din bilet (F3): „Brățara știe deja”. Doar primitivele din components/wrapped/ui.tsx și aceleași clase ca
// ecranul de alegere din /wrapped, ca L2 să-l poată restiliza odată cu restul. Persona nu se dezvăluie aici.
import Link from "next/link";
import { AftrLogo } from "@/components/brand/Logo";
import { Eyebrow, haptic, PrimaryButton, Screen, Title } from "@/components/wrapped/ui";
import { StageTimeTable } from "@/components/ticket/StagePreview";
import { plural } from "@/lib/crew";
import type { StageView } from "@/lib/stageView";
import { scanRows, SIMULATED_LABEL, type TicketWrapped } from "@/lib/ticketWrapped";

const MAX_ROWS = 6;

export default function TicketIntro({
  ticket,
  festivalName,
  stage,
  onStart,
}: {
  ticket: TicketWrapped;
  festivalName: string;
  /** B: „Timp pe scene” din scanările simulate (lib/stageView.ts); lipsă = doar lista de scanări */
  stage?: StageView;
  onStart: () => void;
}) {
  const rows = scanRows(ticket.scans);
  const sets = ticket.stats.sets.length;
  const days = ticket.stats.daysPresent.length;
  return (
    <Screen className="flex flex-col justify-between gap-8 px-5 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))]">
      <header className="flex items-center justify-between gap-4">
        <Link href="/" aria-label="Înapoi la început" className="press -m-2 rounded-xl p-2">
          <AftrLogo height={30} />
        </Link>
        <p className="text-[13px] font-semibold text-white/48">{festivalName}</p>
      </header>

      <div className="space-y-6">
        <div className="space-y-3">
          <Eyebrow accent>
            Bilet {ticket.shortCode} · {SIMULATED_LABEL}
          </Eyebrow>
          <Title poster>Brățara știe deja</Title>
        </div>
        <p className="max-w-[36ch] text-[17px] leading-[1.4] tracking-[-0.01em] text-pretty text-white/65">
          {plural(rows.length, "scanare", "scanări")} la intrarea în scene, în {plural(days, "zi", "zile")}. Le-am pus
          lângă program: {plural(sets, "set", "seturi")}, exact.{" "}
          <b className="font-semibold text-white">Fără poze, fără aplicație.</b>
        </p>
        {stage && <StageTimeTable view={stage} />}
        <ul className={`edge rounded-[20px] bg-[#0B1B45] ${stage ? "hidden" : ""}`} aria-label="Scanările brățării">
          {rows.slice(0, MAX_ROWS).map((r, k) => (
            <li
              key={`${r.day}-${r.from}-${k}`}
              className={`flex items-center justify-between gap-3 px-4 py-3 text-[15px] ${k ? "border-t border-white/[0.09]" : ""}`}
            >
              <span className="min-w-0 truncate">
                Ziua {r.day} · {r.stage}
              </span>
              <span className="shrink-0 text-white/65 tabular-nums">
                {r.from} → {r.to}
              </span>
            </li>
          ))}
          {rows.length > MAX_ROWS && (
            <li className="border-t border-white/[0.09] px-4 py-3 text-[15px] text-white/48">
              și încă {rows.length - MAX_ROWS}
            </li>
          )}
        </ul>
      </div>

      <div className="space-y-3">
        <PrimaryButton
          onClick={() => {
            haptic();
            onStart();
          }}
        >
          Vezi Wrapped-ul
        </PrimaryButton>
        <Link href="/wrapped" className="press btn btn-quiet">
          Fă-l din pozele mele
        </Link>
        <p className="pt-1 text-[13px] leading-snug text-white/48">
          Date fictive, generate pentru demo: nu sunt ale nimănui. În varianta reală vin din exportul brățării, prin
          linkul din emailul de după festival.
        </p>
      </div>
    </Screen>
  );
}
