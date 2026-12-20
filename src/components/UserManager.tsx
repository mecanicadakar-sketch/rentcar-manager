import { useCallback, useEffect, useState } from 'react';
import { supabase, errMsg } from '../lib/supabase';
import { api } from '../lib/api';
import type { Profile, Rol } from '../lib/types';
import { Badge, Btn, Empty, Field, inp, Modal, Table, useUi } from './ui';

const ROLES: Rol[] = ['administrador', 'gerente', 'empleado', 'operador'];
export const genPassword = () => { const c = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'; const a = new Uint32Array(10); crypto.getRandomValues(a); return Array.from(a, x => c[x % c.length]).join(''); };

/** Lista y administra los usuarios de UNA agencia (usuario + contraseña). */
export default function UserManager({ agencyId, selfId }: { agencyId: string; selfId?: string }) {
  const { toast, confirm } = useUi();
  const [rows, setRows] = useState<Profile[]>([]);
  const [form, setForm] = useState<{ usuario: string; password: string; nombre: string; rol: Rol } | null>(null);
  const [pw, setPw] = useState<{ user: Profile; password: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => { const { data } = await supabase.from('profiles').select('*').eq('agency_id', agencyId).order('created_at'); setRows((data as Profile[]) || []); }, [agencyId]);
  useEffect(() => { load(); }, [load]);

  const run = async (fn: () => Promise<unknown>, ok: string) => { setBusy(true); try { await fn(); toast(ok); await load(); } catch (e) { toast((e as Error).message || errMsg(e), true); } setBusy(false); };

  return (
    <div>
      <div className="mb-3 flex justify-end"><Btn onClick={() => setForm({ usuario: '', password: genPassword(), nombre: '', rol: 'empleado' })}>+ Nuevo usuario</Btn></div>
      {rows.length ? (
        <Table head={['Usuario', 'Nombre', 'Rol', 'Estado', '']}>
          {rows.map(u => (
            <tr key={u.id}>
              <td className="font-mono text-xs">{u.usuario}</td><td>{u.nombre}</td>
              <td><select className={inp + ' !w-auto !py-1'} value={u.rol} disabled={u.id === selfId} onChange={e => run(async () => { const { error } = await supabase.from('profiles').update({ rol: e.target.value }).eq('id', u.id); if (error) throw error; }, 'Rol actualizado')}>{ROLES.map(r => <option key={r}>{r}</option>)}</select></td>
              <td><Badge text={u.activo ? 'Disponible' : 'Inactivo'} /> <span className="text-xs text-slate-500">{u.activo ? 'activo' : 'desactivado'}</span></td>
              <td className="whitespace-nowrap text-right">
                {u.id !== selfId && <Btn size="sm" variant="sec" onClick={() => run(async () => { const { error } = await supabase.from('profiles').update({ activo: !u.activo }).eq('id', u.id); if (error) throw error; }, u.activo ? 'Usuario desactivado' : 'Usuario activado')}>{u.activo ? 'Desactivar' : 'Activar'}</Btn>} <Btn size="sm" variant="sec" onClick={() => setPw({ user: u, password: genPassword() })}>Contraseña</Btn>
                {u.id !== selfId && <> <Btn size="sm" variant="sec" onClick={async () => { if (await confirm(`¿Eliminar al usuario "${u.usuario}"? Ya no podrá ingresar.`, 'Eliminar')) run(() => api('eliminar_usuario', { user_id: u.id }), 'Usuario eliminado'); }}>Eliminar</Btn></>}
              </td>
            </tr>
          ))}
        </Table>
      ) : <Empty>No hay usuarios.</Empty>}

      {form && (
        <Modal title="Nuevo usuario" onClose={() => setForm(null)} footer={<><Btn variant="sec" onClick={() => setForm(null)}>Cancelar</Btn><Btn disabled={busy} onClick={() => run(async () => { await api('crear_usuario', { ...form, agency_id: agencyId }); setForm(null); }, 'Usuario creado')}>Crear usuario</Btn></>}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Usuario (para ingresar)" req><input className={inp} value={form.usuario} autoCapitalize="none" onChange={e => setForm({ ...form, usuario: e.target.value.toLowerCase().replace(/[^a-z0-9._-]/g, '') })} placeholder="ej: maria.lopez" /></Field>
            <Field label="Nombre"><input className={inp} value={form.nombre} onChange={e => setForm({ ...form, nombre: e.target.value })} /></Field>
            <Field label="Contraseña (mín. 8)" req><div className="flex gap-1"><input className={inp} value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} /><Btn size="sm" variant="sec" onClick={() => setForm({ ...form, password: genPassword() })}>Generar</Btn></div></Field>
            <Field label="Rol"><select className={inp} value={form.rol} onChange={e => setForm({ ...form, rol: e.target.value as Rol })}>{ROLES.map(r => <option key={r}>{r}</option>)}</select></Field>
          </div>
          <p className="mt-3 text-xs text-slate-500">Anotá la contraseña ahora: después no se puede volver a ver, solo cambiar.</p>
        </Modal>
      )}
      {pw && (
        <Modal title={`Nueva contraseña · ${pw.user.usuario}`} onClose={() => setPw(null)} footer={<><Btn variant="sec" onClick={() => setPw(null)}>Cancelar</Btn><Btn disabled={busy} onClick={() => run(async () => { await api('cambiar_password', { user_id: pw.user.id, password: pw.password }); setPw(null); }, 'Contraseña cambiada')}>Guardar</Btn></>}>
          <Field label="Nueva contraseña (mín. 8)"><div className="flex gap-1"><input className={inp} value={pw.password} onChange={e => setPw({ ...pw, password: e.target.value })} /><Btn size="sm" variant="sec" onClick={() => setPw({ ...pw, password: genPassword() })}>Generar</Btn></div></Field>
        </Modal>
      )}
    </div>
  );
}
