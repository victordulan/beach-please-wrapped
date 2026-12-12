import type { ReactNode } from "react";
import DropLayer from "@/components/drop/DropLayer";

// THE DROP (F1): stratul de drop stă peste orice ecran din /mosh, fără să atingă pagina.
// Nu citește nimic dinamic (params, cookies): layout-ul rămâne static.
export default function MoshLayout({ children }: { children: ReactNode }) {
  return (
    <>
      {children}
      <DropLayer />
    </>
  );
}
