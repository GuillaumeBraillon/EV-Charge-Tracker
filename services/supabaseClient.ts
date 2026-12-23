/// <reference types="vite/client" />
import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string;
/** Clé publique (publishable / anon) : exposée au navigateur, sans danger grâce à la RLS. */
export const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string;

if (!SUPABASE_URL || !SUPABASE_KEY) {
  throw new Error("Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY environment variables. See README.md");
}

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);
