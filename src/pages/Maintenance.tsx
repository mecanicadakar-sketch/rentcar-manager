import { useMemo, useState } from 'react';
import { useData } from '../context/Data';
import { useAuth } from '../context/Auth';
import { supabase, errMsg } from '../lib/supabase';
import type { Expense } from '../lib/types';
import { Btn, Card, Empty, Table, inp, useUi } from '../components/ui';
import ExpenseForm from '../components/ExpenseForm';
import { vName } from '../lib/logic';
import { fmtDate, fmtN, money } from '../lib/format';

export default function Maintenance() {
  const { vehicles, expenses, reload } = useData(); const { can } = useAuth(); const { toast, confirm } = useUi();
  const edit = can('mantenimiento', true); const [q, setQ] = useState(''); const [form, setForm] = useState<{ e?: Expense } | null>(null);
  const list = useMemo(() => expenses.filter(e => { const v = vehicles.find(x => x.id === e.vehicle_id); return !q || [e.categoria, e.descripcion, v && vName(v), v?.matricula].join(' ').toLowerCase().includes(q.toLowerCase()); }).sort((a, b) => b.fecha.localeCompare(a.fecha)), [expenses, vehicles, q]);
  const del = async (e: Expense) => { if (!(await confirm('¿Eliminar este registro?', 'Eliminar'))) return; const { error } = await supabase.from('expenses').delete().eq('id', e.id); if (error) return toast(errMsg(error), true); toast('Registro eliminado'); reload(); };
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2"><input className={inp + ' !w-64'} placeholder="Buscar por vehículo o tipo…" value={q} onChange={e => setQ(e.target.value)} /><div className="flex-1" />{edit && <Btn onClick={() => setForm({})}>+ Registrar mantenimiento / gasto</Btn>}</div>
      <Card title="Próximo mantenimiento por kilometraje">
        {vehicles.length ? <Table head={['Vehículo', 'Km actual', 'Intervalo', 'Próximo']}>{vehicles.map(v => { const rest = v.mant_cada_km ? (v.ult_mant_km || 0) + v.mant_cada_km - v.km : null; return (
          <tr key={v.id}><td>{vName(v)}<div className="text-xs text-slate-500">{v.matricula}</div></td><td>{fmtN(v.km)} km</td><td>{v.mant_cada_km ? `cada ${fmtN(v.mant_cada_km)} km` : <span className="text-slate-400">sin definir</span>}</td>
            <td>{rest === null ? '' : rest <= 0 ? <b className="text-red-600">atrasado {fmtN(-rest)} km</b> : rest <= 500 ? <b className="text-amber-600">en {fmtN(rest)} km</b> : <b className="text-green-600">en {fmtN(rest)} km</b>}</td></tr>); })}</Table> : <p className="text-sm text-slate-400">Sin vehículos.</p>}
      </Card>
      {list.length ? (
        <Table head={['Fecha', 'Vehículo', 'Tipo', 'Km', 'Repuestos', 'Mano de obra', 'Total', '']}>{list.map(e => (
          <tr key={e.id}><td>{fmtDate(e.fecha)}</td><td>{vName(vehicles.find(v => v.id === e.vehicle_id))}</td><td>{e.categoria}{e.descripcion && <div className="text-xs text-slate-500">{e.descripcion}</div>}</td><td>{e.km ? fmtN(e.km) : ''}</td><td>{money(e.repuestos, e.moneda)}</td><td>{money(e.mano_obra, e.moneda)}</td><td><b>{money(e.repuestos + e.mano_obra, e.moneda)}</b></td>
            <td className="whitespace-nowrap text-right">{edit && <><Btn size="sm" variant="sec" onClick={() => setForm({ e })}>Editar</Btn> <Btn size="sm" variant="sec" onClick={() => del(e)}>Eliminar</Btn></>}</td></tr>))}</Table>
      ) : <Empty>Todavía no registraste mantenimientos ni gastos.</Empty>}
      {form && <ExpenseForm expense={form.e} onClose={() => setForm(null)} />}
    </div>
  );
}
