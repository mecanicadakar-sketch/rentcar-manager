import { useCallback, useEffect, useState } from 'react';
import { supabase, errMsg } from '../lib/supabase';
import { api } from '../lib/api';
import type { Profile, Rol } from '../lib/types';
import EnviarDatos, { type DatosAcceso } from './EnviarDatos';
import { Badge, Btn, Empty, Field, inp, Modal, Table, useUi } from './ui';

const ROLES: Rol[] = ['administrador', 'gerente', 'empleado', 'operador'];
/** Código fácil de dictar: 3 letras mayúsculas + 5 números (ej. KPT48273). Sin letras/números que se confunden (I, O, 0, 1). */
export const genPassword = () => { const L = 'ABCDEFGHJKLMNPQRSTUVWXYZ', N = '23456789'; const a = new Uint32Array(8); crypto.getRandomValues(a); return Array.from(a, (x, i) => (i < 3 ? L[x % L.length] : N[x % N.length])).join(''); };

/** Lista y administra los usuarios de UNA agencia (usuario + contraseña). */
export default function UserManager({ agencyId, selfId }: { agencyId: string; selfId?: string }) {
  const { toast, confirm } = useUi();
  const [rows, setRows] = useState<Profile[]>([]);
  const [form, setForm] = useState<{ usuario: string; password: string; nombre: string; rol: Rol } | null>(null);
  const [pw, setPw] = useState<{ user: Profile; password: string } | null>(null);
  const [busy, setBusy] = useState(false); const [empresa, setEmpresa] = useState(''); const [datos, setDatos] = useState<DatosAcceso | null>(null); const [env, setEnv] = useState<{ user: Profile; password: string } | null>(null);

  const load = useCallback(async () => { const { data } = await supabase.from('profiles').select('*').eq('agency_id', agencyId).order('created_at'); setRows((data as Profile[]) || []); }, [agencyId]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { supabase.from('agencies').select('nombre').eq('id', agencyId).maybeSingle().then(({ data }) => setEmpresa((data as { nombre?: string } | null)?.nombre || '')); }, [agencyId]);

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
                {u.id !== selfId && <Btn size="sm" variant="sec" onClick={() => run(async () => { const { error } = await supabase.from('profiles').update({ activo: !u.activo }).eq('id', u.id); if (error) throw error; }, u.activo ? 'Usuario desactivado' : 'Usuario activado')}>{u.activo ? 'Desactivar' : 'Activar'}</Btn>} <Btn size="sm" variant="sec" onClick={() => setPw({ user: u, password: genPassword() })}>Contraseña</Btn> <Btn size="sm" variant="sec" onClick={() => setEnv({ user: u, password: genPassword() })}>Enviar datos</Btn>
                {u.id !== selfId && <> <Btn size="sm" variant="sec" onClick={async () => { if (await confirm(`¿Eliminar al usuario "${u.usuario}"? Ya no podrá ingresar.`, 'Eliminar')) run(() => api('eliminar_usuario', { user_id: u.id }), 'Usuario eliminado'); }}>Eliminar</Btn></>}
              </td>
            </tr>
          ))}
        </Table>
      ) : <Empty>No hay usuarios.</Empty>}

      {form && (
        <Modal title="Nuevo usuario" onClose={() => setForm(null)} footer={<><Btn variant="sec" onClick={() => setForm(null)}>Cancelar</Btn><Btn disabled={busy} onClick={() => run(async () => { await api('crear_usuario', { ...form, agency_id: agencyId }); setDatos({ empresa, usuario: form.usuario, password: form.password, nombre: form.nombre }); setForm(null); }, 'Usuario creado')}>Crear usuario</Btn></>}>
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
      {env && (
        <Modal title={`Enviar datos · ${env.user.usuario}`} onClose={() => setEnv(null)} footer={<><Btn variant="sec" onClick={() => setEnv(null)}>Cancelar</Btn><Btn disabled={busy} onClick={() => run(async () => { await api('cambiar_password', { user_id: env.user.id, password: env.password }); setDatos({ empresa, usuario: env.user.usuario, password: env.password, nombre: env.user.nombre || '' }); setEnv(null); }, 'Clave nueva generada')}>Generar y continuar</Btn></>}>
          <p className="mb-3 text-sm text-slate-600">Por seguridad las claves no se pueden ver. Para enviarle sus datos se pone una <b>clave nueva</b> (la anterior deja de funcionar).</p>
          <Field label="Nueva clave (mín. 8)"><div className="flex gap-1"><input className={inp} value={env.password} onChange={e => setEnv({ ...env, password: e.target.value })} /><Btn size="sm" variant="sec" onClick={() => setEnv({ ...env, password: genPassword() })}>Generar</Btn></div></Field>
        </Modal>
      )}
      {datos && <EnviarDatos d={datos} onClose={() => setDatos(null)} />}
    </div>
  );
}
