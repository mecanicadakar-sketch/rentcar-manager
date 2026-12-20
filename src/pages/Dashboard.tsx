import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useData } from '../context/Data';
import { Card, Kpi } from '../components/ui';
import { IN_TYPES, cName, computeAlerts, gastoTotal, hasDebt, monthSeries, resumenPago, toPYG, vName, vStatus } from '../lib/logic';
import { fmtDT, fmtN, money, todayStr } from '../lib/format';

const COL: Record<string, string> = { Disponible: '#16a34a', Reservado: '#2563eb', Alquilado: '#7c3aed', 'En taller': '#dc2626', Inactivo: '#9ca3af' };

export default function Dashboard() {
  const d = useData(); const tc = d.settings.tipo_cambio;
  const s = useMemo(() => {
    const now = Date.now(), mk = todayStr().slice(0, 7);
    const st: Record<string, number> = {}; d.vehicles.forEach(v => { const k = vStatus(v, d.reservations); st[k] = (st[k] || 0) + 1; });
    const act = d.reservations.filter(r => r.tipo === 'alquiler' && r.estado === 'Activa');
    const devol = act.filter(r => Date.parse(r.fin) - now <= 48 * 36e5).sort((a, b) => a.fin.localeCompare(b.fin));
    const prox = d.reservations.filter(r => r.tipo === 'alquiler' && r.estado === 'Confirmada' && Date.parse(r.inicio) > now && Date.parse(r.inicio) - now <= 7 * 864e5).sort((a, b) => a.inicio.localeCompare(b.inicio));
    const ing = d.payments.filter(p => IN_TYPES.includes(p.tipo) && p.fecha.startsWith(mk)).reduce((a, p) => a + toPYG(p.monto, p.moneda, tc), 0);
    const gas = d.expenses.filter(e => e.fecha.startsWith(mk)).reduce((a, e) => a + gastoTotal(e, tc), 0);
    const pend = d.reservations.filter(r => hasDebt(r, d.payments, tc)).reduce((a, r) => a + toPYG(resumenPago(r, d.payments, tc).saldo, r.moneda, tc), 0);
    const perV = d.vehicles.map(v => { const ids = new Set(d.reservations.filter(r => r.vehicle_id === v.id).map(r => r.id)); return { name: `${v.marca} ${v.modelo} ${v.matricula}`, Ingresos: Math.round(d.payments.filter(p => ids.has(p.reservation_id) && IN_TYPES.includes(p.tipo)).reduce((a, p) => a + toPYG(p.monto, p.moneda, tc), 0)) }; }).sort((a, b) => b.Ingresos - a.Ingresos).slice(0, 8);
    return { st, act, devol, prox, ing, gas, pend, perV, series: monthSeries(d), alerts: computeAlerts(d).filter(a => a.nivel !== 'info').slice(0, 5) };
  }, [d, tc]);
  const pie = Object.entries(s.st).map(([name, value]) => ({ name, value }));
  const row = (r: (typeof d.reservations)[number], t: string) => (
    <Link to="/reservas" key={r.id} className="block border-b border-slate-100 py-2 text-sm hover:bg-slate-50"><b>{vName(d.vehicles.find(v => v.id === r.vehicle_id))}</b> · {cName(d.clients.find(c => c.id === r.client_id), r)}<br /><span className="text-xs text-slate-500">{fmtDT(t)}</span></Link>
  );
  if (d.loading) return <div className="p-10 text-center text-slate-500">Cargando…</div>;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
        <Kpi label="Total de vehículos" value={d.vehicles.length} /><Kpi label="Disponibles" value={s.st.Disponible || 0} tone="green" /><Kpi label="Alquilados" value={s.st.Alquilado || 0} tone="orange" /><Kpi label="Reservados" value={s.st.Reservado || 0} tone="blue" />
        <Kpi label="En mantenimiento" value={s.st['En taller'] || 0} tone="red" /><Kpi label="Alquileres activos" value={s.act.length} tone="orange" /><Kpi label="Próximas devoluciones (48 h)" value={s.devol.length} /><Kpi label="Reservas próximas (7 días)" value={s.prox.length} tone="blue" />
        <Kpi label="Ingresos del mes" value={money(s.ing)} tone="green" /><Kpi label="Gastos del mes" value={money(s.gas)} tone="red" /><Kpi label="Ganancia estimada" value={money(s.ing - s.gas)} tone={s.ing - s.gas >= 0 ? 'green' : 'red'} /><Kpi label="Pagos pendientes" value={money(s.pend)} tone="orange" />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Ingresos y gastos (6 meses)"><div className="h-64"><ResponsiveContainer><BarChart data={s.series}><CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="label" fontSize={12} /><YAxis fontSize={11} tickFormatter={v => fmtN(v)} width={80} /><Tooltip formatter={(v: number) => 'Gs. ' + fmtN(v)} /><Legend /><Bar dataKey="Ingresos" fill="#0f2747" radius={[4, 4, 0, 0]} /><Bar dataKey="Gastos" fill="#f97316" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></div></Card>
        <Card title="Ocupación de la flota"><div className="h-64">{pie.length ? <ResponsiveContainer><PieChart><Pie data={pie} dataKey="value" nameKey="name" innerRadius={55} outerRadius={90} paddingAngle={2}>{pie.map(p => <Cell key={p.name} fill={COL[p.name]} />)}</Pie><Tooltip /><Legend /></PieChart></ResponsiveContainer> : <p className="pt-20 text-center text-sm text-slate-400">Sin vehículos cargados.</p>}</div></Card>
        <Card title="Rendimiento por vehículo (ingresos cobrados)"><div className="h-64"><ResponsiveContainer><BarChart data={s.perV} layout="vertical" margin={{ left: 30 }}><CartesianGrid strokeDasharray="3 3" horizontal={false} /><XAxis type="number" fontSize={11} tickFormatter={v => fmtN(v)} /><YAxis type="category" dataKey="name" width={150} fontSize={11} /><Tooltip formatter={(v: number) => 'Gs. ' + fmtN(v)} /><Bar dataKey="Ingresos" fill="#f97316" radius={[0, 4, 4, 0]} /></BarChart></ResponsiveContainer></div></Card>
        <Card title="Próximos movimientos">
          <h4 className="text-xs font-bold uppercase text-slate-500">Devoluciones (48 h)</h4>{s.devol.length ? s.devol.slice(0, 5).map(r => row(r, r.fin)) : <p className="py-2 text-sm text-slate-400">Nada por ahora.</p>}
          <h4 className="mt-3 text-xs font-bold uppercase text-slate-500">Reservas próximas</h4>{s.prox.length ? s.prox.slice(0, 5).map(r => row(r, r.inicio)) : <p className="py-2 text-sm text-slate-400">Nada por ahora.</p>}
          <h4 className="mt-3 text-xs font-bold uppercase text-slate-500">Alertas importantes</h4>{s.alerts.length ? s.alerts.map((a, i) => <Link key={i} to="/alertas" className={`mt-1 block rounded-lg border-l-4 bg-slate-50 px-3 py-2 text-sm ${a.nivel === 'crit' ? 'border-red-600' : 'border-amber-500'}`}><b>{a.texto}</b><br /><span className="text-xs text-slate-500">{a.sub}</span></Link>) : <p className="py-2 text-sm text-slate-400">Sin alertas.</p>}
        </Card>
      </div>
    </div>
  );
}
