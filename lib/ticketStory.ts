// Wrapped-ul din bilet → slide-urile story-ului existent (buildSlides + buildStoryExtras, neschimbate), plus
// post-procesarea proprie modului bilet: fără quiz (juratul nu poate ghici un concert fictiv), „Ai plecat la”
// în loc de „Ultima poză” și eticheta „exemplu · date simulate” în footer-ul fiecărui slide și al fiecărui PNG.
import type { StoryExtras } from "@/components/story/remotion/scenes";
import { FESTIVAL_BRAND } from "@/lib/festival";
import { buildSlides } from "@/lib/slides";
import { buildStoryExtras } from "@/lib/storyExtras";
import { buildTicketWrapped, SIMULATED_LABEL, type TicketWrapped } from "@/lib/ticketWrapped";
import type { MoshPeak, SlideData, WrappedStats } from "@/lib/types";

export type TicketStory = {
  ticket: TicketWrapped;
  stats: WrappedStats;
  slides: SlideData[];
  extras: StoryExtras;
  /** Numele festivalului + „exemplu · date simulate”: pastila din footer-ul fiecărui slide și footer-ul PNG-urilor. */
  festivalLabel: string;
};

export function buildTicketStory(code: string, livePeak: MoshPeak | null): TicketStory | null {
  const ticket = buildTicketWrapped(code);
  if (!ticket) return null;
  const stats: WrappedStats = { ...ticket.stats, topMosh: livePeak && livePeak.score >= 1 ? livePeak : null };
  const festivalLabel = `${FESTIVAL_BRAND.name} · ${SIMULATED_LABEL}`;
  const raw = buildSlides(
    stats,
    ticket.persona,
    { personaLine: ticket.ai.personaLine, captions: ticket.ai.captions },
    { festivalName: FESTIVAL_BRAND.name, nextEdition: FESTIVAL_BRAND.nextEdition, badges: ticket.badges, wristband: ticket.wristband },
  );
  const slides = raw.map((s): SlideData => {
    const { quiz: _quiz, ...rest } = s;
    if (s.key === "wristband") return { ...rest, badge: SIMULATED_LABEL };
    if (s.summary) {
      return {
        ...rest,
        summary: {
          ...s.summary, // `festival` rămâne scurt (titlul cardului); eticheta e în footer-ul cardului și al PNG-ului
          stats: s.summary.stats.map((x) => (x.label === "Ultima poză" ? { ...x, label: "Ai plecat la" } : x)),
        },
      };
    }
    return rest;
  });
  const base = buildStoryExtras(stats, ticket.persona, FESTIVAL_BRAND.name);
  // NightScene scrie „{first} prima poză”; în modul bilet nu sunt poze. `firstWord` e citit de NightScene după
  // cererea L2 (f3-night-first-word.diff); până atunci câmpul în plus e ignorat.
  const day = base.day && { ...base.day, firstWord: "prima intrare" };
  const extras = { ...base, day, festival: festivalLabel };
  return { ticket, stats, slides, extras, festivalLabel };
}
