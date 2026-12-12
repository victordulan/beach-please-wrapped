"use client";

import { useEffect, useState } from "react";

// QR spre o cale din aplicație (ex. "/mosh"), cu originea paginii curente.
// `qrcode` (~11 KB gz) se încarcă doar când se arată un QR: pe /mosh apare numai la erori de senzor.
export default function Qr({ path, size = 240, className = "" }: { path: string; size?: number; className?: string }) {
  const [src, setSrc] = useState("");
  useEffect(() => {
    let live = true;
    const url = new URL(path, window.location.origin).toString();
    import("qrcode")
      .then(({ default: QRCode }) =>
        QRCode.toDataURL(url, { width: size * 2, margin: 1, color: { dark: "#000000", light: "#ffffff" } }),
      )
      .then((s) => live && setSrc(s))
      .catch(() => undefined); // rămâne pătratul gol, ca înainte când generarea nu reușea
    return () => {
      live = false;
    };
  }, [path, size]);
  if (!src) return <div style={{ width: size, height: size }} className={className} />;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} width={size} height={size} alt={`QR ${path}`} className={`rounded-xl ${className}`} />;
}
