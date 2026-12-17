import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { SupabaseConfig } from '../types/todo';

const SUPABASE_URL = 'https://spb-bsz1vl86zktzs9bv.supabase.opentrust.net';
const SUPABASE_ANON_KEY =
  'eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9.eyJyb2xlIjoiYW5vbiIsInJlZiI6InNwYi1ic3oxdmw4NnprdHpzOWJ2IiwiaXNzIjoic3VwYWJhc2UiLCJpYXQiOjE3OTc0MDkwNDgsImV4cCI6MjExMjk4NTA0OH0.Oqhj6dIvfxXTkQIasZJR675WyKSGdXprlyEAC3s9f6g';

const FIXED_SUPABASE_CONFIG: SupabaseConfig = {
  url: SUPABASE_URL,
  anonKey: SUPABASE_ANON_KEY,
  source: 'env',
};

let cachedClient: SupabaseClient | null = null;
let cachedSignature = '';

export function getSupabaseConfig(): SupabaseConfig {
  return FIXED_SUPABASE_CONFIG;
}

export function saveLocalSupabaseConfig(_url: string, _anonKey: string): SupabaseConfig {
  return FIXED_SUPABASE_CONFIG;
}

export function clearLocalSupabaseConfig(): void {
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
