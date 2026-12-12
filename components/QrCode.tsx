"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";

/** QR spre o cale din aceeași aplicație (ex. "/mosh"), cu originea curentă. */
export default function QrCode({ path, size = 220, className }: { path: string; size?: number; className?: string }) {
  const [src, setSrc] = useState<string | null>(null);
  const [url, setUrl] = useState("");

  useEffect(() => {
    const u = new URL(path, window.location.origin).toString();
    setUrl(u);
    QRCode.toDataURL(u, { width: size * 2, margin: 1, color: { dark: "#000000", light: "#ffffff" } })
      .then(setSrc)
      .catch(() => setSrc(null));
  }, [path, size]);

  return (
    <div className={className}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} width={size} height={size} alt={`QR spre ${url}`} className="rounded-lg bg-white" />
      ) : (
        <div style={{ width: size, height: size }} className="rounded-lg bg-white/10" />
      )}
      <p className="mt-2 break-all text-center text-xs opacity-60">{url.replace(/^https?:\/\//, "")}</p>
    </div>
  );
}
