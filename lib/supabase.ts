import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

// null dacă variabilele lipsesc: paginile afișează un mesaj, nu crapă.
export const supabase: SupabaseClient | null =
  url && anonKey
    ? createClient(url, anonKey, { realtime: { params: { eventsPerSecond: 10 } } })
    : null;
