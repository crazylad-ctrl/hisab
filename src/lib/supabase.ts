import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const STORAGE_URL_KEY = 'hisab_supabase_url';
const STORAGE_ANON_KEY = 'hisab_supabase_anon_key';

export function getSupabaseConfig() {
  const envUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim();
  const envKey = (
    (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) ||
    (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined)
  )?.trim();

  if (envUrl && envKey) {
    return { url: envUrl, anonKey: envKey, source: 'env' as const };
  }

  if (typeof window !== 'undefined') {
    const savedUrl = window.localStorage.getItem(STORAGE_URL_KEY)?.trim();
    const savedKey = window.localStorage.getItem(STORAGE_ANON_KEY)?.trim();
    if (savedUrl && savedKey) {
      return { url: savedUrl, anonKey: savedKey, source: 'local' as const };
    }
  }

  return null;
}

export function saveSupabaseConfig(url: string, anonKey: string) {
  window.localStorage.setItem(STORAGE_URL_KEY, url.trim().replace(/\/+$/, ''));
  window.localStorage.setItem(STORAGE_ANON_KEY, anonKey.trim());
  clientInstance = null;
}

export function clearSupabaseConfig() {
  window.localStorage.removeItem(STORAGE_URL_KEY);
  window.localStorage.removeItem(STORAGE_ANON_KEY);
  clientInstance = null;
}

let clientInstance: SupabaseClient | null = null;

export function getSupabase(): SupabaseClient | null {
  const cfg = getSupabaseConfig();
  if (!cfg) return null;
  if (!clientInstance) {
    clientInstance = createClient(cfg.url, cfg.anonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
  }
  return clientInstance;
}

export function isSupabaseConfigured(): boolean {
  return getSupabaseConfig() !== null;
}
