"use client";

import { AbsoluteFill, Easing, interpolate, Sequence, useCurrentFrame, useVideoConfig } from "remotion";
import { AiSpark } from "@/components/brand/Logo";
import PersonaBadge from "@/components/brand/PersonaBadge";
import { aura, auraCss } from "@/lib/aura";
import { BRAND as B, display } from "@/lib/brand";
import { At, Bg, clamp, Flip, Footer, Letters, Pop, Rise, useReducedMotion } from "../primitives";
import { text, type SceneProps } from "./shared";

/* 7 ─ PERSONA: suspans pe noapte, apoi flash, raze, badge-ul se întoarce, numele literă cu literă. */
const REVEAL = 42;
export function PersonaScene(props: SceneProps) {
  return (
    <>
      <Sequence name="Suspans" durationInFrames={REVEAL} layout="none">
        <PersonaSuspense title={props.slide.title} />
      </Sequence>
      <Sequence name="Dezvăluire" from={REVEAL} layout="none">
        <PersonaReveal {...props} />
      </Sequence>
    </>
  );
}

function PersonaSuspense({ title }: { title: string }) {
  const frame = useCurrentFrame();
  const dots = Math.floor(frame / 7) % 4;
  return (
    <Bg css={`radial-gradient(circle at 50% 55%, ${B.plum} 0%, ${B.night} 70%)`}>
      <At y={760} w={936}>
        <div style={{ scale: 1 + Math.sin(frame / 3.5) * 0.04, transformOrigin: "0 50%" }}>
          <Rise delay={0}>
            <p style={{ ...display(150), color: B.white }}>{title.toUpperCase()}</p>
          </Rise>
          <Rise delay={8}>
            <p style={{ ...display(150), color: B.magenta }}>E{".".repeat(dots)}</p>
          </Rise>
        </div>
      </At>
    </Bg>
  );
}

const RAYS = Array.from({ length: 18 }, (_, k) => {
  const a = (k * 20 * Math.PI) / 180;
  const w = (4 * Math.PI) / 180;
  const P = (ang: number) => `${100 + 120 * Math.cos(ang)} ${100 + 120 * Math.sin(ang)}`;
  return `M100 100 L${P(a - w)} L${P(a + w)} Z`;
});

function Halftone() {
  const frame = useCurrentFrame();
  const still = useReducedMotion();
  const d = still ? 0 : (frame % 56) / 2;
  // se mișcă prin transform pe un strat mai mare, nu prin background-position (repaint pe tot ecranul, #24)
  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <div
        style={{
          position: "absolute",
          inset: -28,
          backgroundImage: "radial-gradient(circle, rgba(0,16,48,0.12) 3px, rgba(0,16,48,0) 3.5px)",
          backgroundSize: "28px 28px",
          translate: `${d}px ${d}px`,
        }}
      />
    </AbsoluteFill>
  );
}

function Rays() {
  const frame = useCurrentFrame();
  const still = useReducedMotion();
  return (
    <At x={40} y={300}>
      <svg
        viewBox="0 0 200 200"
        width={1000}
        height={1000}
        aria-hidden
        style={still ? undefined : { rotate: `${frame * 0.5}deg`, scale: interpolate(frame, [0, 20], [0.3, 1], { ...clamp, output: "perceptual-scale" }) }}
      >
        {RAYS.map((d) => (
          <path key={d} d={d} fill={B.white} opacity="0.28" />
        ))}
      </svg>
    </At>
  );
}

function Bob({ children }: { children: React.ReactNode }) {
  const frame = useCurrentFrame();
  if (useReducedMotion()) return <div>{children}</div>;
  return <div style={{ translate: `0px ${Math.sin(frame / 12) * 10}px`, rotate: `${Math.sin(frame / 20) * 3}deg` }}>{children}</div>;
}

function Flash() {
  const frame = useCurrentFrame();
  if (useReducedMotion()) return null; // fără flash alb pe tot ecranul
  return <AbsoluteFill style={{ background: B.white, opacity: interpolate(frame, [0, 14], [1, 0], clamp), pointerEvents: "none" }} />;
}

/** Aura: se „așază” o singură dată (scale 1.15 → 1, 320 ms × 3), fără buclă și fără blur. */
function AuraLayer({ css }: { css: string }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const still = useReducedMotion();
  return (
    <AbsoluteFill
      style={{
        background: css,
        scale: still ? 1 : interpolate(frame, [0, 0.96 * fps], [1.15, 1], { ...clamp, easing: Easing.bezier(0.23, 1, 0.32, 1) }),
      }}
    />
  );
}

function PersonaReveal({ slide, c, x }: SceneProps) {
  const name = slide.big.replace(/^\S+\s+/, ""); // fără emoji
  const words = name.toUpperCase().split(/\s+/);
  const bg = auraCss(aura(x.persona, x.lastShot), c.from); // #22: aura ta, din persona + ora ultimei poze
  return (
    <Bg css={c.css}>
      <AuraLayer css={bg} />
      <Halftone />
      <Rays />
      <At y={270}>
        <Pop delay={0} from={1.8} origin="0 50%">
          <p style={{ ...display(120), color: c.ink }}>EȘTI:</p>
        </Pop>
      </At>
      <At x={230} y={420}>
        <Flip delay={4}>
          <Bob>
            <PersonaBadge id={x.persona} size={620} />
          </Bob>
        </Flip>
      </At>
      <At x={0} y={1060} w={1080}>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 22 }}>
          <p style={{ ...display(words.join(" ").length > 14 ? 180 : 210, 62), lineHeight: 0.82, color: c.ink, textAlign: "center" }}>
            {words.map((w, k) => (
              <span key={k} style={{ display: "block" }}>
                <Letters text={k === words.length - 1 ? `${w}.` : w} start={18 + k * 10} />
              </span>
            ))}
          </p>
          {slide.sub && (
            <Rise delay={44} y={40}>
              <p style={{ ...text(42, 700, B.night), textAlign: "center", width: 860 }}>{slide.sub}</p>
            </Rise>
          )}
          {(slide.badge || slide.aiNote) && (
            <Rise delay={58} y={30}>
              <div style={{ display: "inline-flex", alignItems: "center", gap: 12, height: 52, padding: "0 22px", borderRadius: 26, border: "2px solid rgba(0,16,48,0.55)" }}>
                <AiSpark />
                <span style={{ ...text(24, 700, B.night) }}>Text generat cu AI</span>
              </div>
            </Rise>
          )}
        </div>
      </At>
      <Footer ink={B.night} mark={B.night} festival={x.festival} />
      <Flash />
    </Bg>
  );
}
