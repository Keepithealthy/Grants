import { createClient } from '@supabase/supabase-js';
import { API_SCHEMA } from './contract';

// The browser only ever gets the publishable key, and every read or write goes through an RPC in `api`.
const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

export const supabaseConfigured = Boolean(url && key);

export const supabase = createClient(url ?? 'http://127.0.0.1:54331', key ?? 'missing-key', {
  db: { schema: API_SCHEMA },
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
});
