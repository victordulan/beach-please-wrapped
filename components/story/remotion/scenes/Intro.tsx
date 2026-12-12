"use client";

import { BRAND as B, display } from "@/lib/brand";
import { At, Bg, CountText, Drop, Footer, KineticNumber, Pop, Rise } from "../primitives";
import { text, Sunset, type SceneProps } from "./shared";

/* 1 ─ INTRO: „5 ZILE. 312 POZE." + apusul + stickerul cu ultima poză. */
export function IntroScene({ slide, c, x }: SceneProps) {
  // „5 zile. 287 poze.” sau doar „287 poze.” (fără zile prezent): căutăm fiecare parte după cuvânt,
  // ca să nu afișăm „0 ZILE” sau numărul de poze pe post de zile.
  const days = slide.big.match(/(\d+)\s+zi(le)?\b/i)?.[1];
  const photos = slide.big.match(/(\d+)\s+poze/i)?.[1];
  const subIsDefault = !slide.sub || /^Ultima/.test(slide.sub);
  return (
    <Bg css={c.css}>
      <Sunset r={430} horizon={1560} from={B.pink} to={B.magenta} line={B.pink} delay={4} />
      {days && days !== "0" && (
        <At y={270}>
          <Rise delay={2}>
            <p style={{ ...display(150), color: c.ink }}>
              <CountText text={`${days} ${days === "1" ? "ZI" : "ZILE"}.`} start={2} duration={20} />
            </p>
          </Rise>
        </At>
      )}
      <At x={56} y={410}>
        <Pop delay={10} origin="20% 60%">
          <p style={{ ...display(photos && photos.length > 3 ? 520 : 640, 62), lineHeight: 0.8, color: c.ink, textShadow: `16px 16px 0 ${B.magenta}` }}>
            <KineticNumber text={photos ?? slide.big} start={10} />
          </p>
        </Pop>
      </At>
      <At y={940}>
        <Rise delay={26}>
          <p style={{ ...display(150), color: c.ink }}>POZE.</p>
        </Rise>
      </At>
      {x.lastShot && (
        <At x={490} y={1120}>
          <Drop delay={44} rotate={-6}>
            <div style={{ background: B.lime, borderRadius: 24, padding: "22px 34px", boxShadow: `10px 10px 0 ${B.night}` }}>
              <p style={{ ...display(78), color: B.night, whiteSpace: "nowrap" }}>ULTIMA: {x.lastShot}</p>
            </div>
          </Drop>
        </At>
      )}
      {!subIsDefault && (
        <At y={1250} w={560}>
          <Rise delay={60}>
            <p style={{ ...text(42, 800), textShadow: `0 4px 24px ${B.night}` }}>{slide.sub}</p>
          </Rise>
        </At>
      )}
      <Footer ink={c.ink} mark={c.mark} festival={x.festival} ai={!!slide.aiNote} />
    </Bg>
  );
}
