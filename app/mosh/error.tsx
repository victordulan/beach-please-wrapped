"use client"; // error boundaries sunt Client Components

import ErrorScreen from "@/components/ErrorScreen";

export default function MoshError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <ErrorScreen
      error={error}
      retry={retry}
      title="Mosh Meter-ul a luat o pauză"
      line="Senzorul sau conexiunea s-au blocat. Apasă „Reîncearcă” și intră din nou în pit."
    />
  );
}
