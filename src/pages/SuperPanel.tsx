import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase, errMsg } from '../lib/supabase';
import { api } from '../lib/api';
import { useAuth } from '../context/Auth';
import type { Agency, AgencyResumen } from '../lib/types';
import { Badge, Btn, Card, Empty, Field, Kpi, Modal, Table, inp, useUi } from '../components/ui';
import EnviarDatos, { type DatosAcceso } from '../components/EnviarDatos';
import SolicitudesClave from '../components/SolicitudesClave';
import UserManager, { genPassword } from '../components/UserManager';
import { fmtDT, fmtDate, todayStr } from '../lib/format';

const slugify = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 38);
const estadoDe = (a: Agency) => (!a.activa ? 'Deshabilitada' : a.vence && a.vence < todayStr() ? 'Vencida' : 'Habilitada');

export default function SuperPanel() {
  const { session, signOut } = useAuth(); const { toast, confirm } = useUi();
  const [agencies, setAgencies] = useState<Agency[]>([]); const [res, setRes] = useState<Record<string, AgencyResumen>>({});
  const [loading, setLoading] = useState(true);
  const [nueva, setNueva] = useState<null | Record<string, string>>(null);
  const [edit, setEdit] = useState<Agency | null>(null);
  const [datos, setDatos] = useState<DatosAcceso | null>(null);
  const [usersOf, setUsersOf] = useState<Agency | null>(null);
  const [gps, setGps] = useState<null | { a: Agency; url: string; token: string; activo: boolean; ya: boolean }>(null);
  const [busy, setBusy] = useState(false); const [q, setQ] = useState('');

  const load = useCallback(async () => {
    const [{ data: a }, { data: r }] = await Promise.all([supabase.from('agencies').select('*').order('created_at', { ascending: false }), supabase.rpc('super_resumen')]);
    setAgencies((a as Agency[]) || []); setRes(Object.fromEntries(((r as AgencyResumen[]) || []).map(x => [x.agency_id, x]))); setLoading(false);
  }, []);
  useEffect(() => { load(); }, [load]);

  const list = useMemo(() => agencies.filter(a => !q || (a.nombre + a.slug).toLowerCase().includes(q.toLowerCase())), [agencies, q]);
  const hab = agencies.filter(a => estadoDe(a) === 'Habilitada').length;

  const toggle = async (a: Agency) => {
    const des = a.activa;
    if (!(await confirm(des ? `¿Deshabilitar "${a.nombre}"? Sus usuarios no podrán ingresar hasta que la vuelvas a habilitar. Sus datos se conservan.` : `¿Habilitar "${a.nombre}"?`, des ? 'Deshabilitar' : 'Habilitar', des))) return;
    const { error } = await supabase.from('agencies').update({ activa: !des }).eq('id', a.id);
    if (error) return toast(errMsg(error), true); toast(des ? 'Agencia deshabilitada' : 'Agencia habilitada'); load();
  };
  const crear = async () => {
    if (!nueva) return; setBusy(true);
    try { await api('crear_agencia', nueva); toast('Agencia creada'); setDatos({ empresa: nueva.nombre, usuario: nueva.usuario, password: nueva.password, nombre: nueva.nombre_admin, telefono: nueva.contacto }); setNueva(null); load(); } catch (e) { toast((e as Error).message, true); }
    setBusy(false);
  };
  const guardar = async () => {
    if (!edit) return; setBusy(true);
    const { error } = await supabase.from('agencies').update({ nombre: edit.nombre, vence: edit.vence || null, contacto: edit.contacto, nota: edit.nota, max_vehiculos: edit.max_vehiculos ?? null }).eq('id', edit.id);
    setBusy(false); if (error) return toast(errMsg(error), true); toast('Agencia actualizada'); setEdit(null); load();
  };
  const link = (a: Agency) => `${window.location.origin}/reservar/${a.slug}`;

  return (
    <div className="min-h-full bg-[#f3f5f9]">
      <header className="flex items-center gap-3 bg-navy px-5 py-4 text-white">
        <img src="/logo-oscuro.png" alt="RentCar" className="h-20 w-auto" />
        <div className="flex-1 leading-tight"><b className="tracking-widest">RENTCAR MANAGER</b><small className="block text-xs text-slate-300">Administrador general · {session?.user.email}</small></div>
        <button onClick={signOut} className="rounded-lg border border-white/30 px-3 py-1.5 text-sm hover:bg-white/10">Cerrar sesión</button>
      </header>
      <main className="mx-auto max-w-6xl p-4 lg:p-6">
        <div className="mb-4"><SolicitudesClave nombres={Object.fromEntries(agencies.map(a => [a.id, a.nombre]))} /></div>
        <div className="mb-4 grid gap-3 sm:grid-cols-3"><Kpi label="Agencias" value={agencies.length} /><Kpi label="Habilitadas" value={hab} tone="green" /><Kpi label="Deshabilitadas o vencidas" value={agencies.length - hab} tone="red" /></div>
        <div className="mb-3 flex flex-wrap items-center gap-2"><input className={inp + ' !w-64'} placeholder="Buscar agencia…" value={q} onChange={e => setQ(e.target.value)} /><div className="flex-1" /><Btn onClick={() => setNueva({ nombre: '', slug: '', contacto: '', vence: '', usuario: '', nombre_admin: '', password: genPassword() })}>+ Nueva agencia</Btn></div>
        {loading ? <div className="p-8 text-center text-slate-500">Cargando…</div> : list.length ? (
          <Table head={['Agencia', 'Estado', 'Paga hasta', 'Usuarios', 'Vehículos habilitados', 'Reservas', 'Última actividad', '']}>
            {list.map(a => { const r = res[a.id]; const e = estadoDe(a); return (
              <tr key={a.id}>
                <td><b>{a.nombre}</b><br /><span className="font-mono text-xs text-slate-500">{a.slug}</span>{a.contacto && <div className="text-xs text-slate-500">{a.contacto}</div>}</td>
                <td><Badge text={e === 'Habilitada' ? 'Disponible' : e === 'Vencida' ? 'Pendiente' : 'En taller'} /> <span className="text-xs">{e}</span></td>
                <td>{a.vence ? fmtDate(a.vence) : <span className="text-slate-400">sin límite</span>}</td>
                <td>{r?.usuarios ?? 0}</td><td className={a.max_vehiculos != null && (r?.vehiculos_habilitados ?? 0) >= a.max_vehiculos ? 'font-bold text-red-600' : ''}>{r?.vehiculos_habilitados ?? 0}{a.max_vehiculos != null ? ` / ${a.max_vehiculos}` : <span className="text-xs text-slate-400"> (sin límite)</span>}</td><td>{r?.reservas ?? 0}</td><td className="text-xs text-slate-500">{r?.ultima_actividad ? fmtDT(r.ultima_actividad) : '-'}</td>
                <td className="whitespace-nowrap text-right">
                  <Btn size="sm" variant={a.activa ? 'danger' : 'primary'} onClick={() => toggle(a)}>{a.activa ? 'Deshabilitar' : 'Habilitar'}</Btn>{' '}
                  <Btn size="sm" variant="sec" onClick={() => setUsersOf(a)}>Usuarios</Btn>{' '}
                  <Btn size="sm" variant="sec" onClick={async () => { try { const r = await api('gps_estado', { agency_id: a.id }); setGps({ a, url: r.url || '', token: '', activo: r.activo !== false, ya: r.configurado === true }); } catch (e) { toast((e as Error).message, true); } }}>GPS</Btn>{' '}
                  <Btn size="sm" variant="sec" onClick={() => setEdit(a)}>Editar</Btn>{' '}
                  <Btn size="sm" variant="sec" onClick={() => navigator.clipboard?.writeText(link(a)).then(() => toast('Link de reservas copiado'))}>Link</Btn>
                </td>
              </tr>); })}
          </Table>
        ) : <Empty>Todavía no creaste agencias. Usá "Nueva agencia".</Empty>}
        <Card className="mt-5" title="Cómo funciona"><ul className="list-disc space-y-1 pl-5 text-sm text-slate-600">
          <li><b>Deshabilitar</b> bloquea el ingreso de todos los usuarios de esa agencia al instante; los datos se conservan.</li>
          <li><b>Paga hasta</b>: si cargás una fecha, la agencia se bloquea sola al pasar ese día. Al cobrar, extendé la fecha.</li>
          <li>Cada agencia tiene su página pública de reservas en <span className="font-mono">/reservar/identificador</span> (botón Link).</li>
        </ul></Card>
      </main>

      {nueva && (
        <Modal title="Nueva agencia" wide onClose={() => setNueva(null)} footer={<><Btn variant="sec" onClick={() => setNueva(null)}>Cancelar</Btn><Btn disabled={busy} onClick={crear}>Crear agencia</Btn></>}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Nombre de la agencia" req><input className={inp} value={nueva.nombre} onChange={e => setNueva({ ...nueva, nombre: e.target.value, slug: nueva.slug && nueva.slug !== slugify(nueva.nombre) ? nueva.slug : slugify(e.target.value) })} /></Field>
            <Field label="Identificador del link (sin espacios)" req><input className={inp} value={nueva.slug} onChange={e => setNueva({ ...nueva, slug: slugify(e.target.value) })} /></Field>
            <Field label="Contacto (teléfono / correo)"><input className={inp} value={nueva.contacto} onChange={e => setNueva({ ...nueva, contacto: e.target.value })} /></Field>
            <Field label="Paga hasta (opcional)"><input className={inp} type="date" value={nueva.vence} onChange={e => setNueva({ ...nueva, vence: e.target.value })} /></Field>
            <Field label="Límite de vehículos (vacío = sin límite)"><input className={inp} type="number" min={0} inputMode="numeric" value={nueva.max_vehiculos || ''} onChange={e => setNueva({ ...nueva, max_vehiculos: e.target.value })} /></Field>
            <h5 className="mt-2 text-xs font-bold uppercase tracking-widest text-brand-dark sm:col-span-2">Usuario administrador de la agencia</h5>
            <Field label="Usuario" req><input className={inp} value={nueva.usuario} autoCapitalize="none" onChange={e => setNueva({ ...nueva, usuario: e.target.value.toLowerCase().replace(/[^a-z0-9._-]/g, '') })} placeholder="ej: agencia.centro" /></Field>
            <Field label="Nombre del responsable"><input className={inp} value={nueva.nombre_admin} onChange={e => setNueva({ ...nueva, nombre_admin: e.target.value })} /></Field>
            <Field label="Contraseña (mín. 8)" req full><div className="flex gap-1"><input className={inp} value={nueva.password} onChange={e => setNueva({ ...nueva, password: e.target.value })} /><Btn size="sm" variant="sec" onClick={() => setNueva({ ...nueva, password: genPassword() })}>Generar</Btn></div></Field>
          </div>
          <p className="mt-3 text-xs text-slate-500">Anotá el usuario y la contraseña para enviárselos a la agencia: después la contraseña no se puede volver a ver, solo cambiar.</p>
        </Modal>
      )}
      {edit && (
        <Modal title={`Editar · ${edit.nombre}`} onClose={() => setEdit(null)} footer={<><Btn variant="sec" onClick={() => setEdit(null)}>Cancelar</Btn><Btn disabled={busy} onClick={guardar}>Guardar</Btn></>}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Nombre" full><input className={inp} value={edit.nombre} onChange={e => setEdit({ ...edit, nombre: e.target.value })} /></Field>
            <Field label="Paga hasta"><input className={inp} type="date" value={edit.vence || ''} onChange={e => setEdit({ ...edit, vence: e.target.value || null })} /></Field>
            <Field label="Límite de vehículos habilitados (vacío = sin límite)"><input className={inp} type="number" min={0} inputMode="numeric" value={edit.max_vehiculos ?? ''} onChange={e => setEdit({ ...edit, max_vehiculos: e.target.value === '' ? null : Math.max(0, Math.floor(Number(e.target.value))) })} /></Field>
            <Field label="Contacto"><input className={inp} value={edit.contacto || ''} onChange={e => setEdit({ ...edit, contacto: e.target.value })} /></Field>
            <Field label="Notas internas (pagos, acuerdos)" full><textarea className={inp} rows={3} value={edit.nota || ''} onChange={e => setEdit({ ...edit, nota: e.target.value })} /></Field>
          </div>
        </Modal>
      )}
      {gps && (
        <Modal title={`Rastreo GPS · ${gps.a.nombre}`} onClose={() => setGps(null)} footer={<>{gps.ya && <Btn variant="danger" onClick={async () => { if (!(await confirm('¿Quitar el rastreo GPS de esta agencia?', 'Quitar'))) return; try { await api('gps_guardar', { agency_id: gps.a.id, quitar: true }); toast('Rastreo GPS quitado'); setGps(null); } catch (e) { toast((e as Error).message, true); } }}>Quitar</Btn>}<Btn variant="sec" onClick={() => setGps(null)}>Cancelar</Btn><Btn disabled={busy} onClick={async () => { setBusy(true); try { const r = await api('gps_guardar', { agency_id: gps.a.id, url: gps.url, token: gps.token, activo: gps.activo }); const p = r.prueba as { ok: boolean; dispositivos?: number; mensaje?: string }; if (p?.ok) toast(`Guardado. Conexión correcta: ${p.dispositivos} dispositivo(s) en Traccar.`); else toast(`Guardado, pero la prueba falló: ${p?.mensaje}`, true); setGps(null); } catch (e) { toast((e as Error).message, true); } setBusy(false); }}>Guardar y probar</Btn></>}>
          <div className="grid gap-3">
            <Field label="Dirección del servidor Traccar (https://…)" full><input className={inp} type="url" name="traccar_url" autoComplete="off" placeholder="https://demo.traccar.org" value={gps.url} onChange={e => setGps({ ...gps, url: e.target.value })} /></Field>
            <Field label={gps.ya ? 'Token de Traccar (dejalo vacío para conservar el actual)' : 'Token de Traccar'} full><input className={inp} type="text" name="traccar_token" autoComplete="off" spellCheck={false} style={{ WebkitTextSecurity: 'disc' } as React.CSSProperties} value={gps.token} onChange={e => setGps({ ...gps, token: e.target.value })} /></Field>
            <label className="text-sm"><input type="checkbox" checked={gps.activo} onChange={e => setGps({ ...gps, activo: e.target.checked })} /> Rastreo activo para esta agencia</label>
            <p className="text-xs text-slate-500">El token se genera en Traccar: Ajustes → Preferencias → Token. Se guarda solo en el servidor y nunca se muestra. Cada vehículo se vincula por su IMEI (Flota → editar → Rastreo GPS).</p>
          </div>
        </Modal>
      )}
      {datos && <EnviarDatos d={datos} onClose={() => setDatos(null)} />}
      {usersOf && <Modal title={`Usuarios · ${usersOf.nombre}`} wide onClose={() => setUsersOf(null)}><UserManager agencyId={usersOf.id} /></Modal>}
    </div>
  );
}
