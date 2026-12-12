// Apusul AFTR: soarele cu dungi pe orizont și reflexia în mare. Același desen ca în story
// (components/story/remotion/scenes.tsx → Sunset), ca aplicația și story-ul să fie un singur produs.
// Static (fără bucle): o singură mișcare, răsăritul de la încărcare (.sun-rise în globals.css).
const NIGHT = "#001030";

export function Horizon({
  id = "hz",
  className = "",
  rise = true,
  progress,
}: {
  /** id unic pe pagină (gradientul și clip-ul SVG). */
  id?: string;
  className?: string;
  /** soarele urcă o dată la încărcare */
  rise?: boolean;
  /** 0–1: soarele răsare odată cu progresul (ecranul de procesare); înlocuiește `rise` */
  progress?: number;
}) {
  const W = 400;
  const H = 206;
  const hy = 136; // orizontul
  const r = 128;
  const cx = W / 2;
  // dungile taie partea de jos a soarelui, tot mai groase spre orizont
  const stripes = [
    { f: 0.5, h: 4 },
    { f: 0.68, h: 7 },
    { f: 0.84, h: 10 },
  ];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={`block ${className || "w-full"}`} aria-hidden preserveAspectRatio="xMidYMax meet">
      <defs>
        <linearGradient id={`${id}-sun`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FD7FD2" />
          <stop offset="0.55" stopColor="#EE43DF" />
          <stop offset="1" stopColor="#D12696" />
        </linearGradient>
        <radialGradient id={`${id}-glow`} cx="0.5" cy="1" r="0.75">
          <stop offset="0" stopColor="#EE43DF" stopOpacity="0.35" />
          <stop offset="1" stopColor="#EE43DF" stopOpacity="0" />
        </radialGradient>
        <clipPath id={`${id}-sky`}>
          <rect x="0" y="0" width={W} height={hy} />
        </clipPath>
      </defs>
      <rect x="0" y="0" width={W} height={hy} fill={`url(#${id}-glow)`} />
      <g clipPath={`url(#${id}-sky)`}>
        <g
          className={progress === undefined ? (rise ? "sun-rise" : undefined) : "sun-progress"}
          style={progress === undefined ? undefined : { transform: `translateY(${((1 - Math.min(1, Math.max(0, progress))) * (r + 6)).toFixed(1)}px)` }}
        >
          <circle cx={cx} cy={hy} r={r} fill={`url(#${id}-sun)`} />
          {stripes.map((s) => (
            <rect key={s.f} x="0" y={hy - r + r * s.f} width={W} height={s.h} fill={NIGHT} />
          ))}
        </g>
      </g>
      <rect x="0" y={hy} width={W} height="1" fill="#FD7FD2" opacity="0.5" />
      {[0.62, 0.42, 0.24].map((w, k) => (
        <rect
          key={w}
          x={cx - (W * w) / 2}
          y={hy + 14 + k * 20}
          width={W * w}
          height={6 - k}
          rx="3"
          fill="#FD7FD2"
          opacity={0.5 - k * 0.15}
        />
      ))}
    </svg>
  );
}
