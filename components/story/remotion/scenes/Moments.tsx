"use client";

import { useEffect, useMemo } from "react";
import { Img } from "remotion";
import { BRAND as B, display } from "@/lib/brand";
import { At, Bg, Drop, Footer, Pop, Rise } from "../primitives";
import { text, type SceneProps } from "./shared";

/* 6 ─ MOMENTE: polaroid-uri care cad pe masă, cu ora sub fiecare. */
const SPOTS = [
  { x: 70, y: 660, w: 420, h: 440, r: -6 },
  { x: 560, y: 690, w: 400, h: 370, r: 5 },
  { x: 110, y: 1100, w: 360, h: 330, r: 4 },
  { x: 520, y: 1080, w: 450, h: 300, r: -4 },
  { x: 380, y: 1290, w: 300, h: 230, r: -9 },
];
export function MomentsScene({ slide, c, x }: SceneProps) {
  const urls = useMemo(() => (slide.photos ?? []).slice(0, SPOTS.length).map((b) => URL.createObjectURL(b)), [slide.photos]);
  useEffect(() => () => urls.forEach((u) => URL.revokeObjectURL(u)), [urls]);
  const caption = slide.sub?.trim() || undefined; // textul AI al slide-ului (Art. 9.2: eticheta doar când există)
  return (
    <Bg css={c.css}>
      <At y={270}>
        <Rise>
          <p style={{ ...display(150), color: c.ink, lineHeight: 0.92 }}>
            MOMENTELE
            <br />
            TALE.
          </p>
        </Rise>
      </At>
      {caption && (
        <At y={566} w={936} style={{ zIndex: 10 }}>
          <Rise delay={8} y={20}>
            <p style={{ ...text(caption.length > 70 ? 30 : 36, 700, c.ink), display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{caption}</p>
          </Rise>
        </At>
      )}
      {urls.map((u, k) => {
        const s = SPOTS[k];
        return (
          <At key={u} x={s.x} y={s.y} style={{ zIndex: k + 1 }}>
            <Drop delay={14 + k * 9} rotate={s.r}>
              <div style={{ width: s.w, background: B.white, padding: "16px 16px 64px", boxShadow: "0 24px 40px rgba(0,0,0,0.35)", position: "relative" }}>
                <Img src={u} style={{ width: s.w, height: s.h, objectFit: "cover", display: "block" }} />
                {x.photoTimes?.[k] && <p style={{ ...text(30, 800, B.night), position: "absolute", left: 22, bottom: 16 }}>{x.photoTimes[k]}</p>}
              </div>
            </Drop>
          </At>
        );
      })}
      {x.lastShot && (
        <At x={780} y={1380} style={{ zIndex: 9 }}>
          <Pop delay={70} from={2}>
            <div style={{ width: 220, height: 220, borderRadius: 110, background: B.lime, transform: "rotate(10deg)", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", boxShadow: `8px 8px 0 ${B.magenta}` }}>
              <p style={{ ...display(68, 62), color: B.night }}>{x.lastShot}</p>
              <p style={{ ...text(24, 800, B.night) }}>ultima</p>
            </div>
          </Pop>
        </At>
      )}
      <Footer ink={c.ink} mark={c.mark} festival={x.festival} ai={!!slide.aiNote && !!caption} />
    </Bg>
  );
}
