import { useMemo, useState } from 'react';
import { useData } from '../context/Data';
import { Btn, Empty, Table, inp } from '../components/ui';
import { IN_TYPES, cName, diasAlquiler, gastoTotal, hasDebt, resumenPago, toPYG, totalReserva, vName } from '../lib/logic';
import { fmtDate, fmtDT, fmtN, money, monthStart, todayStr } from '../lib/format';
import { exportPDF, exportXLSX, type TableData } from '../lib/export';

const TIPOS = [['ingresos', 'Ingresos'], ['gastos', 'Gastos'], ['rentab', 'Rentabilidad por vehículo'], ['ocupacion', 'Ocupación de la flota'], ['clientes', 'Clientes frecuentes'], ['alquileres', 'Alquileres realizados'], ['deudas', 'Deudas pendientes']] as const;

export default function Reports() {
  const d = useData(); const tc = d.settings.tipo_cambio;
  const [tipo, setTipo] = useState<(typeof TIPOS)[number][0]>('ingresos'); const [desde, setDesde] = useState(monthStart()); const [hasta, setHasta] = useState(todayStr());
  const T = useMemo<TableData>(() => {
    const ini = desde + 'T00:00:00', fin = hasta + 'T23:59:59'; const inR = (f: string) => f >= desde && f <= hasta;
    const per = `Período ${fmtDate(desde)} al ${fmtDate(hasta)}`; const rental = d.reservations.filter(r => r.tipo === 'alquiler');
    const rid = (id: string) => d.reservations.find(r => r.id === id);
    if (tipo === 'ingresos') { const ps = d.payments.filter(p => inR(p.fecha) && IN_TYPES.includes(p.tipo)); const tot = ps.reduce((a, p) => a + toPYG(p.monto, p.moneda, tc), 0);
      return { title: 'Ingresos', subtitle: per, head: ['Fecha', 'Tipo', 'Cliente', 'Vehículo', 'Método', 'Monto'], rows: ps.sort((a, b) => a.fecha.localeCompare(b.fecha)).map(p => { const r = rid(p.reservation_id); return [fmtDate(p.fecha), p.tipo, r ? cName(d.clients.find(c => c.id === r.client_id), r) : '', r ? vName(d.vehicles.find(v => v.id === r.vehicle_id)) : '', p.metodo, money(p.monto, p.moneda)]; }), foot: ['', '', '', '', 'Total (Gs.)', money(tot)] }; }
    if (tipo === 'gastos') { const es = d.expenses.filter(e => inR(e.fecha)); const tot = es.reduce((a, e) => a + gastoTotal(e, tc), 0);
      return { title: 'Gastos de mantenimiento', subtitle: per, head: ['Fecha', 'Vehículo', 'Tipo', 'Repuestos', 'Mano de obra', 'Total'], rows: es.sort((a, b) => a.fecha.localeCompare(b.fecha)).map(e => [fmtDate(e.fecha), vName(d.vehicles.find(v => v.id === e.vehicle_id)), e.categoria, money(e.repuestos, e.moneda), money(e.mano_obra, e.moneda), money(e.repuestos + e.mano_obra, e.moneda)]), foot: ['', '', '', '', 'Total (Gs.)', money(tot)] }; }
    if (tipo === 'rentab') return { title: 'Rentabilidad por vehículo', subtitle: per, head: ['Vehículo', 'Matrícula', 'Ingresos', 'Gastos', 'Resultado'], rows: d.vehicles.map(v => { const ids = new Set(d.reservations.filter(r => r.vehicle_id === v.id).map(r => r.id)); const i = d.payments.filter(p => ids.has(p.reservation_id) && inR(p.fecha) && IN_TYPES.includes(p.tipo)).reduce((a, p) => a + toPYG(p.monto, p.moneda, tc), 0); const g = d.expenses.filter(e => e.vehicle_id === v.id && inR(e.fecha)).reduce((a, e) => a + gastoTotal(e, tc), 0); return [vName(v), v.matricula, money(i), money(g), money(i - g)]; }) };
    if (tipo === 'ocupacion') { const dias = Math.max(1, Math.round((Date.parse(fin) - Date.parse(ini)) / 864e5)); return { title: 'Ocupación de la flota', subtitle: per, head: ['Vehículo', 'Matrícula', 'Días ocupado', 'Días del período', 'Ocupación'], rows: d.vehicles.map(v => { let oc = 0; d.reservations.filter(r => r.vehicle_id === v.id && ['Confirmada', 'Activa', 'Finalizada'].includes(r.estado)).forEach(r => { const a = Math.max(Date.parse(r.inicio), Date.parse(ini)), b = Math.min(Date.parse(r.fin), Date.parse(fin)); if (b > a) oc += (b - a) / 864e5; }); oc = Math.min(oc, dias); return [vName(v), v.matricula, oc.toFixed(1), dias, Math.round((oc / dias) * 100) + '%']; }) }; }
    if (tipo === 'clientes') { const m: Record<string, { n: string; q: number; t: number }> = {}; rental.filter(r => r.client_id && r.estado !== 'Cancelada' && r.inicio.slice(0, 10) >= desde && r.inicio.slice(0, 10) <= hasta).forEach(r => { const c = d.clients.find(x => x.id === r.client_id); const k = r.client_id as string; m[k] ||= { n: c?.nombre || '', q: 0, t: 0 }; m[k].q++; m[k].t += toPYG(totalReserva(r), r.moneda, tc); });
      return { title: 'Clientes frecuentes', subtitle: per, head: ['Cliente', 'Alquileres', 'Total facturado'], rows: Object.values(m).sort((a, b) => b.q - a.q || b.t - a.t).map(x => [x.n, x.q, money(x.t)]) }; }
    if (tipo === 'alquileres') { const rs = rental.filter(r => r.estado !== 'Cancelada' && r.inicio.slice(0, 10) >= desde && r.inicio.slice(0, 10) <= hasta).sort((a, b) => a.inicio.localeCompare(b.inicio));
      return { title: 'Alquileres', subtitle: per, head: ['Nº', 'Cliente', 'Vehículo', 'Entrega', 'Devolución', 'Días', 'Estado', 'Total'], rows: rs.map(r => [r.numero, cName(d.clients.find(c => c.id === r.client_id), r), vName(d.vehicles.find(v => v.id === r.vehicle_id)), fmtDT(r.inicio), fmtDT(r.fin), diasAlquiler(r), r.estado, money(totalReserva(r), r.moneda)]) }; }
    const rs = d.reservations.filter(r => hasDebt(r, d.payments, tc)); return { title: 'Deudas pendientes', subtitle: 'Al ' + fmtDate(todayStr()), head: ['Nº', 'Cliente', 'Vehículo', 'Total', 'Pagado', 'Saldo'], rows: rs.map(r => { const x = resumenPago(r, d.payments, tc); return [r.numero, cName(d.clients.find(c => c.id === r.client_id), r), vName(d.vehicles.find(v => v.id === r.vehicle_id)), money(x.total, x.m), money(x.pagado, x.m), money(x.saldo, x.m)]; }) };
  }, [d, tipo, desde, hasta, tc]);
  const file = 'reporte-' + tipo;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2"><select className={inp + ' !w-auto'} value={tipo} onChange={e => setTipo(e.target.value as typeof tipo)}>{TIPOS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        {tipo !== 'deudas' && <><input className={inp + ' !w-auto'} type="date" value={desde} onChange={e => setDesde(e.target.value)} /><input className={inp + ' !w-auto'} type="date" value={hasta} onChange={e => setHasta(e.target.value)} /></>}
        <div className="flex-1" /><Btn variant="sec" size="sm" onClick={() => exportPDF(T, d.settings.agencia.nombre || '', file)}>Exportar PDF</Btn><Btn variant="sec" size="sm" onClick={() => exportXLSX(T, file)}>Exportar Excel</Btn></div>
      <h3 className="font-bold text-navy">{T.title} <span className="text-sm font-normal text-slate-500">{T.subtitle} · {fmtN(T.rows.length)} filas</span></h3>
      {T.rows.length ? <Table head={T.head}>{T.rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}{T.foot && <tr className="font-bold">{T.foot.map((c, j) => <td key={j}>{c}</td>)}</tr>}</Table> : <Empty>No hay datos para este reporte en el período elegido.</Empty>}
    </div>
  );
}
