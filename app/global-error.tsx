"use client"; // error boundaries sunt Client Components

// Înlocuiește layout-ul rădăcină când crapă chiar el: are nevoie de <html>/<body> proprii și de stilurile globale
// (nu le moștenește). Fără `metadata` aici (nu e suportat în global-error): titlul vine din <title>.
import ErrorScreen from "@/components/ErrorScreen";
import "./globals.css";

export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="ro">
      <body className="min-h-full bg-[#001030] antialiased" style={{ fontFamily: "system-ui, sans-serif" }}>
        <title>Hopa, s-a blocat ceva</title>
        <ErrorScreen error={error} retry={retry} />
      </body>
    </html>
  );
}
