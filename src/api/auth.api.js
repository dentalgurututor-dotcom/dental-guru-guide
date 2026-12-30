import { supabase } from '../supabaseClient';

export async function sendRegistrationOtp(email) {
  return supabase.auth.signInWithOtp({
    email: email.trim().toLowerCase(),
    options: { shouldCreateUser: true },
  });
}

export async function verifyRegistrationOtp(email, token) {
  return supabase.auth.verifyOtp({
    email: email.trim().toLowerCase(),
    token: token.trim().replace(/\D/g, ''),
    type: 'email',
  });
}

export async function findProfileByPhone(phone) {
  return supabase.from('profiles').select('id').eq('phone', phone).maybeSingle();
}

export async function findProfileByEmail(email) {
  return supabase.from('profiles').select('id').eq('email', email).maybeSingle();
}