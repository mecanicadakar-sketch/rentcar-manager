import { useState } from 'react';
import { useData } from '../context/Data';
import { supabase, errMsg } from '../lib/supabase';
import type { Expense, Moneda } from '../lib/types';
import { Btn, Field, Modal, inp, useUi } from './ui';
import { vName } from '../lib/logic';
import { todayStr } from '../lib/format';
import { MoneyInput, NumInput } from './NumInput';

export const CAT_GASTO = ['Cambio de aceite', 'Filtros', 'Neumáticos', 'Frenos', 'Reparación', 'Servicio preventivo', 'Repuestos', 'Mano de obra', 'Otros'];

export default function ExpenseForm({ expense, onClose }: { expense?: Expense; onClose: () => void }) {
  const { vehicles, reload } = useData(); const { toast } = useUi();
  const [f, setF] = useState({ vehicle_id: expense?.vehicle_id || '', categoria: expense?.categoria || 'Cambio de aceite', fecha: expense?.fecha || todayStr(), km: String(expense?.km ?? ''), repuestos: String(expense?.repuestos ?? ''), mano_obra: String(expense?.mano_obra ?? ''), moneda: (expense?.moneda || 'PYG') as Moneda, descripcion: expense?.descripcion || '' });
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  const save = async () => {
    setErr(''); if (!f.vehicle_id) return setErr('Elegí un vehículo.'); if (!f.fecha) return setErr('Indicá la fecha.');
    const rep = Number(f.repuestos) || 0, mo = Number(f.mano_obra) || 0; if (rep <= 0 && mo <= 0) return setErr('Indicá el monto de repuestos o de mano de obra.');
    const km = f.km === '' ? null : Number(f.km); const row = { vehicle_id: f.vehicle_id, categoria: f.categoria, fecha: f.fecha, km, repuestos: rep, mano_obra: mo, moneda: f.moneda, descripcion: f.descripcion || null };
    setBusy(true);
    const { error } = expense ? await supabase.from('expenses').update(row).eq('id', expense.id) : await supabase.from('expenses').insert(row);
    if (error) { setBusy(false); return setErr(errMsg(error)); }
    const v = vehicles.find(x => x.id === f.vehicle_id);
    if (v && km) { const up: Record<string, number> = {}; if (km > v.km) up.km = km; if (['Cambio de aceite', 'Servicio preventivo'].includes(f.categoria)) up.ult_mant_km = km; if (Object.keys(up).length) await supabase.from('vehicles').update(up).eq('id', v.id); }
    setBusy(false); toast('Gasto registrado'); await reload(); onClose();
  };
  return (
    <Modal title={expense ? 'Editar gasto' : 'Registrar mantenimiento / gasto'} onClose={onClose} footer={<><Btn variant="sec" onClick={onClose}>Cancelar</Btn><Btn disabled={busy} onClick={save}>Guardar</Btn></>}>
      {err && <div className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{err}</div>}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Vehículo" req><select className={inp} value={f.vehicle_id} onChange={set('vehicle_id')}><option value="">Elegí un vehículo…</option>{vehicles.map(v => <option key={v.id} value={v.id}>{vName(v)} · {v.matricula}</option>)}</select></Field>
        <Field label="Tipo"><select className={inp} value={f.categoria} onChange={set('categoria')}>{CAT_GASTO.map(c => <option key={c}>{c}</option>)}</select></Field>
        <Field label="Fecha" req><input className={inp} type="date" value={f.fecha} onChange={set('fecha')} /></Field><Field label="Kilometraje"><NumInput value={f.km} onChange={v => setF({ ...f, km: v })} /></Field>
        <Field label="Repuestos"><MoneyInput moneda={f.moneda} value={f.repuestos} onChange={v => setF({ ...f, repuestos: v })} /></Field><Field label="Mano de obra"><MoneyInput moneda={f.moneda} value={f.mano_obra} onChange={v => setF({ ...f, mano_obra: v })} /></Field>
        <Field label="Moneda"><select className={inp} value={f.moneda} onChange={set('moneda')}><option>PYG</option><option>USD</option></select></Field><Field label="Descripción"><input className={inp} value={f.descripcion} onChange={set('descripcion')} /></Field>
      </div>
    </Modal>
  );
}
