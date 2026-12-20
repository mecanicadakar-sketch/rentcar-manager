import { useMemo, useState } from 'react';
import { useData } from '../context/Data';
import { useAuth } from '../context/Auth';
import { supabase, errMsg } from '../lib/supabase';
import type { Client } from '../lib/types';
import { Badge, Btn, Empty, Field, Modal, Table, inp, useUi } from '../components/ui';
import { PhotoField, StorageImg } from '../components/Media';
import { vName } from '../lib/logic';
import { diffDaysStr, fmtDT, fmtDate, money, todayStr } from '../lib/format';

/* eslint-disable-next-line @typescript-eslint/no-explicit-any */
type F = Record<string, any> & { docs: string[] };
export const emptyClient = (c?: Partial<Client>): F => ({ nombre: c?.nombre || '', cedula: c?.cedula || '', licencia: c?.licencia || '', lic_vence: c?.lic_vence || '', telefono: c?.telefono || '', whatsapp: c?.whatsapp || '', email: c?.email || '', direccion: c?.direccion || '', obs: c?.obs || '', docs: c?.docs || [] });

/** Formulario de cliente reutilizable (también se usa desde Reservas para crear un cliente desde una solicitud web). */
export function ClientModal({ client, initial, onClose, onSaved }: { client?: Client | null; initial?: Partial<Client>; onClose: () => void; onSaved: (id: string) => void }) {
  const { agencyId } = useAuth(); const { toast } = useUi(); const { reload } = useData();
  const [f, setF] = useState<F>(emptyClient(client || initial)); const [newId] = useState(() => crypto.randomUUID()); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  const save = async () => {
    setErr('');
    for (const [k, l] of [['nombre', 'Nombre completo'], ['cedula', 'Cédula'], ['licencia', 'Licencia de conducir'], ['lic_vence', 'Vencimiento de licencia'], ['telefono', 'Teléfono']]) if (!f[k].trim()) return setErr(`Completá el campo "${l}".`);
    if (f.email && !/^\S+@\S+\.\S+$/.test(f.email)) return setErr('El correo electrónico no es válido.');
    const row = { nombre: f.nombre.trim(), cedula: f.cedula.trim(), licencia: f.licencia.trim(), lic_vence: f.lic_vence, telefono: f.telefono.trim(), whatsapp: f.whatsapp.trim() || null, email: f.email.trim() || null, direccion: f.direccion.trim() || null, obs: f.obs.trim() || null, docs: f.docs };
    setBusy(true);
    const id = client?.id || newId;
    const { error } = client ? await supabase.from('clients').update(row).eq('id', id) : await supabase.from('clients').insert({ ...row, id });
    setBusy(false); if (error) return setErr(errMsg(error));
    toast('Cliente guardado'); await reload(); onSaved(id);
  };
  return (
    <Modal title={client ? 'Editar cliente' : 'Nuevo cliente'} wide onClose={onClose} footer={<><Btn variant="sec" onClick={onClose}>Cancelar</Btn><Btn disabled={busy} onClick={save}>Guardar</Btn></>}>
      {err && <div className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{err}</div>}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Nombre completo" req full><input className={inp} value={f.nombre} onChange={set('nombre')} /></Field>
        <Field label="Cédula" req><input className={inp} value={f.cedula} onChange={set('cedula')} /></Field><Field label="Licencia de conducir" req><input className={inp} value={f.licencia} onChange={set('licencia')} /></Field>
        <Field label="Vencimiento de licencia" req><input className={inp} type="date" value={f.lic_vence} onChange={set('lic_vence')} /></Field><Field label="Teléfono" req><input className={inp} value={f.telefono} onChange={set('telefono')} /></Field>
        <Field label="WhatsApp"><input className={inp} value={f.whatsapp} onChange={set('whatsapp')} /></Field><Field label="Correo electrónico"><input className={inp} type="email" value={f.email} onChange={set('email')} /></Field>
        <Field label="Dirección" full><input className={inp} value={f.direccion} onChange={set('direccion')} /></Field>
        <Field label="Fotografías de documentos (cédula y licencia)" full><PhotoField bucket="documentos" folder={`${agencyId}/${newId}`} value={f.docs} onChange={v => setF({ ...f, docs: v })} /></Field>
        <Field label="Observaciones" full><textarea className={inp} rows={2} value={f.obs} onChange={set('obs')} /></Field>
      </div>
    </Modal>
  );
}

export default function Clients() {
  const { clients, reservations, vehicles, reload } = useData(); const { can } = useAuth(); const { toast, confirm } = useUi();
  const edit = can('clientes', true); const [q, setQ] = useState(''); const [modal, setModal] = useState<{ c: Client | null } | null>(null); const [hist, setHist] = useState<Client | null>(null);
  const list = useMemo(() => clients.filter(c => !q || [c.nombre, c.cedula, c.telefono, c.whatsapp, c.email].join(' ').toLowerCase().includes(q.toLowerCase())).sort((a, b) => a.nombre.localeCompare(b.nombre)), [clients, q]);
  const del = async (c: Client) => {
    if (reservations.some(r => r.client_id === c.id)) return toast('Este cliente tiene alquileres en su historial y no se puede eliminar.', true);
    if (!(await confirm(`¿Eliminar a ${c.nombre}?`, 'Eliminar'))) return; const { error } = await supabase.from('clients').delete().eq('id', c.id); if (error) return toast(errMsg(error), true); toast('Cliente eliminado'); reload();
  };
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2"><input className={inp + ' !w-64'} placeholder="Buscar nombre, cédula, teléfono…" value={q} onChange={e => setQ(e.target.value)} /><div className="flex-1" />{edit && <Btn onClick={() => setModal({ c: null })}>+ Nuevo cliente</Btn>}</div>
      {list.length ? (
        <Table head={['Nombre', 'Cédula', 'Licencia', 'Teléfono', 'Alquileres', '']}>
          {list.map(c => { const k = c.lic_vence ? diffDaysStr(todayStr(), c.lic_vence) : null; const wa = (c.whatsapp || '').replace(/\D/g, ''); return (
            <tr key={c.id}>
              <td><b>{c.nombre}</b><div className="text-xs text-slate-500">{c.email}</div></td><td>{c.cedula}</td>
              <td>{c.licencia} {k !== null && (k < 0 ? <span className="rounded bg-red-100 px-1.5 text-xs text-red-800">vencida {fmtDate(c.lic_vence)}</span> : k <= 30 ? <span className="rounded bg-amber-100 px-1.5 text-xs text-amber-800">vence {fmtDate(c.lic_vence)}</span> : <span className="text-xs text-slate-500">{fmtDate(c.lic_vence)}</span>)}</td>
              <td>{c.telefono}{wa && <><br /><a className="text-xs text-green-700 underline" href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer">WhatsApp</a></>}</td>
              <td>{reservations.filter(r => r.client_id === c.id && r.tipo === 'alquiler' && r.estado !== 'Cancelada').length}</td>
              <td className="whitespace-nowrap text-right">{edit && <Btn size="sm" variant="sec" onClick={() => setModal({ c })}>Editar</Btn>} <Btn size="sm" variant="sec" onClick={() => setHist(c)}>Historial</Btn> {edit && <Btn size="sm" variant="sec" onClick={() => del(c)}>Eliminar</Btn>}</td>
            </tr>); })}
        </Table>
      ) : <Empty>{clients.length ? 'No hay clientes con esa búsqueda.' : 'Todavía no cargaste clientes.'}</Empty>}
      {modal && <ClientModal client={modal.c} onClose={() => setModal(null)} onSaved={() => setModal(null)} />}
      {hist && (
        <Modal title={`Historial · ${hist.nombre}`} wide onClose={() => setHist(null)}>
          {hist.docs.length > 0 && <div className="mb-4 flex flex-wrap gap-2">{hist.docs.map(p => <StorageImg key={p} bucket="documentos" path={p} className="h-24 w-32 rounded-lg border" />)}</div>}
          {(() => { const rs = reservations.filter(r => r.client_id === hist.id).sort((a, b) => b.inicio.localeCompare(a.inicio)); return rs.length ? <Table head={['Vehículo', 'Salida', 'Devolución', 'Estado', 'Total']}>{rs.map(r => <tr key={r.id}><td>{vName(vehicles.find(v => v.id === r.vehicle_id))}</td><td>{fmtDT(r.inicio)}</td><td>{fmtDT(r.fin)}</td><td><Badge text={r.estado} /></td><td>{money(r.precio_total, r.moneda)}</td></tr>)}</Table> : <p className="text-sm text-slate-400">Sin alquileres.</p>; })()}
          {hist.obs && <p className="mt-3 text-sm text-slate-500">Observaciones: {hist.obs}</p>}
        </Modal>
      )}
    </div>
  );
}
