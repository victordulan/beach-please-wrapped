// Cele 8 badge-uri de festivalier din brand guide (Badges · Pasul 3).
import type { PersonaId } from "@/lib/types";

const N = "#001030";
const W = "#FFFFFF";

function Defs({ id }: { id: string }) {
  return (
    <defs>
      <linearGradient id={`ap${id}`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#3A1260" />
        <stop offset="0.6" stopColor="#D12696" />
        <stop offset="1" stopColor="#EE43DF" />
      </linearGradient>
      <linearGradient id={`nb${id}`} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#FD7FD2" />
        <stop offset="0.55" stopColor="#EE43DF" />
        <stop offset="1" stopColor="#D12696" />
      </linearGradient>
    </defs>
  );
}

const STAR =
  "M100.0 6.0 L117.4 24.0 L140.8 15.3 L148.6 39.0 L173.5 41.4 L170.3 66.2 L191.6 79.1 L178.0 100.0 L191.6 120.9 L170.3 133.8 L173.5 158.6 L148.6 161.0 L140.8 184.7 L117.4 176.0 L100.0 194.0 L82.6 176.0 L59.2 184.7 L51.4 161.0 L26.5 158.6 L29.7 133.8 L8.4 120.9 L22.0 100.0 L8.4 79.1 L29.7 66.2 L26.5 41.4 L51.4 39.0 L59.2 15.3 L82.6 24.0 Z";
const SCALLOP =
  "M182.0 100.0 A18 18 0 0 1 171.0 141.0 A18 18 0 0 1 141.0 171.0 A18 18 0 0 1 100.0 182.0 A18 18 0 0 1 59.0 171.0 A18 18 0 0 1 29.0 141.0 A18 18 0 0 1 18.0 100.0 A18 18 0 0 1 29.0 59.0 A18 18 0 0 1 59.0 29.0 A18 18 0 0 1 100.0 18.0 A18 18 0 0 1 141.0 29.0 A18 18 0 0 1 171.0 59.0 A18 18 0 0 1 182.0 100.0 Z";

const ART: Record<PersonaId, (id: string) => React.ReactNode> = {
  front_row_warrior: () => (
    <>
      <path d="M100 14 L176 40 V100 C176 146 142 174 100 188 C58 174 24 146 24 100 V40 Z" fill="#EE43DF" />
      <line x1="60" y1="62" x2="140" y2="62" stroke={W} strokeWidth="12" strokeLinecap="round" />
      <path d="M66 112 L100 84 L134 112" stroke={W} strokeWidth="12" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <path d="M66 142 L100 114 L134 142" stroke={W} strokeWidth="12" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </>
  ),
  sunset_chaser: (id) => (
    <>
      <circle cx="100" cy="100" r="88" fill={`url(#ap${id})`} />
      <path d="M66 116 A34 34 0 0 1 134 116 Z" fill={W} />
      <line x1="50" y1="124" x2="150" y2="124" stroke={W} strokeWidth="9" strokeLinecap="round" />
      <line x1="70" y1="142" x2="130" y2="142" stroke={W} strokeWidth="8" strokeLinecap="round" opacity="0.7" />
    </>
  ),
  mosh_pit_menace: () => (
    <>
      <path d={STAR} fill="#73F94C" />
      <path d="M114 42 L66 112 H98 L86 160 L138 86 H106 Z" fill={N} />
    </>
  ),
  night_shift: () => (
    <>
      <path d="M100 10 L178 55 V145 L100 190 L22 145 V55 Z" fill={N} stroke="#FD7FD2" strokeWidth="5" />
      <path d="M118 56 A46 46 0 1 0 146 130 A38 38 0 1 1 118 56 Z" fill="#FD7FD2" />
      <circle cx="140" cy="66" r="5" fill="#FD7FD2" />
      <circle cx="154" cy="94" r="4" fill="#FD7FD2" />
    </>
  ),
  squad_captain: () => (
    <>
      <path d="M68 18 H132 C164 18 182 36 182 68 V132 C182 164 164 182 132 182 H68 C36 182 18 164 18 132 V68 C18 36 36 18 68 18 Z" fill="#D12696" />
      <circle cx="100" cy="80" r="22" stroke={W} strokeWidth="10" fill="none" />
      <circle cx="74" cy="122" r="22" stroke={W} strokeWidth="10" fill="none" />
      <circle cx="126" cy="122" r="22" stroke={W} strokeWidth="10" fill="none" />
    </>
  ),
  main_character: () => (
    <>
      <path d="M100 8 L192 100 L100 192 L8 100 Z" fill="#FD7FD2" />
      <path d="M100 44 C106 86 114 94 156 100 C114 106 106 114 100 156 C94 114 86 106 44 100 C86 94 94 86 100 44 Z" fill={N} />
    </>
  ),
  beach_bum: (id) => (
    <>
      <path d={SCALLOP} fill={`url(#nb${id})`} />
      <path d="M48 90 Q61 76 74 90 T100 90 T126 90 T152 90" stroke={W} strokeWidth="11" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <path d="M48 118 Q61 104 74 118 T100 118 T126 118 T152 118" stroke={W} strokeWidth="11" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </>
  ),
  headliner_hunter: () => (
    <>
      <path d="M66 14 H134 L186 66 V134 L134 186 H66 L14 134 V66 Z" fill={W} />
      <circle cx="100" cy="100" r="34" stroke={N} strokeWidth="10" fill="none" />
      <circle cx="100" cy="100" r="9" fill={N} />
      <line x1="100" y1="44" x2="100" y2="62" stroke={N} strokeWidth="10" strokeLinecap="round" />
      <line x1="100" y1="138" x2="100" y2="156" stroke={N} strokeWidth="10" strokeLinecap="round" />
      <line x1="44" y1="100" x2="62" y2="100" stroke={N} strokeWidth="10" strokeLinecap="round" />
      <line x1="138" y1="100" x2="156" y2="100" stroke={N} strokeWidth="10" strokeLinecap="round" />
    </>
  ),
};

export default function PersonaBadge({ id, size = 620 }: { id: PersonaId; size?: number }) {
  const uid = `b-${id}`;
  return (
    <svg role="img" aria-label={`Badge ${id}`} viewBox="0 0 200 200" width={size} height={size} style={{ display: "block", overflow: "visible" }}>
      <Defs id={uid} />
      {(ART[id] ?? ART.night_shift)(uid)}
    </svg>
  );
}
