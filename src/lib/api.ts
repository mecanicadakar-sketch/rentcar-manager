import { supabase } from './supabase';

export const LOGIN_DOMAIN = 'rentcar-manager.app';
export const toEmail = (usuario: string) => `${usuario.trim().toLowerCase()}@${LOGIN_DOMAIN}`;

/** Llama a las funciones del servidor (/api/manage) con la sesión actual. */
export async function api(action: string, body: Record<string, unknown> = {}): Promise<Record<string, any>> {
  const { data } = await supabase.auth.getSession();
  const r = await fetch('/api/manage', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${data.session?.access_token || ''}` }, body: JSON.stringify({ action, ...body }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'No se pudo completar la acción.');
  return j;
}
