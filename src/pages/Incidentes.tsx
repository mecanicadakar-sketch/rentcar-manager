import { useMemo, useState } from 'react';
import { useData } from '../context/Data';
import { useAuth } from '../context/Auth';
import { supabase, errMsg } from '../lib/supabase';
import { ESTADOS_INCIDENTE, type Incident, type Moneda } from '../lib/types';
import { Badge, Btn, Card, Empty, Field, Kpi, Modal, Table, inp, useUi } from '../components/ui';
import { MoneyInput } from '../components/NumInput';
import { PhotoField } from '../components/Media';
import { cName, conv, nuevoRecargo, resumenPago, toPYG, vName } from '../lib/logic';
import { fmtDate, money, todayStr } from '../lib/format';

const TIPO_L = { multa: 'Multa', siniestro: 'Siniestro', otro: 'Otro' } as const;
type Form = { id?: string; newId: string; tipo: Incident['tipo']; vehicle_id: string; reservation_id: string; fecha: string; lugar: string; descripcion: string; monto: string; moneda: Moneda; estado: Incident['estado']; fotos: string[] };

export default function Incidentes() {
  const d = useData(); const { can, agencyId } = useAuth(); const { toast, confirm } = useUi(); const tc = d.settings.tipo_cambio; const edit = can('reservas', true) || can('flota', true);
  const [form, setForm] = useState<Form | null>(null); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false); const [fe, setFe] = useState(''); const [ft, setFt] = useState('');
  const list = useMemo(() => d.incidents.filter(i => (!fe || i.estado === fe) && (!ft || i.tipo === ft)).sort((a, b) => b.fecha.localeCompare(a.fecha)), [d.incidents, fe, ft]);
  const pend = d.incidents.filter(i => i.estado === 'Pendiente'); const pendMonto = pend.reduce((a, i) => a + toPYG(i.monto, i.moneda, tc), 0);

  // Reserva sugerida: la del vehículo que estaba en curso en esa fecha
  const reservaEn = (vid: string, fecha: string) => d.reservations.find(r => r.tipo === 'alquiler' && r.vehicle_id === vid && ['Activa', 'Finalizada', 'Confirmada'].includes(r.estado) && r.inicio.slice(0, 10) <= fecha && addDay(r.fin) >= fecha)?.id || '';
  const addDay = (iso: string) => new Date(Date.parse(iso) + 864e5).toISOString().slice(0, 10);
  const nuevo = (): Form => ({ newId: crypto.randomUUID(), tipo: 'multa', vehicle_id: '', reservation_id: '', fecha: todayStr(), lugar: '', descripcion: '', monto: '', moneda: 'PYG', estado: 'Pendiente', fotos: [] });
  const editar = (i: Incident): Form => ({ id: i.id, newId: i.id, tipo: i.tipo, vehicle_id: i.vehicle_id, reservation_id: i.reservation_id || '', fecha: i.fecha, lugar: i.lugar || '', descripcion: i.descripcion || '', monto: String(i.monto), moneda: i.moneda, estado: i.estado, fotos: i.fotos || [] });
  const cambia = (p: Partial<Form>) => { if (!form) return; const f = { ...form, ...p }; if ((p.vehicle_id !== undefined || p.fecha !== undefined) && p.reservation_id === undefined) f.reservation_id = reservaEn(f.vehicle_id, f.fecha); setForm(f); };

  const guardar = async () => {
    if (!form) return; setErr(''); if (!form.vehicle_id) return setErr('Elegí el vehículo.'); const monto = Number(form.monto) || 0;
    const res = d.reservations.find(r => r.id === form.reservation_id);
    const row = { vehicle_id: form.vehicle_id, reservation_id: form.reservation_id || null, client_id: res?.client_id || null, tipo: form.tipo, fecha: form.fecha, lugar: form.lugar || null, descripcion: form.descripcion || null, monto, moneda: form.moneda, estado: form.estado, fotos: form.fotos };
    setBusy(true); const { error } = form.id ? await supabase.from('incidents').update(row).eq('id', form.id) : await supabase.from('incidents').insert({ id: form.newId, ...row }); setBusy(false);
    if (error) return setErr(errMsg(error)); toast('Registro guardado'); setForm(null); d.reload();
  };
  const setEstado = async (i: Incident, estado: Incident['estado']) => { const { error } = await supabase.from('incidents').update({ estado }).eq('id', i.id); if (error) return toast(errMsg(error), true); d.reload(); };
  const eliminar = async (i: Incident) => { if (!(await confirm('¿Eliminar este registro?', 'Eliminar'))) return; const { error } = await supabase.from('incidents').delete().eq('id', i.id); if (error) return toast(errMsg(error), true); toast('Registro eliminado'); d.reload(); };

  /** Suma el monto como recargo en la reserva. Con `garantia` además lo descuenta de la garantía retenida. */
  const cargar = async (i: Incident, garantia: boolean) => {
    const r = d.reservations.find(x => x.id === i.reservation_id); if (!r) return toast('Primero vinculá una reserva a este registro (Editar).', true);
    if ((r.recargos || []).some(x => x.incident_id === i.id)) return toast('Este registro ya fue cargado a la reserva.', true);
    if (!(i.monto > 0)) return toast('Indicá el monto antes de cargarlo.', true);
    const monto = Math.round(conv(i.monto, i.moneda, r.moneda, tc) * 100) / 100; const s = resumenPago(r, d.payments, tc);
    if (garantia && s.garantia + 0.5 < monto && !(await confirm(`La garantía retenida (${money(s.garantia, r.moneda)}) no alcanza para ${money(monto, r.moneda)}. ¿Descontar igual?`, 'Descontar'))) return;
    if (!garantia && !(await confirm(`¿Cargar ${money(monto, r.moneda)} al saldo de la reserva Nº ${String(r.numero).padStart(4, '0')}?`, 'Cargar'))) return;
    setBusy(true);
    const rec = nuevoRecargo({ tipo: i.tipo === 'multa' ? 'Multa' : i.tipo === 'siniestro' ? 'Siniestro' : 'Otro', descripcion: i.descripcion || '', monto, incident_id: i.id });
    const e1 = (await supabase.from('reservations').update({ recargos: [...(r.recargos || []), rec] }).eq('id', r.id)).error; if (e1) { setBusy(false); return toast(errMsg(e1), true); }
    if (garantia) { const e2 = (await supabase.from('payments').insert({ reservation_id: r.id, tipo: 'Pago', monto, moneda: r.moneda, metodo: 'Descuento de garantía', fecha: todayStr(), nota: `${TIPO_L[i.tipo]}: ${i.descripcion || ''}`.trim() })).error; if (e2) { setBusy(false); return toast('Se cargó el recargo pero falló el descuento de garantía: ' + errMsg(e2), true); } }
    await supabase.from('incidents').update({ estado: garantia ? 'Descontado de garantía' : 'Cargado al cliente' }).eq('id', i.id);
    setBusy(false); toast(garantia ? 'Descontado de la garantía' : 'Cargado a la reserva'); d.reload();
  };

  const resCliente = (i: Incident) => { const r = d.reservations.find(x => x.id === i.reservation_id); return r ? `${cName(d.clients.find(c => c.id === r.client_id), r)} · Nº ${String(r.numero).padStart(4, '0')}` : ''; };
  const resDeVeh = form ? d.reservations.filter(r => r.tipo === 'alquiler' && r.vehicle_id === form.vehicle_id && r.estado !== 'Cancelada').sort((a, b) => b.inicio.localeCompare(a.inicio)) : [];
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3"><Kpi label="Registros" value={d.incidents.length} /><Kpi label="Pendientes" value={pend.length} tone="orange" /><Kpi label="Monto pendiente de resolver" value={money(pendMonto)} tone="red" /></div>
      <div className="flex flex-wrap items-center gap-2"><select className={inp + ' !w-auto'} value={ft} onChange={e => setFt(e.target.value)}><option value="">Todos los tipos</option>{Object.entries(TIPO_L).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        <select className={inp + ' !w-auto'} value={fe} onChange={e => setFe(e.target.value)}><option value="">Todos los estados</option>{ESTADOS_INCIDENTE.map(s => <option key={s}>{s}</option>)}</select><div className="flex-1" />{edit && <Btn onClick={() => { setErr(''); setForm(nuevo()); }}>+ Registrar multa o siniestro</Btn>}</div>
      {list.length ? (
        <Table head={['Fecha', 'Tipo', 'Vehículo / cliente', 'Detalle', 'Monto', 'Estado', '']}>{list.map(i => (
          <tr key={i.id}><td>{fmtDate(i.fecha)}</td><td><b>{TIPO_L[i.tipo]}</b></td><td>{vName(d.vehicles.find(v => v.id === i.vehicle_id))}<div className="text-xs text-slate-500">{resCliente(i) || 'Sin reserva vinculada'}</div></td>
            <td className="max-w-[240px] text-xs">{i.descripcion}{i.lugar && <div className="text-slate-500">{i.lugar}</div>}</td><td><b>{money(i.monto, i.moneda)}</b></td><td><Badge text={i.estado} /></td>
            <td className="whitespace-nowrap text-right">{edit && <>
              {i.estado === 'Pendiente' && <><Btn size="sm" disabled={busy} onClick={() => cargar(i, false)}>Cargar al cliente</Btn> <Btn size="sm" variant="sec" disabled={busy} onClick={() => cargar(i, true)}>Descontar de garantía</Btn> <Btn size="sm" variant="sec" onClick={() => setEstado(i, 'Absorbido por la agencia')}>Absorber</Btn> </>}
              {i.estado !== 'Pendiente' && i.estado !== 'Cerrado' && <><Btn size="sm" variant="sec" onClick={() => setEstado(i, 'Cerrado')}>Cerrar</Btn> </>}
              <Btn size="sm" variant="sec" onClick={() => { setErr(''); setForm(editar(i)); }}>Editar</Btn> <Btn size="sm" variant="sec" onClick={() => eliminar(i)}>Eliminar</Btn></>}</td></tr>))}</Table>
      ) : <Empty>No hay multas ni siniestros registrados.</Empty>}
      <Card title="Cómo se cobran"><ul className="list-disc space-y-1 pl-5 text-sm text-slate-600"><li><b>Cargar al cliente:</b> suma el monto al saldo de la reserva como recargo; el cliente lo paga como cualquier otro saldo.</li><li><b>Descontar de garantía:</b> suma el recargo y registra el cobro contra la garantía retenida. Al devolver la garantía, devolvé solo la diferencia.</li><li><b>Absorber:</b> la agencia se hace cargo y no se cobra al cliente.</li></ul></Card>
      {form && <Modal wide title={form.id ? 'Editar registro' : 'Registrar multa o siniestro'} onClose={() => setForm(null)} footer={<><Btn variant="sec" onClick={() => setForm(null)}>Cancelar</Btn><Btn disabled={busy} onClick={guardar}>Guardar</Btn></>}>
        {err && <div className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{err}</div>}
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Tipo"><select className={inp} value={form.tipo} onChange={e => cambia({ tipo: e.target.value as Incident['tipo'] })}>{Object.entries(TIPO_L).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
          <Field label="Fecha del hecho" req><input className={inp} type="date" value={form.fecha} onChange={e => cambia({ fecha: e.target.value })} /></Field>
          <Field label="Vehículo" req><select className={inp} value={form.vehicle_id} onChange={e => cambia({ vehicle_id: e.target.value })}><option value="">Elegí un vehículo…</option>{d.vehicles.map(v => <option key={v.id} value={v.id}>{vName(v)} · {v.matricula}</option>)}</select></Field>
          <Field label="Reserva vinculada (para poder cobrarla)"><select className={inp} value={form.reservation_id} onChange={e => cambia({ reservation_id: e.target.value })}><option value="">Ninguna</option>{resDeVeh.map(r => <option key={r.id} value={r.id}>Nº {String(r.numero).padStart(4, '0')} · {cName(d.clients.find(c => c.id === r.client_id), r)} · {fmtDate(r.inicio)}</option>)}</select></Field>
          <Field label="Monto"><MoneyInput moneda={form.moneda} value={form.monto} onChange={v => cambia({ monto: v })} /></Field>
          <Field label="Moneda"><select className={inp} value={form.moneda} onChange={e => cambia({ moneda: e.target.value as Moneda })}><option>PYG</option><option>USD</option></select></Field>
          <Field label="Lugar"><input className={inp} value={form.lugar} onChange={e => cambia({ lugar: e.target.value })} /></Field>
          <Field label="Estado"><select className={inp} value={form.estado} onChange={e => cambia({ estado: e.target.value as Incident['estado'] })}>{ESTADOS_INCIDENTE.map(s => <option key={s}>{s}</option>)}</select></Field>
          <Field label="Descripción" full><textarea className={inp} rows={3} value={form.descripcion} onChange={e => cambia({ descripcion: e.target.value })} placeholder="Ej.: exceso de velocidad, boleta Nº…, choque leve con daños en el paragolpes…" /></Field>
          <div className="sm:col-span-2"><PhotoField bucket="inspecciones" folder={`${agencyId}/inc-${form.newId}`} value={form.fotos} onChange={v => cambia({ fotos: v })} /></div>
        </div></Modal>}
    </div>
  );
}
