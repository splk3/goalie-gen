import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { SupabaseDatabase } from "../types/supabase";

export type AppSupabaseClient = SupabaseClient<SupabaseDatabase>;

export interface SupabaseConfig {
  url: string;
  publishableKey: string;
}

let cachedClient: AppSupabaseClient | null = null;
let cachedConfigKey: string | null = null;

/**
 * Reads browser-safe Supabase configuration from Gatsby build-time environment variables.
 */
export function getSupabaseConfig(): SupabaseConfig | null {
  const url = process.env.GATSBY_SUPABASE_URL?.trim() || "";
  const publishableKey = (
    process.env.GATSBY_SUPABASE_PUBLISHABLE_KEY ||
    process.env.GATSBY_SUPABASE_ANON_KEY ||
    ""
  ).trim();

  if (!url || !publishableKey) {
    return null;
  }

  return { url, publishableKey };
}

/**
 * Returns true when browser Supabase environment variables are configured.
 */
export function isSupabaseConfigured(): boolean {
  return getSupabaseConfig() !== null;
}

/**
 * Returns a memoized browser Supabase client configured with PKCE auth, or null during SSR
 * or when Supabase environment variables are unset.
 */
export function getSupabaseClient(): AppSupabaseClient | null {
  if (typeof window === "undefined") {
    return null;
  }

  const config = getSupabaseConfig();
  if (!config) {
    return null;
  }

  const configKey = `${config.url}::${config.publishableKey}`;
  if (cachedClient && cachedConfigKey === configKey) {
    return cachedClient;
  }

  cachedClient = createClient<SupabaseDatabase>(config.url, config.publishableKey, {
    auth: {
      flowType: "pkce",
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });
  cachedConfigKey = configKey;

  return cachedClient;
}

/**
 * Clears the cached Supabase client singleton (intended for Jest unit tests).
 */
export function resetSupabaseClientForTests(): void {
  cachedClient = null;
  cachedConfigKey = null;
}
