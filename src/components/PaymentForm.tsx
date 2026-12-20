import { useState } from 'react';
import { useData } from '../context/Data';
import { supabase, errMsg } from '../lib/supabase';
import type { Moneda, TipoPago } from '../lib/types';
import { Btn, Field, Modal, inp, useUi } from './ui';
import { cName, conv, resumenPago, vName } from '../lib/logic';
import { fmtDate, money, todayStr } from '../lib/format';
import { MoneyInput } from './NumInput';

export const METODOS = ['Efectivo', 'Transferencia', 'Tarjeta', 'Cheque', 'Otro'];
export const TIPOS_PAGO: TipoPago[] = ['Seña', 'Pago', 'Garantía', 'Devolución de garantía', 'Gasto adicional'];
export const rLabel = (r: { vehicle_id: string; client_id: string | null; inicio: string; tipo: string; solicitante: { nombre?: string } | null }, d: ReturnType<typeof useData>) =>
  `${vName(d.vehicles.find(v => v.id === r.vehicle_id))} · ${r.tipo === 'alquiler' ? cName(d.clients.find(c => c.id === r.client_id), r as never) : r.tipo} · ${fmtDate(r.inicio)}`;

export default function PaymentForm({ reservationId, onClose, onSaved }: { reservationId?: string; onClose: () => void; onSaved?: () => void }) {
  const d = useData(); const { toast } = useUi(); const tc = d.settings.tipo_cambio;
  const rs = d.reservations.filter(r => r.tipo === 'alquiler' && r.estado !== 'Cancelada').sort((a, b) => b.inicio.localeCompare(a.inicio));
  const r0 = rs.find(r => r.id === reservationId) || rs[0];
  const sug = (id: string) => { const r = d.reservations.find(x => x.id === id); if (!r) return { tipo: 'Seña' as TipoPago, monto: '', moneda: 'PYG' as Moneda }; const s = resumenPago(r, d.payments, tc); return { tipo: (s.pagado > 0 || r.estado === 'Activa' ? 'Pago' : 'Seña') as TipoPago, monto: String(Math.max(0, Math.round(s.saldo))), moneda: r.moneda }; };
  const [f, setF] = useState(() => ({ reservation_id: r0?.id || '', ...sug(r0?.id || ''), fecha: todayStr(), metodo: 'Efectivo', nota: '' }));
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  const save = async () => {
    setErr(''); const monto = Number(f.monto); const r = d.reservations.find(x => x.id === f.reservation_id);
    if (!r) return setErr('Elegí una reserva.'); if (!(monto > 0)) return setErr('El monto debe ser mayor a cero.'); if (!f.fecha) return setErr('Indicá la fecha.');
    const s = resumenPago(r, d.payments, tc); const enRes = conv(monto, f.moneda, s.m, tc);
    if (f.tipo === 'Devolución de garantía' && enRes > s.garantia + 0.01) return setErr(`No se puede devolver más garantía de la retenida (${money(s.garantia, s.m)}).`);
    if ((f.tipo === 'Seña' || f.tipo === 'Pago') && enRes > s.saldo + 0.01 && r.precio_total > 0) return setErr(`El monto supera el saldo pendiente (${money(s.saldo, s.m)}).`);
    setBusy(true);
    const { error } = await supabase.from('payments').insert({ reservation_id: r.id, tipo: f.tipo, monto, moneda: f.moneda, metodo: f.metodo, fecha: f.fecha, nota: f.nota || null });
    setBusy(false); if (error) return setErr(errMsg(error));
    toast('Movimiento registrado'); await d.reload(); onSaved?.(); onClose();
  };
  if (!r0) return <Modal title="Registrar pago" onClose={onClose}><p className="text-sm text-slate-500">No hay reservas de alquiler para registrar pagos.</p></Modal>;
  return (
    <Modal title="Registrar movimiento de dinero" onClose={onClose} footer={<><Btn variant="sec" onClick={onClose}>Cancelar</Btn><Btn disabled={busy} onClick={save}>Registrar</Btn></>}>
      {err && <div className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{err}</div>}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Reserva" full req><select className={inp} value={f.reservation_id} disabled={!!reservationId} onChange={e => setF({ ...f, reservation_id: e.target.value, ...sug(e.target.value) })}>{(reservationId ? [r0] : rs).map(r => <option key={r.id} value={r.id}>{rLabel(r, d)}</option>)}</select></Field>
        <Field label="Tipo"><select className={inp} value={f.tipo} onChange={set('tipo')}>{TIPOS_PAGO.map(t => <option key={t}>{t}</option>)}</select></Field>
        <Field label="Fecha" req><input className={inp} type="date" value={f.fecha} onChange={set('fecha')} /></Field>
        <Field label="Monto" req><MoneyInput moneda={f.moneda} value={f.monto} onChange={v => setF({ ...f, monto: v })} /></Field>
        <Field label="Moneda"><select className={inp} value={f.moneda} onChange={set('moneda')}><option>PYG</option><option>USD</option></select></Field>
        <Field label="Método de pago"><select className={inp} value={f.metodo} onChange={set('metodo')}>{METODOS.map(t => <option key={t}>{t}</option>)}</select></Field>
        <Field label="Nota"><input className={inp} value={f.nota} onChange={set('nota')} /></Field>
      </div>
    </Modal>
  );
}
