import { createClient } from '@supabase/supabase-js';
import { createOptionalClient } from './optionalClient.js';

const url = import.meta.env.VITE_SUPABASE_URL;
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

// Bad or unsupported configuration leaves backend-dependent features unavailable,
// without preventing the public application from loading.
export const supabase = createOptionalClient(url, publishableKey, createClient);

export async function saveProfileToCloud(profile) {
  if (!supabase) return { ok: false, reason: 'not_configured' };
  try {
    let { data: { session } } = await supabase.auth.getSession();
    if (!session) {
      const { data, error } = await supabase.auth.signInAnonymously();
      if (error) return { ok: false, reason: 'anonymous_auth_unavailable' };
      session = data.session;
    }
    if (!session?.user?.id) return { ok: false, reason: 'no_session' };
    const row = {
      user_id: session.user.id,
      nickname: profile.nickname,
      primary_club: profile.club?.name,
      favourite_player: profile.player,
      goat_choice: profile.goat || null,
      years_supported: profile.years || null,
      why_support: profile.why || null,
      country: profile.country || null,
      country_identity: (profile.countryIdentity || profile.country_identity || null),
      updated_at: new Date().toISOString(),
    };
    let { error } = await supabase.from('profiles').upsert(row, { onConflict: 'user_id' });
    if (error && /country/i.test(error.message || '')) {
      // Older databases have no country columns yet: save the core profile anyway.
      delete row.country; delete row.country_identity;
      ({ error } = await supabase.from('profiles').upsert(row, { onConflict: 'user_id' }));
    }
    if (error) return { ok: false, reason: 'profile_save_failed' };
    return { ok: true, userId: session.user.id };
  } catch {
    return { ok: false, reason: 'network_unavailable' };
  }
}

export async function deleteCloudProfile() {
  if (!supabase) return { ok: false, reason: 'not_configured' };
  try {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user?.id) return { ok: true };
    const { error } = await supabase.from('profiles').delete().eq('user_id', session.user.id);
    if (error) return { ok: false, reason: 'profile_delete_failed' };
    const { error: signOutError } = await supabase.auth.signOut();
    if (signOutError) return { ok: false, reason: 'signout_failed' };
    return { ok: true };
  } catch {
    return { ok: false, reason: 'network_unavailable' };
  }
}
