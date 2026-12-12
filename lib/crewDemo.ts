// Crew-ul demo (DEMO42): merge fără rețea, din data/crew-demo.json (date fictive). „Tu” = Wrapped-ul demo.
import demoCrew from "@/data/crew-demo.json";
import { personaFromStats } from "@/lib/ai/personas";
import { cleanCrewName, type CrewData, crewPayloadFromStats, DEMO_CREW_CODE, parseCrewPayload } from "@/lib/crew";
import { DEMO } from "@/lib/demo";
import { cleanNickname } from "@/lib/nickname";

export function demoCrewData(): CrewData {
  const persona = personaFromStats(DEMO.stats, { selfieShare: 0, groupShare: 0, facesAvailable: false });
  return {
    code: DEMO_CREW_CODE,
    name: cleanCrewName(demoCrew.name),
    expiresAt: null,
    members: [
      { nickname: "Tu", payload: crewPayloadFromStats(DEMO.stats, persona), updatedAt: null, isMe: true },
      ...demoCrew.members.map((m) => ({
        nickname: cleanNickname(m.nickname),
        payload: parseCrewPayload(m.payload),
        updatedAt: m.updatedAt,
        isMe: false,
      })),
    ],
  };
}

/**
 * F14: un membru fictiv din DEMO42 care încă n-are Wrapped (nominalizatul de la „Premiile gășcii”).
 * Nu intră în demoCrewData(), ca /crew/DEMO42 să rămână neschimbat; îl adaugă doar secțiunea de premii (withDemoNominee).
 */
export const DEMO_NOMINEE = "Radu";
