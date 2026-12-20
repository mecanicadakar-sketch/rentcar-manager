import { useMemo, useState } from 'react';
import { useData } from '../context/Data';
import { useAuth } from '../context/Auth';
import { supabase, errMsg } from '../lib/supabase';
import type { EstadoReserva, Moneda, Reservation, TipoReserva } from '../lib/types';
import { Badge, Btn, Empty, Field, Modal, Table, inp, useUi } from '../components/ui';
import { Timeline, clsOf } from '../components/Timeline';
import PaymentForm from '../components/PaymentForm';
import CheckForm from '../components/CheckForm';
import Recargos from '../components/Recargos';
import ExtenderForm from '../components/ExtenderForm';
import { ClientModal } from './Clients';
import { addDaysStr, fmtDT, fmtN, fromLocalInput, money, todayStr, toLocalInput } from '../lib/format';
import { calcPrecio, cName, conv, resumenPago, vName } from '../lib/logic';
import { contratoPDF, inspeccionPDF } from '../lib/pdf';
import { MoneyInput } from '../components/NumInput';

const ESTADOS: EstadoReserva[] = ['Pendiente', 'Confirmada', 'Activa', 'Finalizada', 'Cancelada'];
interface RF { id?: string; tipo: TipoReserva; estado: EstadoReserva; vehicle_id: string; client_id: string; inicio: string; fin: string; moneda: Moneda; precio_total: string; garantia_prevista: string; obs: string; touched: boolean }

export default function Reservations() {
  const d = useData(); const { can } = useAuth(); const { toast, confirm } = useUi();
  const edit = can('reservas', true); const editIns = can('inspecciones', true) || edit; const tc = d.settings.tipo_cambio;
  const [tab, setTab] = useState<'cal' | 'list'>('cal'); const [start, setStart] = useState(addDaysStr(todayStr(), -1)); const [span, setSpan] = useState(14);
  const [q, setQ] = useState(''); const [fe, setFe] = useState('');
  const [form, setForm] = useState<RF | null>(null); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const [detail, setDetail] = useState<string | null>(null); const [check, setCheck] = useState<{ id: string; mode: 'out' | 'in' } | null>(null);
  const [pay, setPay] = useState<string | null>(null); const [ext, setExt] = useState<string | null>(null); const [clientFor, setClientFor] = useState<string | null>(null); const [link, setLink] = useState('');

  const blank = (o: Partial<RF> = {}): RF => ({ tipo: 'alquiler', estado: 'Confirmada', vehicle_id: '', client_id: '', inicio: todayStr() + 'T09:00', fin: addDaysStr(todayStr(), 1) + 'T09:00', moneda: 'PYG', precio_total: '', garantia_prevista: '', obs: '', touched: false, ...o });
  const recalc = (f: RF): RF => {
    if (f.touched || f.tipo !== 'alquiler' || !f.vehicle_id || !f.inicio || !f.fin) return f;
    const p = calcPrecio(d.vehicles.find(v => v.id === f.vehicle_id), fromLocalInput(f.inicio), fromLocalInput(f.fin));
    return { ...f, precio_total: String(Math.round(conv(p, 'PYG', f.moneda, tc) * 100) / 100) };
  };
  const upd = (patch: Partial<RF>) => form && setForm(recalc({ ...form, ...patch }));
  const openNew = (o: Partial<RF> = {}) => { if (!d.vehicles.length) return toast('Primero cargá al menos un vehículo.', true); if (o.tipo !== 'bloqueo' && o.tipo !== 'mantenimiento' && !d.clients.length) return toast('Primero cargá al menos un cliente.', true); setErr(''); setForm(recalc(blank(o))); };
  const openEdit = (r: Reservation) => { setDetail(null); setErr(''); setForm({ id: r.id, tipo: r.tipo, estado: r.estado, vehicle_id: r.vehicle_id, client_id: r.client_id || '', inicio: toLocalInput(r.inicio), fin: toLocalInput(r.fin), moneda: r.moneda, precio_total: String(r.precio_total), garantia_prevista: String(r.garantia_prevista || ''), obs: r.obs || '', touched: true }); };

  const save = async () => {
    if (!form) return; setErr(''); const alq = form.tipo === 'alquiler';
    if (!form.vehicle_id) return setErr('Elegí un vehículo.'); if (!form.inicio || !form.fin) return setErr('Indicá fecha y hora de salida y de devolución.');
    const ini = fromLocalInput(form.inicio), fin = fromLocalInput(form.fin); if (fin <= ini) return setErr('La devolución debe ser posterior a la salida.');
    if (alq && !form.client_id) return setErr('Elegí un cliente.');
    const v = d.vehicles.find(x => x.id === form.vehicle_id); if (alq && ['Confirmada', 'Activa'].includes(form.estado) && v?.estado === 'Inactivo') return setErr('El vehículo está inactivo.');
    const row = { vehicle_id: form.vehicle_id, client_id: alq ? form.client_id : null, tipo: form.tipo, estado: alq ? form.estado : form.estado === 'Cancelada' ? 'Cancelada' : 'Confirmada', inicio: ini, fin, moneda: alq ? form.moneda : 'PYG', precio_total: alq ? Number(form.precio_total) || 0 : 0, garantia_prevista: alq ? Number(form.garantia_prevista) || 0 : 0, obs: form.obs || null };
    setBusy(true);
    const { error } = form.id ? await supabase.from('reservations').update(row).eq('id', form.id) : await supabase.from('reservations').insert({ ...row, origen: 'panel' });
    setBusy(false); if (error) return setErr(errMsg(error));
    toast('Reserva guardada'); setForm(null); d.reload();
  };
  const patch = async (id: string, p: Record<string, unknown>, ok: string) => { const { error } = await supabase.from('reservations').update(p).eq('id', id); if (error) return toast(errMsg(error), true); toast(ok); d.reload(); };
  const cancel = async (r: Reservation) => { if (await confirm('¿Cancelar esta reserva? El vehículo quedará libre para esas fechas.', 'Cancelar reserva')) patch(r.id, { estado: 'Cancelada' }, 'Reserva cancelada'); };
  const del = async (r: Reservation) => {
    if (d.payments.some(p => p.reservation_id === r.id)) return toast('Esta reserva tiene pagos registrados. Cancelala en lugar de eliminarla.', true);
    if (!(await confirm('¿Eliminar esta reserva definitivamente?', 'Eliminar'))) return;
    const { error } = await supabase.from('reservations').delete().eq('id', r.id); if (error) return toast(errMsg(error), true); toast('Reserva eliminada'); setDetail(null); d.reload();
  };
  const confirmar = (r: Reservation) => { if (!r.client_id) { setClientFor(r.id); return; } patch(r.id, { estado: 'Confirmada' }, 'Reserva confirmada'); };

  const list = useMemo(() => d.reservations.filter(r => (!fe || r.estado === fe) && (!q || `${vName(d.vehicles.find(v => v.id === r.vehicle_id))} ${cName(d.clients.find(c => c.id === r.client_id), r)}`.toLowerCase().includes(q.toLowerCase()))).sort((a, b) => b.inicio.localeCompare(a.inicio)), [d, q, fe]);
  const r = d.reservations.find(x => x.id === detail) || null;

  const tabs = <div className="inline-flex overflow-hidden rounded-lg border border-slate-200 bg-white">{(['cal', 'list'] as const).map(t => <button key={t} onClick={() => setTab(t)} className={`px-4 py-2 text-sm ${tab === t ? 'bg-navy text-white' : ''}`}>{t === 'cal' ? 'Calendario' : 'Lista'}</button>)}</div>;
  const f = form;
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        {tabs}
        {tab === 'cal' ? <>
          <Btn size="sm" variant="sec" onClick={() => setStart(addDaysStr(start, -Math.floor(span / 2)))}>◀</Btn><Btn size="sm" variant="sec" onClick={() => setStart(addDaysStr(todayStr(), -1))}>Hoy</Btn><Btn size="sm" variant="sec" onClick={() => setStart(addDaysStr(start, Math.floor(span / 2)))}>▶</Btn>
          <select className={inp + ' !w-auto'} value={span} onChange={e => setSpan(+e.target.value)}><option value={7}>7 días</option><option value={14}>14 días</option><option value={30}>30 días</option></select>
          <b className="text-sm text-navy">{fmtDT(start + 'T00:00').slice(0, 10)} – {fmtDT(addDaysStr(start, span - 1) + 'T00:00').slice(0, 10)}</b>
        </> : <>
          <input className={inp + ' !w-56'} placeholder="Buscar cliente o vehículo…" value={q} onChange={e => setQ(e.target.value)} />
          <select className={inp + ' !w-auto'} value={fe} onChange={e => setFe(e.target.value)}><option value="">Todos los estados</option>{ESTADOS.map(s => <option key={s}>{s}</option>)}</select></>}
        <div className="flex-1" />
        {edit && <><Btn variant="sec" onClick={() => openNew({ tipo: 'bloqueo' })}>Bloquear fechas / taller</Btn><Btn onClick={() => openNew()}>+ Nueva reserva</Btn></>}
      </div>

      {tab === 'cal' ? (
        <>
          <Timeline vehicles={d.vehicles} reservations={d.reservations} clients={d.clients} start={start} span={span} onOpen={x => setDetail(x.id)} onCell={(vid, day) => edit && openNew({ vehicle_id: vid, inicio: day + 'T09:00', fin: addDaysStr(day, 1) + 'T09:00' })} />
          <div className="my-3 flex flex-wrap gap-4 text-xs text-slate-500">{[['bg-blue-600', 'Confirmada'], ['bg-violet-600', 'Alquiler activo'], ['bg-amber-400', 'Pendiente'], ['bg-slate-400', 'Finalizada'], ['bg-red-600', 'Mantenimiento'], ['bg-slate-700', 'Fecha bloqueada']].map(([c, l]) => <span key={l}><i className={`mr-1 inline-block h-3 w-3 rounded ${c}`} />{l}</span>)}<span><i className="mr-1 inline-block h-3 w-3 rounded border bg-white" />Disponible</span><span className="font-semibold text-brand-dark">| hoy</span></div>
          {edit && <p className="text-xs text-slate-400">Tocá un espacio libre para crear una reserva, o una barra para ver el detalle.</p>}
        </>
      ) : list.length ? (
        <Table head={['Cliente / tipo', 'Vehículo', 'Salida', 'Devolución', 'Estado', 'Total', 'Saldo', '']}>
          {list.map(x => { const s = resumenPago(x, d.payments, tc); return (
            <tr key={x.id}><td>{x.tipo === 'alquiler' ? cName(d.clients.find(c => c.id === x.client_id), x) : x.tipo}{x.origen === 'web' && <span className="ml-1 rounded bg-amber-100 px-1.5 text-[11px] text-amber-800">web</span>}</td><td>{vName(d.vehicles.find(v => v.id === x.vehicle_id))}</td><td>{fmtDT(x.inicio)}</td><td>{fmtDT(x.fin)}</td><td><Badge text={clsOf(x) === 'Bloqueo' || clsOf(x) === 'Mantenimiento' ? clsOf(x) : x.estado} /></td>
              <td>{x.tipo === 'alquiler' ? money(x.precio_total, x.moneda) : ''}</td><td>{x.tipo === 'alquiler' && x.estado !== 'Cancelada' ? <span className={s.saldo > 0.5 ? 'font-semibold text-red-600' : 'font-semibold text-green-600'}>{money(s.saldo, s.m)}</span> : ''}</td><td><Btn size="sm" variant="sec" onClick={() => setDetail(x.id)}>Abrir</Btn></td></tr>); })}
        </Table>
      ) : <Empty>No hay reservas para mostrar.</Empty>}

      {f && (
        <Modal title={f.id ? 'Editar reserva' : f.tipo === 'alquiler' ? 'Nueva reserva' : 'Bloquear fechas'} wide onClose={() => setForm(null)} footer={<><Btn variant="sec" onClick={() => setForm(null)}>Cancelar</Btn><Btn disabled={busy} onClick={save}>Guardar</Btn></>}>
          {err && <div className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{err}</div>}
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Tipo"><select className={inp} value={f.tipo} onChange={e => upd({ tipo: e.target.value as TipoReserva })}><option value="alquiler">Alquiler</option><option value="bloqueo">Fecha bloqueada</option><option value="mantenimiento">Mantenimiento / taller</option></select></Field>
            {f.tipo === 'alquiler' && <Field label="Estado"><select className={inp} value={f.estado} onChange={e => upd({ estado: e.target.value as EstadoReserva })}>{ESTADOS.map(s => <option key={s}>{s}</option>)}</select></Field>}
            <Field label="Vehículo" req><select className={inp} value={f.vehicle_id} onChange={e => upd({ vehicle_id: e.target.value })}><option value="">Elegí un vehículo…</option>{d.vehicles.filter(v => v.estado !== 'Inactivo').map(v => <option key={v.id} value={v.id}>{vName(v)} · {v.matricula}</option>)}</select></Field>
            {f.tipo === 'alquiler' && <Field label="Cliente" req><select className={inp} value={f.client_id} onChange={e => upd({ client_id: e.target.value })}><option value="">Elegí un cliente…</option>{d.clients.map(c => <option key={c.id} value={c.id}>{c.nombre} · {c.cedula}</option>)}</select></Field>}
            <Field label="Salida (fecha y hora)" req><input className={inp} type="datetime-local" value={f.inicio} onChange={e => upd({ inicio: e.target.value })} /></Field>
            <Field label="Devolución (fecha y hora)" req><input className={inp} type="datetime-local" value={f.fin} onChange={e => upd({ fin: e.target.value })} /></Field>
            {f.tipo === 'alquiler' && <>
              <Field label="Moneda"><select className={inp} value={f.moneda} onChange={e => upd({ moneda: e.target.value as Moneda, touched: false })}><option>PYG</option><option>USD</option></select></Field>
              <Field label="Precio total del alquiler"><MoneyInput moneda={f.moneda} value={f.precio_total} onChange={v => setForm({ ...f, precio_total: v, touched: true })} /></Field>
              <Field label="Depósito de garantía previsto"><MoneyInput moneda={f.moneda} value={f.garantia_prevista} onChange={v => setForm({ ...f, garantia_prevista: v })} /></Field></>}
            <Field label="Observaciones" full><textarea className={inp} rows={2} value={f.obs} onChange={e => setForm({ ...f, obs: e.target.value })} /></Field>
          </div>
          <p className="mt-2 text-xs text-slate-400">El sistema rechaza cualquier reserva confirmada o activa que se superponga con otra del mismo vehículo.</p>
        </Modal>
      )}

      {r && !check && !pay && !ext && !clientFor && (() => {
        const v = d.vehicles.find(x => x.id === r.vehicle_id); const c = d.clients.find(x => x.id === r.client_id); const alq = r.tipo === 'alquiler'; const s = resumenPago(r, d.payments, tc);
        const rec = r.checkout && r.checkin ? r.checkin.km - r.checkout.km : null;
        const kv = (l: string, x: React.ReactNode) => <div className="rounded-lg bg-slate-50 px-3 py-2"><small className="block text-[11.5px] text-slate-500">{l}</small><b className="text-sm">{x}</b></div>;
        return (
          <Modal wide title={`${alq ? 'Alquiler' : r.tipo === 'mantenimiento' ? 'Mantenimiento' : 'Fechas bloqueadas'} Nº ${String(r.numero).padStart(4, '0')} · ${vName(v)}`} onClose={() => setDetail(null)}
            footer={<>
              {alq && edit && r.estado === 'Pendiente' && <Btn onClick={() => confirmar(r)}>Confirmar reserva</Btn>}
              {alq && editIns && r.estado === 'Confirmada' && <Btn onClick={() => setCheck({ id: r.id, mode: 'out' })}>Check-out: entregar vehículo</Btn>}
              {alq && editIns && r.estado === 'Activa' && <Btn onClick={() => setCheck({ id: r.id, mode: 'in' })}>Check-in: recibir vehículo</Btn>}
              {alq && edit && !['Cancelada', 'Finalizada'].includes(r.estado) && <Btn variant="sec" onClick={() => setPay(r.id)}>Registrar pago</Btn>}
              {alq && edit && ['Confirmada', 'Activa'].includes(r.estado) && <Btn variant="sec" onClick={() => setExt(r.id)}>Extender / cambiar devolución</Btn>}
              {alq && c && v && <Btn variant="sec" onClick={() => contratoPDF(r, v, c, d.settings)}>📄 Contrato PDF</Btn>}
              {alq && v && r.checkout && <Btn variant="sec" onClick={() => inspeccionPDF(r, v, c, d.settings).catch(e => toast(String(e), true))}>📄 Informe entrega/recepción</Btn>}
              {edit && r.estado !== 'Finalizada' && <Btn variant="sec" onClick={() => openEdit(r)}>Editar</Btn>}
              {edit && !['Cancelada', 'Finalizada'].includes(r.estado) && <Btn variant="sec" onClick={() => cancel(r)}>Cancelar reserva</Btn>}
              {edit && <Btn variant="sec" onClick={() => del(r)}>Eliminar</Btn>}
            </>}>
            <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {kv('Estado', <Badge text={alq ? r.estado : clsOf(r)} />)}{alq && kv('Cliente', cName(c, r))}{kv('Vehículo', `${vName(v)} · ${v?.matricula || ''}`)}{kv('Salida', fmtDT(r.inicio))}{kv('Devolución', fmtDT(r.fin))}
              {alq && <>{kv(s.recargos > 0 ? 'Total (con recargos)' : 'Total', money(s.total, r.moneda))}{kv('Pagado', money(s.pagado, s.m))}{kv('Saldo', <span className={s.saldo > 0.5 ? 'text-red-600' : 'text-green-600'}>{money(s.saldo, s.m)}</span>)}{kv('Garantía retenida', money(s.garantia, s.m))}</>}
              {r.checkout && kv('Salida: km / combustible', `${fmtN(r.checkout.km)} km · ${r.checkout.combustible}`)}{r.checkin && kv('Entrada: km / combustible', `${fmtN(r.checkin.km)} km · ${r.checkin.combustible}`)}{rec !== null && kv('Km recorridos', fmtN(rec) + ' km')}
              {r.checkin && (r.checkin.danos || []).length > 0 && kv('Daños nuevos', (r.checkin.danos || []).length)}
            </div>
            {r.obs && <p className="mb-3 text-sm"><b>Observaciones:</b> {r.obs}</p>}
            {alq && !r.client_id && r.solicitante && (
              <div className="mb-4 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm">
                <b>Solicitud desde la web</b> · {r.solicitante.nombre} · C.I. {r.solicitante.cedula || '-'} · {r.solicitante.telefono} {r.solicitante.email}
                {edit && <div className="mt-2 flex flex-wrap items-center gap-2"><Btn size="sm" onClick={() => setClientFor(r.id)}>Crear cliente y confirmar</Btn><span className="text-xs text-slate-500">o vincular uno existente:</span>
                  <select className={inp + ' !w-52 !py-1'} value={link} onChange={e => setLink(e.target.value)}><option value="">Elegí cliente…</option>{d.clients.map(x => <option key={x.id} value={x.id}>{x.nombre}</option>)}</select>
                  <Btn size="sm" variant="sec" disabled={!link} onClick={() => patch(r.id, { client_id: link }, 'Cliente vinculado')}>Vincular</Btn></div>}
              </div>
            )}
            {alq && <Recargos r={r} edit={edit || editIns} />}
            {alq && (r.historial || []).length > 0 && <div className="mb-4"><h3 className="mb-2 font-bold text-navy">Cambios de fecha</h3><ul className="space-y-1 text-sm text-slate-600">{[...r.historial].reverse().map((h, i) => <li key={i} className="rounded-lg bg-slate-50 px-3 py-1.5"><b>{h.tipo}</b> · {fmtDT(h.fecha)}: devolución {fmtDT(h.fin_anterior)} → <b>{fmtDT(h.fin_nuevo)}</b> · precio {money(h.precio_anterior, r.moneda)} → <b>{money(h.precio_nuevo, r.moneda)}</b>{h.nota && <span className="text-slate-500"> · {h.nota}</span>}</li>)}</ul></div>}
            {alq && <><h3 className="mb-2 font-bold text-navy">Movimientos de pago</h3>
              {s.ps.length ? <Table head={['Fecha', 'Tipo', 'Método', 'Monto', '']}>{[...s.ps].sort((a, b) => a.fecha.localeCompare(b.fecha)).map(p => <tr key={p.id}><td>{p.fecha.split('-').reverse().join('/')}</td><td>{p.tipo}{p.nota && <div className="text-xs text-slate-500">{p.nota}</div>}</td><td>{p.metodo}</td><td>{money(p.monto, p.moneda)}</td><td>{edit && <Btn size="sm" variant="sec" onClick={async () => { if (await confirm('¿Quitar este movimiento de pago?', 'Quitar')) { const { error } = await supabase.from('payments').delete().eq('id', p.id); if (error) toast(errMsg(error), true); else { toast('Movimiento quitado'); d.reload(); } } }}>Quitar</Btn>}</td></tr>)}</Table> : <p className="text-sm text-slate-400">Sin pagos registrados.</p>}</>}
          </Modal>
        );
      })()}
      {check && (() => { const x = d.reservations.find(y => y.id === check.id); return x ? <CheckForm r={x} mode={check.mode} onClose={() => setCheck(null)} onDone={() => setCheck(null)} /> : null; })()}
      {pay && <PaymentForm reservationId={pay} onClose={() => setPay(null)} />}
      {ext && (() => { const x = d.reservations.find(y => y.id === ext); return x ? <ExtenderForm r={x} onClose={() => setExt(null)} /> : null; })()}
      {clientFor && (() => { const x = d.reservations.find(y => y.id === clientFor); return x ? <ClientModal initial={{ nombre: x.solicitante?.nombre, cedula: x.solicitante?.cedula, telefono: x.solicitante?.telefono, whatsapp: x.solicitante?.telefono, email: x.solicitante?.email }} onClose={() => setClientFor(null)} onSaved={async id => { setClientFor(null); await patch(x.id, { client_id: id, estado: 'Confirmada' }, 'Cliente creado y reserva confirmada'); }} /> : null; })()}
    </div>
  );
}
