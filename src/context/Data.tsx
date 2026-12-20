import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { supabase } from '../lib/supabase';
import type { Client, Expense, Incident, Payment, Reservation, Settings, Vehicle } from '../lib/types';
import type { Data } from '../lib/logic';
import { useAuth } from './Auth';

const DEFAULT_SETTINGS: Settings = { id: 1, agencia: {}, tipo_cambio: 7300, contrato_plantilla: null, politicas: {}, mensajes: {} };
interface DataCtx extends Data { loading: boolean; reload: () => Promise<void> }
const Ctx = createContext<DataCtx>(null as unknown as DataCtx);
export const useData = () => useContext(Ctx);

const TABLES = ['vehicles', 'clients', 'reservations', 'payments', 'expenses', 'incidents', 'settings'] as const;

export function DataProvider({ children }: { children: ReactNode }) {
  const { profile } = useAuth();
  const [d, setD] = useState<Data>({ vehicles: [], clients: [], reservations: [], payments: [], expenses: [], incidents: [], settings: DEFAULT_SETTINGS });
  const [loading, setLoading] = useState(true);
  const timer = useRef<number | undefined>(undefined);

  const load = useCallback(async () => {
    const get = async <T,>(t: string): Promise<T[]> => { const { data, error } = await supabase.from(t).select('*').range(0, 9999); return error ? [] : (data as T[]); };
    const [vehicles, clients, reservations, payments, expenses, incidents, st] = await Promise.all([
      get<Vehicle>('vehicles'), get<Client>('clients'), get<Reservation>('reservations'), get<Payment>('payments'), get<Expense>('expenses'), get<Incident>('incidents'), get<Settings>('settings')
    ]);
    setD({ vehicles, clients, reservations: reservations.map(r => ({ ...r, recargos: r.recargos || [], historial: r.historial || [], avisos: r.avisos || {} })), payments, expenses, incidents, settings: st[0] ? { ...DEFAULT_SETTINGS, ...st[0], agencia: st[0].agencia || {}, politicas: st[0].politicas || {}, mensajes: st[0].mensajes || {} } : DEFAULT_SETTINGS });
    setLoading(false);
  }, []);

  useEffect(() => {
    if (!profile?.activo) return;
    load();
    const ch = supabase.channel('rcm-' + Math.random().toString(36).slice(2));
    TABLES.forEach(t => ch.on('postgres_changes', { event: '*', schema: 'public', table: t }, () => { window.clearTimeout(timer.current); timer.current = window.setTimeout(load, 250); }));
    ch.subscribe();
    return () => { window.clearTimeout(timer.current); supabase.removeChannel(ch); };
  }, [profile?.id, profile?.activo, load]);

  const value = useMemo(() => ({ ...d, loading, reload: load }), [d, loading, load]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
