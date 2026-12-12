"use client"; // error boundaries sunt Client Components

import ErrorScreen from "@/components/ErrorScreen";

export default function WrappedError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <ErrorScreen
      error={error}
      retry={retry}
      title="Wrapped-ul s-a împiedicat"
      line="Nu e vina ta. Mai încearcă o dată sau uită-te la Wrapped-ul demo, ca să vezi cum arată."
    />
  );
}
