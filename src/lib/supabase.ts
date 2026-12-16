import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { SupabaseConfig } from '../types/todo';

const STORAGE_URL_KEY = 'clearlist_supabase_url';
const STORAGE_KEY_KEY = 'clearlist_supabase_anon_key';

let cachedClient: SupabaseClient | null = null;
let cachedSignature = '';

function isValidHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function getSupabaseConfig(): SupabaseConfig | null {
  const envUrl = (import.meta.env.VITE_SUPABASE_URL ?? '').trim();
  const envKey = (import.meta.env.VITE_SUPABASE_ANON_KEY ?? '').trim();

  if (envUrl && envKey && isValidHttpUrl(envUrl)) {
    return { url: envUrl, anonKey: envKey, source: 'env' };
  }

  try {
    const localUrl = (window.localStorage.getItem(STORAGE_URL_KEY) ?? '').trim();
    const localKey = (window.localStorage.getItem(STORAGE_KEY_KEY) ?? '').trim();
    if (localUrl && localKey && isValidHttpUrl(localUrl)) {
      return { url: localUrl, anonKey: localKey, source: 'local' };
    }
  } catch {
    // Ignore storage access errors in restricted environments
  }

  return null;
}

export function saveLocalSupabaseConfig(url: string, anonKey: string): SupabaseConfig {
  const trimmedUrl = url.trim().replace(/\/+$/, '');
  const trimmedKey = anonKey.trim();

  if (!isValidHttpUrl(trimmedUrl)) {
    throw new Error('请输入有效的 Supabase Project URL（以 https:// 开头）');
  }
  if (trimmedKey.length < 20) {
    throw new Error('请输入完整的 Supabase Anon Public Key');
  }

  window.localStorage.setItem(STORAGE_URL_KEY, trimmedUrl);
  window.localStorage.setItem(STORAGE_KEY_KEY, trimmedKey);
  cachedClient = null;
  cachedSignature = '';

  return { url: trimmedUrl, anonKey: trimmedKey, source: 'local' };
}

export function clearLocalSupabaseConfig(): void {
  try {
    window.localStorage.removeItem(STORAGE_URL_KEY);
    window.localStorage.removeItem(STORAGE_KEY_KEY);
  } catch {
    // Ignore
  }
  cachedClient = null;
  cachedSignature = '';
}

export function getSupabaseClient(): SupabaseClient | null {
  const config = getSupabaseConfig();
  if (!config) {
    cachedClient = null;
    cachedSignature = '';
    return null;
  }

  const signature = `${config.url}::${config.anonKey}`;
  if (cachedClient && cachedSignature === signature) {
    return cachedClient;
  }

  cachedClient = createClient(config.url, config.anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });
  cachedSignature = signature;
  return cachedClient;
}
