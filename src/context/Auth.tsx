import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import type { Agency, Permission, Profile } from '../lib/types';
import { todayStr } from '../lib/format';

interface AuthCtx {
  session: Session | null; profile: Profile | null; agency: Agency | null; isSuper: boolean; loading: boolean;
  /** La agencia está deshabilitada (falta de pago) o venció su plazo. */
  blocked: boolean; agencyId: string;
  can: (modulo: string, editar?: boolean) => boolean; signOut: () => Promise<void>; refresh: () => Promise<void>;
}
const Ctx = createContext<AuthCtx>(null as unknown as AuthCtx);
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [agency, setAgency] = useState<Agency | null>(null);
  const [perms, setPerms] = useState<Permission[]>([]);
  const [isSuper, setIsSuper] = useState(false);
  const [loading, setLoading] = useState(true);

  const loadProfile = useCallback(async (uid: string | undefined) => {
    if (!uid) { setProfile(null); setAgency(null); setPerms([]); setIsSuper(false); return; }
    const { data: sup } = await supabase.rpc('is_super_admin');
    setIsSuper(sup === true);
    const { data: p } = await supabase.from('profiles').select('*').eq('id', uid).maybeSingle();
    setProfile((p as Profile) || null);
    if (p) {
      const pr = p as Profile;
      const [{ data: a }, { data: rp }] = await Promise.all([
        supabase.from('agencies').select('*').eq('id', pr.agency_id).maybeSingle(),
        supabase.from('role_permissions').select('*').eq('agency_id', pr.agency_id).eq('rol', pr.rol)
      ]);
      setAgency((a as Agency) || null); setPerms((rp as Permission[]) || []);
    } else { setAgency(null); setPerms([]); }
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => { setSession(data.session); await loadProfile(data.session?.user.id); setLoading(false); });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => { setSession(s); setTimeout(() => loadProfile(s?.user.id), 0); });
    return () => sub.subscription.unsubscribe();
  }, [loadProfile]);

  // Si el administrador general deshabilita la agencia, el cambio llega en vivo.
  useEffect(() => {
    if (!agency?.id) return;
    const ch = supabase.channel('agency-' + agency.id).on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'agencies', filter: `id=eq.${agency.id}` }, p => setAgency(p.new as Agency)).subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [agency?.id]);

  const blocked = !!agency && (!agency.activa || (!!agency.vence && agency.vence < todayStr()));
  const value = useMemo<AuthCtx>(() => ({
    session, profile, agency, isSuper, loading, blocked, agencyId: profile?.agency_id || '',
    can: (m, editar = false) => !!profile?.activo && !blocked && perms.some(p => p.modulo === m && (editar ? p.editar : p.ver || p.editar)),
    signOut: async () => { await supabase.auth.signOut(); },
    refresh: async () => loadProfile(session?.user.id)
  }), [session, profile, agency, isSuper, perms, loading, blocked, loadProfile]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
