import { useEffect, useState } from 'react';
import { useAuth } from '../context/Auth';
import { supabase, errMsg } from '../lib/supabase';
import { MODULOS, type AuditRow, type Permission, type Rol } from '../lib/types';
import SolicitudesClave from '../components/SolicitudesClave';
import UserManager from '../components/UserManager';
import { Btn, Card, Table, useUi } from '../components/ui';
import { fmtDT } from '../lib/format';

const ROLES: Rol[] = ['gerente', 'empleado', 'operador'];

export default function Users() {
  const { agencyId, profile } = useAuth(); const { toast } = useUi();
  const [perms, setPerms] = useState<Permission[]>([]); const [audit, setAudit] = useState<AuditRow[]>([]);
  const load = async () => {
    const p = await supabase.from('role_permissions').select('*'); setPerms((p.data as Permission[]) || []);
    const a = await supabase.from('audit_log').select('id,at,agency_id,user_email,tabla,accion,registro_id').order('at', { ascending: false }).limit(100); setAudit((a.data as AuditRow[]) || []);
  };
  useEffect(() => { load(); }, []);
  const get = (rol: Rol, m: string) => perms.find(p => p.rol === rol && p.modulo === m) || { rol, modulo: m, ver: false, editar: false };
  const change = async (rol: Rol, m: string, k: 'ver' | 'editar', v: boolean) => {
    const cur = get(rol, m); const next = { ...cur, [k]: v }; if (k === 'editar' && v) next.ver = true; if (k === 'ver' && !v) next.editar = false;
    const { error } = await supabase.from('role_permissions').upsert({ agency_id: agencyId, rol, modulo: m, ver: next.ver, editar: next.editar }, { onConflict: 'agency_id,rol,modulo' });
    if (error) return toast(errMsg(error), true);
    setPerms(ps => [...ps.filter(p => !(p.rol === rol && p.modulo === m)), { ...next, agency_id: agencyId }]);
  };
  return (
    <div className="space-y-5">
      <SolicitudesClave />
      <Card title="Usuarios de la agencia"><UserManager agencyId={agencyId} selfId={profile?.id} /></Card>
      <Card title="Permisos por rol"><p className="mb-2 text-xs text-slate-500">El administrador siempre tiene acceso total. Marcá qué puede ver y editar cada rol.</p>
        <Table head={['Módulo', ...ROLES.map(r => r[0].toUpperCase() + r.slice(1))]}>{MODULOS.map(m => <tr key={m.k}><td>{m.l}</td>{ROLES.map(r => { const p = get(r, m.k); return <td key={r}><label className="mr-3 text-xs"><input type="checkbox" checked={p.ver} onChange={e => change(r, m.k, 'ver', e.target.checked)} /> ver</label><label className="text-xs"><input type="checkbox" checked={p.editar} onChange={e => change(r, m.k, 'editar', e.target.checked)} /> editar</label></td>; })}</tr>)}</Table></Card>
      <Card title="Auditoría (últimos 100 movimientos)" right={<Btn size="sm" variant="sec" onClick={load}>Actualizar</Btn>}>
        {audit.length ? <Table head={['Fecha', 'Usuario', 'Acción', 'Tabla']}>{audit.map(a => <tr key={a.id}><td>{fmtDT(a.at)}</td><td>{a.user_email?.replace('@rentcar-manager.app', '') || '—'}</td><td>{a.accion}</td><td>{a.tabla}</td></tr>)}</Table> : <p className="text-sm text-slate-400">Sin registros.</p>}</Card>
    </div>
  );
}
