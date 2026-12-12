// Logo AFTR (Pasul 2 · Apus): A-ul e un munte fără bară, soarele apune în golul lui, dungile de sub orizont sunt marea.
import { BRAND as B } from "@/lib/brand";

export function AftrLogo({ height = 56, mark = B.magenta, ink = B.white, sun }: { height?: number; mark?: string; ink?: string; sun?: string }) {
  const s = sun ?? (ink === B.white ? B.white : B.night);
  const hole = ink === B.white ? B.magenta : B.night;
  return (
    <svg role="img" aria-label="AFTR" viewBox="0 0 230.86 100" height={height} width={height * 2.3086} style={{ display: "block", flexShrink: 0 }}>
      <path d="M14 78 L39 10 L61 10 L86 78 L64 78 L50 38 L36 78 Z" fill={mark} />
      <path d="M40 78 A10 10 0 0 1 60 78 Z" fill={s} />
      <rect x="14" y="84" width="72" height="6" rx="3" fill={mark} />
      <rect x="26" y="93" width="48" height="5" rx="2.5" fill={mark} opacity="0.5" />
      <g transform="translate(120 32) scale(0.46)">
        <path d="M0 100 L19 0 L41 0 L60 100 L40 100 L30 47 L20 100 Z" fill={ink} />
        <path d="M22.5 100 A7.5 7.5 0 0 1 37.5 100 Z" fill={hole} />
        <path d="M64 0 H114 V20 H86 V41 H108 V59 H86 V100 H64 Z" fill={ink} />
        <path d="M120 0 H174 V20 H158 V100 H136 V20 H120 Z" fill={ink} />
        <path d="M180 0 H212 A29 29 0 0 1 212 58 H202 V100 H180 Z M202 19 H211 A10 10 0 0 1 211 39 H202 Z" fill={ink} fillRule="evenodd" />
        <path d="M207 52 L227 52 L240 100 L218 100 Z" fill={ink} />
      </g>
    </svg>
  );
}

/** Doar simbolul (munte + soare + mare). */
export function AftrMark({ size = 64, mark = B.magenta, sun = B.white }: { size?: number; mark?: string; sun?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 100 100" width={size} height={size} style={{ display: "block" }}>
      <path d="M14 78 L39 10 L61 10 L86 78 L64 78 L50 38 L36 78 Z" fill={mark} />
      <path d="M40 78 A10 10 0 0 1 60 78 Z" fill={sun} />
      <rect x="14" y="84" width="72" height="6" rx="3" fill={mark} />
      <rect x="26" y="93" width="48" height="5" rx="2.5" fill={mark} opacity="0.5" />
    </svg>
  );
}

/** Steluța „text generat cu AI". */
export function AiSpark({ size = 22, color = B.night }: { size?: number; color?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 16 16" width={size} height={size} style={{ display: "block", flexShrink: 0 }}>
      <path d="M8 1 C8.5 5.5 10.5 7.5 15 8 C10.5 8.5 8.5 10.5 8 15 C7.5 10.5 5.5 8.5 1 8 C5.5 7.5 7.5 5.5 8 1 Z" fill={color} />
    </svg>
  );
}
