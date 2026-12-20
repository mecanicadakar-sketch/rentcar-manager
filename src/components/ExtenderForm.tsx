import { useMemo, useState } from 'react';
import { useData } from '../context/Data';
import { supabase, errMsg } from '../lib/supabase';
import type { Reservation } from '../lib/types';
import { calcPrecio, conv } from '../lib/logic';
import { Btn, Field, Modal, inp, useUi } from './ui';
import { MoneyInput } from './NumInput';
import { fmtDT, fromLocalInput, money, nowIso, toLocalInput } from '../lib/format';

/** Cambia la fecha de devolución (extender o acortar) recalculando el precio, y deja registro en el historial. */
export default function ExtenderForm({ r, onClose }: { r: Reservation; onClose: () => void }) {
  const d = useData(); const { toast } = useUi(); const tc = d.settings.tipo_cambio; const v = d.vehicles.find(x => x.id === r.vehicle_id);
  const [fin, setFin] = useState(toLocalInput(r.fin)); const [precio, setPrecio] = useState<string | null>(null); const [nota, setNota] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const finIso = fin ? fromLocalInput(fin) : '';
  const valido = !!finIso && Date.parse(finIso) > Date.parse(r.inicio);
  // Se suma o resta solo la diferencia de tarifa, para respetar descuentos o precios manuales ya acordados.
  const sugerido = useMemo(() => {
    if (!valido) return r.precio_total;
    const dif = calcPrecio(v, r.inicio, finIso) - calcPrecio(v, r.inicio, r.fin);
    return Math.max(0, Math.round(r.precio_total + conv(dif, 'PYG', r.moneda, tc)));
  }, [valido, finIso, v, r, tc]);
  const nuevo = precio ?? String(sugerido); const extiende = valido && Date.parse(finIso) > Date.parse(r.fin);

  const guardar = async () => {
    setErr(''); if (!valido) return setErr('La devolución debe ser posterior a la entrega.'); if (finIso === r.fin) return setErr('La fecha de devolución es la misma.');
    const pn = Number(nuevo); if (!(pn >= 0)) return setErr('Revisá el precio.');
    setBusy(true);
    const cambio = { fecha: nowIso(), tipo: extiende ? 'Extensión' : 'Cambio de devolución', fin_anterior: r.fin, fin_nuevo: finIso, precio_anterior: r.precio_total, precio_nuevo: pn, ...(nota.trim() ? { nota: nota.trim() } : {}) };
    const { error } = await supabase.from('reservations').update({ fin: finIso, precio_total: pn, historial: [...(r.historial || []), cambio] }).eq('id', r.id);
    setBusy(false); if (error) return setErr(errMsg(error));
    toast(extiende ? 'Alquiler extendido' : 'Fecha de devolución actualizada'); d.reload(); onClose();
  };
  return (
    <Modal title="Extender o cambiar la devolución" onClose={onClose} footer={<><Btn variant="sec" onClick={onClose}>Cancelar</Btn><Btn disabled={busy} onClick={guardar}>Guardar cambio</Btn></>}>
      {err && <div className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{err}</div>}
      <p className="mb-3 text-sm text-slate-600">Devolución actual: <b>{fmtDT(r.fin)}</b> · Precio actual: <b>{money(r.precio_total, r.moneda)}</b></p>
      <div className="grid gap-3">
        <Field label="Nueva fecha y hora de devolución" req><input className={inp} type="datetime-local" value={fin} onChange={e => { setFin(e.target.value); setPrecio(null); }} /></Field>
        <Field label={`Nuevo precio total (${r.moneda})`}><MoneyInput moneda={r.moneda} value={nuevo} onChange={setPrecio} /></Field>
        <p className="-mt-1 text-xs text-slate-500">Sugerido: se {extiende ? 'suma' : 'resta'} la diferencia de tarifa por los días de más o de menos. Podés corregirlo.</p>
        <Field label="Motivo (opcional)"><input className={inp} value={nota} onChange={e => setNota(e.target.value)} placeholder="Ej.: el cliente pidió un día más" /></Field>
      </div>
      <p className="mt-3 text-xs text-slate-500">Si el vehículo ya tiene otra reserva en esas fechas, el sistema no deja guardar el cambio.</p>
    </Modal>
  );
}
