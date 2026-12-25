import { createClient } from '@supabase/supabase-js';
import { fetchWithTimeout } from './utils/appUtils.js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseKey =
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  import.meta.env.VITE_SUPABASE_ANON_KEY;

export const isSupabaseConfigured = Boolean(
  supabaseUrl &&
    supabaseKey &&
    !supabaseUrl.includes('YOUR_PROJECT_REF') &&
    !supabaseUrl.includes('YOUR_NEW_PROJECT_REF') &&
    !supabaseKey.includes('paste_your_') &&
    !supabaseKey.includes('sb_publishable_your_')
);

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseKey, {
      global: {
        fetch: (input, init) => fetchWithTimeout(input, init, 10000),
      },
    })
  : null;
