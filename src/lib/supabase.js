import { createClient } from "@supabase/supabase-js";

export const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || "";
export const supabaseKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || "";
export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseKey);

if (!isSupabaseConfigured) {
  console.warn(
    "AMORA is running without Supabase credentials. The preview workspace is active; add VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY to enable live accounts.",
  );
}

export const supabase = createClient(
  supabaseUrl || "https://placeholder.invalid",
  supabaseKey || "placeholder-key",
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  },
);

export function errorMessage(error, fallback = "Something went wrong. Please try again.") {
  return error?.message || fallback;
}
