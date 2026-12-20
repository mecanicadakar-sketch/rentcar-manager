import { useCallback, useState } from 'react';
import { useData } from '../context/Data';
import { useAuth } from '../context/Auth';
import { supabase, errMsg } from '../lib/supabase';
import type { Damage, Inspection, Reservation } from '../lib/types';
import { Btn, Field, Modal, Section, inp, useUi } from './ui';
import { PhotoField } from './Media';
import { Signature } from './Signature';
import { CarDiagram, TIPOS_DANO } from './CarDiagram';
import { fmtN, nowIso, todayStr } from '../lib/format';
import { vName } from '../lib/logic';

const COMB = ['Lleno', '3/4', '1/2', '1/4', 'Reserva'];
const ESTADO = ['Excelente', 'Bueno', 'Regular', 'Malo'];

/** Check-out (entrega) y check-in (recepción) con inspección digital, diagrama de daños, fotos y firma. */
export default function CheckForm({ r, mode, onClose, onDone }: { r: Reservation; mode: 'out' | 'in'; onClose: () => void; onDone: () => void }) {
  const { vehicles, reload } = useData(); const { agencyId } = useAuth(); const { toast } = useUi();
  const v = vehicles.find(x => x.id === r.vehicle_id); const prev = r.checkout;
  const [km, setKm] = useState(String(mode === 'out' ? v?.km ?? '' : ''));
  const [comb, setComb] = useState('Lleno'); const [ext, setExt] = useState('Bueno'); const [int, setInt] = useState('Bueno'); const [obs, setObs] = useState('');
  const [danos, setDanos] = useState<Damage[]>([]); const [fotos, setFotos] = useState<string[]>([]); const [firma, setFirma] = useState<string | null>(null);
  const [tipo, setTipo] = useState(TIPOS_DANO[0]); const [nota, setNota] = useState('');
  const [multas, setMultas] = useState(''); const [multasDesc, setMultasDesc] = useState(''); const [cobrar, setCobrar] = useState(false);
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const onFirma = useCallback((s: string | null) => setFirma(s), []);
  const previos = mode === 'in' ? prev?.danos || [] : [];

  const save = async () => {
    setErr(''); const k = Number(km);
    if (km === '' || isNaN(k) || k < 0) return setErr('Indicá el kilometraje.');
    if (mode === 'out' && v && ['En taller', 'Inactivo'].includes(v.estado)) return setErr(`El vehículo está "${v.estado}".`);
    if (mode === 'in' && prev && k < prev.km) return setErr(`El kilometraje final no puede ser menor al inicial (${fmtN(prev.km)}).`);
    if (!firma) return setErr('Falta la firma del cliente.');
    const m = Number(multas) || 0;
    const ins: Inspection = { fecha: nowIso(), km: k, combustible: comb, exterior: ext, interior: int, danos, fotos, obs, firma, ...(mode === 'in' ? { multas: m, multas_desc: multasDesc } : {}) };
    setBusy(true);
    const upd = mode === 'out' ? { checkout: ins, estado: 'Activa' } : { checkin: ins, estado: 'Finalizada' };
    const { error } = await supabase.from('reservations').update(upd).eq('id', r.id);
    if (error) { setBusy(false); return setErr(errMsg(error)); }
    if (v && k > v.km) await supabase.from('vehicles').update({ km: k }).eq('id', v.id);
    if (mode === 'in' && m > 0 && cobrar) await supabase.from('payments').insert({ reservation_id: r.id, tipo: 'Gasto adicional', monto: m, moneda: r.moneda, metodo: 'Efectivo', fecha: todayStr(), nota: multasDesc || 'Multas / gastos adicionales' });
    setBusy(false); toast(mode === 'out' ? 'Vehículo entregado: alquiler iniciado' : 'Vehículo recibido: alquiler finalizado'); await reload(); onDone();
  };
  const rec = mode === 'in' && prev && km ? Number(km) - prev.km : null;

  return (
    <Modal title={mode === 'out' ? `Check-out · Entrega · ${vName(v)}` : `Check-in · Recepción · ${vName(v)}`} wide onClose={onClose} footer={<><Btn variant="sec" onClick={onClose}>Cancelar</Btn><Btn disabled={busy} onClick={save}>{mode === 'out' ? 'Entregar y iniciar alquiler' : 'Recibir y finalizar'}</Btn></>}>
      {err && <div className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{err}</div>}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={mode === 'out' ? 'Kilometraje inicial' : 'Kilometraje final'} req><input className={inp} type="number" min={0} value={km} onChange={e => setKm(e.target.value)} /></Field>
        <Field label={mode === 'out' ? 'Nivel de combustible' : 'Combustible de devolución'}><select className={inp} value={comb} onChange={e => setComb(e.target.value)}>{COMB.map(x => <option key={x}>{x}</option>)}</select></Field>
        <Field label="Estado exterior"><select className={inp} value={ext} onChange={e => setExt(e.target.value)}>{ESTADO.map(x => <option key={x}>{x}</option>)}</select></Field>
        <Field label="Estado interior"><select className={inp} value={int} onChange={e => setInt(e.target.value)}>{ESTADO.map(x => <option key={x}>{x}</option>)}</select></Field>
        {mode === 'in' && prev && <div className="rounded-lg bg-slate-50 p-3 text-sm sm:col-span-2">Salida: <b>{fmtN(prev.km)} km</b>, combustible <b>{prev.combustible}</b>.{rec !== null && rec >= 0 && <> Recorridos: <b>{fmtN(rec)} km</b>.</>} {prev.combustible !== comb && <span className="text-amber-700">Diferencia de combustible: {prev.combustible} → {comb}.</span>}</div>}
        <Section>{mode === 'out' ? 'Daños existentes del vehículo' : 'Daños NUEVOS (los de la salida aparecen en naranja)'}</Section>
        <div className="sm:col-span-2 grid gap-4 sm:grid-cols-[230px,1fr]">
          <CarDiagram previos={previos} danos={danos} onAdd={(x, y) => setDanos([...danos, { id: crypto.randomUUID(), x, y, vista: 'top', tipo, nota, nuevo: mode === 'in' }])} onRemove={id => setDanos(danos.filter(d => d.id !== id))} />
          <div className="space-y-2">
            <p className="text-xs text-slate-500">Elegí el tipo de daño y tocá el diagrama donde está. Tocá un marcador rojo para quitarlo.</p>
            <div className="grid grid-cols-2 gap-2"><select className={inp} value={tipo} onChange={e => setTipo(e.target.value)}>{TIPOS_DANO.map(t => <option key={t}>{t}</option>)}</select><input className={inp} placeholder="Nota (opcional)" value={nota} onChange={e => setNota(e.target.value)} /></div>
            {previos.length > 0 && <ul className="text-xs text-amber-800">{previos.map((d, i) => <li key={d.id}>{i + 1}. {d.tipo}{d.nota ? ' – ' + d.nota : ''} (salida)</li>)}</ul>}
            {danos.length > 0 && <ul className="text-xs text-red-700">{danos.map((d, i) => <li key={d.id}>{previos.length + i + 1}. {d.tipo}{d.nota ? ' – ' + d.nota : ''}</li>)}</ul>}
            {!previos.length && !danos.length && <p className="text-xs text-slate-400">Sin daños marcados.</p>}
          </div>
        </div>
        <Field label="Fotografías (podés tomarlas con la cámara del celular)" full><PhotoField bucket="inspecciones" folder={`${agencyId}/${r.id}`} value={fotos} onChange={setFotos} /></Field>
        <Field label="Observaciones" full><textarea className={inp} rows={2} value={obs} onChange={e => setObs(e.target.value)} /></Field>
        {mode === 'in' && <>
          <Field label={`Multas y gastos adicionales (${r.moneda})`}><input className={inp} type="number" min={0} value={multas} onChange={e => setMultas(e.target.value)} /></Field>
          <Field label="Detalle"><input className={inp} value={multasDesc} onChange={e => setMultasDesc(e.target.value)} placeholder="Ej: multa de tránsito, limpieza" /></Field>
          {Number(multas) > 0 && <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" checked={cobrar} onChange={e => setCobrar(e.target.checked)} />Registrar como cobrado ahora (suma a los ingresos de caja)</label>}
        </>}
        <div className="sm:col-span-2"><Signature onChange={onFirma} label={mode === 'out' ? 'Firma del cliente (recibe el vehículo)' : 'Firma del cliente (devuelve el vehículo)'} /></div>
      </div>
    </Modal>
  );
}
