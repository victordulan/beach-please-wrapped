"use client";

import QRCode from "qrcode";
import { useEffect, useState } from "react";

// QR spre o cale din aplicație (ex. "/mosh"), cu originea paginii curente.
export default function Qr({ path, size = 240, className = "" }: { path: string; size?: number; className?: string }) {
  const [src, setSrc] = useState("");
  useEffect(() => {
    const url = new URL(path, window.location.origin).toString();
    QRCode.toDataURL(url, { width: size * 2, margin: 1, color: { dark: "#000000", light: "#ffffff" } }).then(setSrc);
  }, [path, size]);
  if (!src) return <div style={{ width: size, height: size }} className={className} />;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} width={size} height={size} alt={`QR ${path}`} className={`rounded-xl ${className}`} />;
}
