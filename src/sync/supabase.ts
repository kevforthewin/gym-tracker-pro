/**
 * Supabase-Anbindung. Ohne VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY läuft die App im lokalen Modus.
 * Der anon key ist bewusst öffentlich (steckt in jeder Supabase-Web-App) – geschützt wird über RLS.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { RemoteApi } from './engine';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

/**
 * Passwort-Link aus der Mail: Supabase hängt die Tokens an die URL (#access_token=…&type=recovery bzw.
 * #error=…). Vor dem Erzeugen des Clients herausnehmen, damit HashRouter und der PKCE-Client sie nicht
 * fehlinterpretieren. Ausgewertet wird das in PasswordRecovery.
 */
export type RecoveryParams = { accessToken: string; refreshToken: string } | { error: string };
export const recoveryFromUrl: RecoveryParams | null = (() => {
  if (typeof window === 'undefined') return null;
  const h = window.location.hash;
  if (!/access_token=|error_description=/.test(h)) return null;
  const p = new URLSearchParams(h.replace(/^#\/?/, ''));
  window.history.replaceState(null, '', window.location.pathname + window.location.search + '#/');
  if (p.get('error_description')) return { error: p.get('error_code') === 'otp_expired' ? 'expired' : p.get('error_description')! };
  if (p.get('type') !== 'recovery' || !p.get('access_token') || !p.get('refresh_token')) return null;
  return { accessToken: p.get('access_token')!, refreshToken: p.get('refresh_token')! };
})();

/**
 * Wegwerf-Client für „Passwort vergessen“: Implicit-Flow, damit der Link aus der Mail auch in einem
 * anderen Browser funktioniert (z. B. Safari statt der installierten App) – PKCE bräuchte den
 * Schlüssel aus dem Speicher des anfragenden Browsers.
 */
export const recoveryClient = () =>
  url && key ? createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, flowType: 'implicit' } }) : null;

export const supabase: SupabaseClient | null =
  url && key ? createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' } }) : null;

export const cloudEnabled = !!supabase;

const SHARED_REMOTE = new Set(['manufacturers', 'equipment_models', 'exercises', 'gyms', 'gym_machines']);

export function supabaseRemote(client: SupabaseClient): RemoteApi {
  return {
    async upsert(table, rows) {
      const { error } = await client.from(table).upsert(rows, { onConflict: 'id' });
      if (error) throw new Error(error.message);
    },
    async pull(table, since, limit) {
      const query = (name: string) => {
        let q = client.from(name).select('*').order('server_updated_at', { ascending: true }).limit(limit);
        if (since) q = q.gt('server_updated_at', since);
        return q;
      };
      // geteilte Tabellen über die Sicht *_pub lesen (verbirgt, wer etwas angelegt hat);
      // fehlt die Sicht noch (Migration 0017 nicht ausgeführt), direkt aus der Tabelle
      let { data, error } = await query(SHARED_REMOTE.has(table) ? `${table}_pub` : table);
      if (error && SHARED_REMOTE.has(table) && (error.code === 'PGRST205' || error.code === '42P01')) ({ data, error } = await query(table));
      if (error) throw new Error(error.message);
      return data ?? [];
    },
  };
}
