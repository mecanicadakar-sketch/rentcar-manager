import { useMemo, useState } from 'react';
import { useData } from '../context/Data';
import { useAuth } from '../context/Auth';
import { Btn, Card, Empty, Kpi, Table, inp } from '../components/ui';
import PaymentForm, { rLabel } from '../components/PaymentForm';
import ExpenseForm from '../components/ExpenseForm';
import { IN_TYPES, cName, gastoTotal, hasDebt, resumenPago, toPYG, vName } from '../lib/logic';
import { fmtDate, money, monthStart, todayStr } from '../lib/format';
import { exportPDF, exportXLSX, type TableData } from '../lib/export';
import { Link } from 'react-router-dom';

export default function Caja() {
  const d = useData(); const { can } = useAuth(); const tc = d.settings.tipo_cambio; const edit = can('caja', true);
  const [desde, setDesde] = useState(monthStart()); const [hasta, setHasta] = useState(todayStr()); const [pay, setPay] = useState(false); const [exp, setExp] = useState(false);
  const s = useMemo(() => {
    const inR = (x: string) => x >= desde && x <= hasta; const ps = d.payments.filter(p => inR(p.fecha)), es = d.expenses.filter(e => inR(e.fecha));
    const sum = (t: string) => ps.filter(p => p.tipo === t).reduce((a, p) => a + toPYG(p.monto, p.moneda, tc), 0);
    const ing = ps.filter(p => IN_TYPES.includes(p.tipo)).reduce((a, p) => a + toPYG(p.monto, p.moneda, tc), 0), egr = es.reduce((a, e) => a + gastoTotal(e, tc), 0);
    const hoy = d.payments.filter(p => p.fecha === todayStr()); const by: Record<string, number> = {};
    hoy.forEach(p => { const k = `${p.metodo}|${p.moneda}`; by[k] = (by[k] || 0) + (p.tipo === 'Devolución de garantía' ? -p.monto : p.monto); });
    const mov = [
      ...ps.map(p => { const r = d.reservations.find(x => x.id === p.reservation_id); return { f: p.fecha, t: p.tipo, det: r ? rLabel(r, d) : '(reserva eliminada)', m: p.metodo, mon: p.moneda, v: p.monto, neg: p.tipo === 'Devolución de garantía', rid: p.reservation_id }; }),
      ...es.map(e => ({ f: e.fecha, t: 'Gasto: ' + e.categoria, det: vName(d.vehicles.find(v => v.id === e.vehicle_id)), m: '', mon: e.moneda, v: e.repuestos + e.mano_obra, neg: true, rid: '' }))
    ].sort((a, b) => b.f.localeCompare(a.f));
    return { ing, egr, dep: sum('Garantía'), dev: sum('Devolución de garantía'), by, mov, deudas: d.reservations.filter(r => hasDebt(r, d.payments, tc)) };
  }, [d, desde, hasta, tc]);
  const tabla = (): TableData => ({ title: 'Movimientos de caja', subtitle: `Período ${fmtDate(desde)} al ${fmtDate(hasta)}`, head: ['Fecha', 'Tipo', 'Detalle', 'Método', 'Moneda', 'Monto'], rows: s.mov.map(m => [fmtDate(m.f), m.t, m.det, m.m, m.mon, (m.neg ? '-' : '') + money(m.v, m.mon as 'PYG' | 'USD')]), foot: ['', '', '', '', 'Balance (Gs.)', money(s.ing - s.egr)] });
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2"><label className="text-sm text-slate-500">Desde</label><input className={inp + ' !w-auto'} type="date" value={desde} onChange={e => setDesde(e.target.value)} /><label className="text-sm text-slate-500">Hasta</label><input className={inp + ' !w-auto'} type="date" value={hasta} onChange={e => setHasta(e.target.value)} /><div className="flex-1" />
        <Btn variant="sec" size="sm" onClick={() => exportPDF(tabla(), d.settings.agencia.nombre || '', 'caja')}>PDF</Btn><Btn variant="sec" size="sm" onClick={() => exportXLSX(tabla(), 'caja')}>Excel</Btn>
        {can('mantenimiento', true) && <Btn variant="sec" onClick={() => setExp(true)}>+ Registrar gasto</Btn>}{edit && <Btn onClick={() => setPay(true)}>+ Registrar pago</Btn>}</div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5"><Kpi label="Ingresos" value={money(s.ing)} tone="green" /><Kpi label="Egresos (gastos)" value={money(s.egr)} tone="red" /><Kpi label="Balance" value={money(s.ing - s.egr)} tone={s.ing - s.egr >= 0 ? 'green' : 'red'} /><Kpi label="Garantías recibidas" value={money(s.dep)} tone="blue" /><Kpi label="Garantías devueltas" value={money(s.dev)} tone="orange" /></div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title={`Cierre de caja de hoy (${fmtDate(todayStr())})`}>{Object.keys(s.by).length ? <table className="w-full text-sm"><tbody>{Object.entries(s.by).map(([k, v]) => { const [m, mon] = k.split('|'); return <tr key={k} className="border-b border-slate-100"><td className="py-1.5">{m}</td><td className="py-1.5 text-right font-semibold">{money(v, mon as 'PYG' | 'USD')}</td></tr>; })}</tbody></table> : <p className="text-sm text-slate-400">Hoy no hay movimientos de pago.</p>}</Card>
        <Card title="Pagos pendientes">{s.deudas.length ? <table className="w-full text-sm"><tbody>{s.deudas.slice(0, 8).map(r => { const x = resumenPago(r, d.payments, tc); return <tr key={r.id} className="border-b border-slate-100"><td className="py-1.5"><Link to="/reservas" className="hover:underline">{cName(d.clients.find(c => c.id === r.client_id), r)}</Link><div className="text-xs text-slate-500">{vName(d.vehicles.find(v => v.id === r.vehicle_id))}</div></td><td className="py-1.5 text-right font-semibold text-red-600">{money(x.saldo, x.m)}</td></tr>; })}</tbody></table> : <p className="text-sm text-slate-400">No hay deudas.</p>}</Card>
      </div>
      <h3 className="font-bold text-navy">Movimientos del período</h3>
      {s.mov.length ? <Table head={['Fecha', 'Tipo', 'Detalle', 'Método', 'Monto']}>{s.mov.map((m, i) => <tr key={i}><td>{fmtDate(m.f)}</td><td>{m.t}</td><td>{m.det}</td><td>{m.m}</td><td className={m.neg ? 'font-semibold text-red-600' : 'font-semibold text-green-600'}>{m.neg ? '−' : ''}{money(m.v, m.mon as 'PYG' | 'USD')}</td></tr>)}</Table> : <Empty>Sin movimientos en este período.</Empty>}
      {pay && <PaymentForm onClose={() => setPay(false)} />}{exp && <ExpenseForm onClose={() => setExp(false)} />}
    </div>
  );
}
