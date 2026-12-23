import type { Client, Expense, Incident, Moneda, Payment, Politicas, Recargo, Reservation, Settings, TipoRecargo, Vehicle } from './types';
import { T, addDaysStr, diffDaysStr, fmtDT, fmtDate, fmtN, money, nowIso, todayStr, toLocalInput } from './format';

export interface Data { vehicles: Vehicle[]; clients: Client[]; reservations: Reservation[]; payments: Payment[]; expenses: Expense[]; incidents: Incident[]; settings: Settings }

export const vName = (v?: Vehicle | null) => (v ? `${v.marca} ${v.modelo}${v.anio ? ' ' + v.anio : ''}` : '(vehículo eliminado)');
export const cName = (c?: Client | null, r?: Reservation) => (c ? c.nombre : r?.solicitante?.nombre ? r.solicitante.nombre + ' (solicitud web)' : '(sin cliente)');

export const conv = (n: number, from: Moneda, to: Moneda, tc: number) => (from === to ? n : from === 'USD' ? n * tc : n / tc);
export const toPYG = (n: number, m: Moneda, tc: number) => conv(n, m || 'PYG', 'PYG', tc);

const BLOCK = (r: Reservation) => r.estado === 'Confirmada' || r.estado === 'Activa';
/** Una reserva activa y vencida sigue ocupando el vehículo hasta que se reciba. */
export const effEnd = (r: Reservation) => (r.estado === 'Activa' && T(r.fin) < Date.now() ? Date.now() : T(r.fin));

export type VStatus = 'Disponible' | 'Reservado' | 'Alquilado' | 'En taller' | 'Inactivo';
export function vStatus(v: Vehicle, reservations: Reservation[]): VStatus {
  if (v.estado === 'En taller' || v.estado === 'Inactivo') return v.estado;
  const now = Date.now(); const rs = reservations.filter(r => r.vehicle_id === v.id);
  if (rs.some(r => r.tipo === 'mantenimiento' && BLOCK(r) && T(r.inicio) <= now && T(r.fin) > now)) return 'En taller';
  if (rs.some(r => r.tipo === 'alquiler' && r.estado === 'Activa')) return 'Alquilado';
  if (rs.some(r => r.tipo === 'alquiler' && r.estado === 'Confirmada' && T(r.fin) > now)) return 'Reservado';
  return 'Disponible';
}
/** Tarifa: meses + semanas + días, con el precio que corresponda de cada vehículo. */
export function calcPrecio(v: Pick<Vehicle, 'precio_dia' | 'precio_semana' | 'precio_mes'> | undefined, inicioIso: string, finIso: string): number {
  if (!v || !inicioIso || !finIso) return 0;
  const h = (T(finIso) - T(inicioIso)) / 36e5; if (h <= 0) return 0;
  let d = Math.ceil(h / 24); const m = Math.floor(d / 30); d -= m * 30; const w = Math.floor(d / 7); d -= w * 7;
  return m * (v.precio_mes || v.precio_dia * 30) + w * (v.precio_semana || v.precio_dia * 7) + d * v.precio_dia;
}
export const diasAlquiler = (r: Reservation) => Math.max(1, Math.ceil((T(r.fin) - T(r.inicio)) / 864e5));

export function resumenPago(r: Reservation, payments: Payment[], tc: number) {
  const m = r.moneda || 'PYG'; const ps = payments.filter(p => p.reservation_id === r.id);
  const c = (p: Payment) => conv(p.monto, p.moneda, m, tc);
  const pagado = ps.filter(p => p.tipo === 'Seña' || p.tipo === 'Pago').reduce((a, p) => a + c(p), 0);
  const garantia = ps.filter(p => p.tipo === 'Garantía').reduce((a, p) => a + c(p), 0) - ps.filter(p => p.tipo === 'Devolución de garantía').reduce((a, p) => a + c(p), 0);
  const total = totalReserva(r);
  return { m, pagado, garantia, total, recargos: totalRecargos(r), saldo: total - pagado, ps };
}

/** Cargos adicionales (atraso, km, combustible, multas...) que se suman al precio base. */
export const totalRecargos = (r: Reservation) => (r.recargos || []).reduce((a, x) => a + (Number(x.monto) || 0), 0);
export const totalReserva = (r: Reservation) => r.precio_total + totalRecargos(r);

export const NIVEL_COMB: Record<string, number> = { Lleno: 4, '3/4': 3, '1/2': 2, '1/4': 1, Reserva: 0 };
export interface Sugerencia { tipo: TipoRecargo; descripcion: string; monto: number }

/** Calcula recargos sugeridos según las políticas de la agencia. Son solo sugerencias: el usuario las revisa antes de aplicarlas. */
export function sugerirRecargos(r: Reservation, v: Vehicle | undefined, pol: Politicas, tc: number, ahora = Date.now()): Sugerencia[] {
  const out: Sugerencia[] = []; const aMoneda = (pyg: number) => Math.round(conv(pyg, 'PYG', r.moneda, tc) * 100) / 100;
  const precioDia = v?.precio_dia || 0;
  // Atraso
  const fin = T(r.fin); const entrega = r.checkin ? Date.parse(r.checkin.fecha) : ahora; const tol = pol.tolerancia_min ?? 60;
  const atrasoMin = (entrega - fin) / 60000;
  if (precioDia > 0 && atrasoMin > tol) {
    if (pol.atraso_modo === 'dia') { const dias = Math.ceil(atrasoMin / 1440); out.push({ tipo: 'Atraso', descripcion: `Atraso de ${dias} día(s) en la devolución`, monto: aMoneda(dias * precioDia) }); }
    else { const horas = Math.ceil((atrasoMin - tol) / 60); out.push({ tipo: 'Atraso', descripcion: `Atraso de ${horas} hora(s) pasada la tolerancia de ${tol} min`, monto: aMoneda((horas * precioDia) / 24) }); }
  }
  // Kilometraje excedido
  if (r.checkout && r.checkin && (pol.km_incluidos_dia || 0) > 0 && (pol.precio_km_extra || 0) > 0) {
    const rec = r.checkin.km - r.checkout.km; const incl = (pol.km_incluidos_dia || 0) * diasAlquiler(r); const exceso = rec - incl;
    if (exceso > 0) out.push({ tipo: 'Kilometraje', descripcion: `${fmtN(exceso)} km sobre los ${fmtN(incl)} km incluidos`, monto: aMoneda(exceso * (pol.precio_km_extra || 0)) });
  }
  // Combustible faltante
  if (r.checkout && r.checkin && (pol.combustible_cuarto || 0) > 0) {
    const falta = (NIVEL_COMB[r.checkout.combustible] ?? 0) - (NIVEL_COMB[r.checkin.combustible] ?? 0);
    if (falta > 0) out.push({ tipo: 'Combustible', descripcion: `Falta ${falta} cuarto(s) de tanque (salió ${r.checkout.combustible}, volvió ${r.checkin.combustible})`, monto: aMoneda(falta * (pol.combustible_cuarto || 0)) });
  }
  return out;
}
export const nuevoRecargo = (x: { tipo: TipoRecargo; descripcion: string; monto: number; incident_id?: string }): Recargo => ({ id: Math.random().toString(36).slice(2, 10), fecha: todayStr(), ...x });
export const IN_TYPES = ['Seña', 'Pago', 'Gasto adicional'];
export const hasDebt = (r: Reservation, payments: Payment[], tc: number) =>
  r.tipo === 'alquiler' && ['Confirmada', 'Activa', 'Finalizada'].includes(r.estado) && toPYG(resumenPago(r, payments, tc).saldo, r.moneda, tc) > 1;
export const gastoTotal = (e: Expense, tc: number) => toPYG((Number(e.repuestos) || 0) + (Number(e.mano_obra) || 0), e.moneda, tc);

export interface Alert { nivel: 'crit' | 'warn' | 'info'; tipo: string; texto: string; sub: string; to: string; id: string }
export function computeAlerts(d: Data): Alert[] {
  const A: Alert[] = []; const today = todayStr(); const now = Date.now(); const tc = d.settings.tipo_cambio;
  const add = (nivel: Alert['nivel'], tipo: string, texto: string, sub: string, to: string, id: string) => A.push({ nivel, tipo, texto, sub, to, id });
  const diasSeguro = d.settings.politicas?.dias_aviso_seguro ?? 5;
  const venc = (f: string | null | undefined, label: string, who: string, to: string, id: string, dias = 30) => {
    if (!f) return; const k = diffDaysStr(today, f);
    if (k < 0) add('crit', label, `${label} vencido`, `${who} · venció el ${fmtDate(f)}`, to, id);
    else if (k <= dias) add('warn', label, `${label} vence en ${k} día${k === 1 ? '' : 's'}`, `${who} · ${fmtDate(f)}`, to, id);
  };
  d.vehicles.filter(v => v.estado !== 'Inactivo').forEach(v => {
    const who = `${vName(v)} · ${v.matricula}`;
    venc(v.seguro_vence, 'Seguro', who, '/flota', v.id, diasSeguro); venc(v.hab_vence, 'Habilitación', who, '/flota', v.id);
    if (v.mant_cada_km) {
      const rest = (v.ult_mant_km || 0) + v.mant_cada_km - (v.km || 0);
      if (rest <= 0) add('crit', 'Mantenimiento', 'Mantenimiento por kilometraje atrasado', `${vName(v)} · pasado por ${fmtN(-rest)} km`, '/mantenimiento', v.id);
      else if (rest <= 500) add('warn', 'Mantenimiento', `Mantenimiento en ${fmtN(rest)} km`, vName(v), '/mantenimiento', v.id);
    }
  });
  d.clients.forEach(c => venc(c.lic_vence, 'Licencia', c.nombre, '/clientes', c.id));
  d.reservations.forEach(r => {
    const v = d.vehicles.find(x => x.id === r.vehicle_id); const c = d.clients.find(x => x.id === r.client_id);
    const who = `${vName(v)} · ${cName(c, r)}`;
    if (r.tipo === 'alquiler' && r.estado === 'Activa') {
      if (T(r.fin) < now) add('crit', 'Devolución', 'Devolución atrasada', `${who} · debía volver el ${fmtDT(r.fin)}`, '/reservas', r.id);
      else if (T(r.fin) - now <= 48 * 36e5) add('warn', 'Devolución', 'Próxima devolución', `${who} · ${fmtDT(r.fin)}`, '/reservas', r.id);
    }
    if (r.tipo === 'alquiler' && r.estado === 'Confirmada' && T(r.inicio) > now && T(r.inicio) - now <= 48 * 36e5) add('info', 'Reserva', 'Reserva próxima a iniciar', `${who} · ${fmtDT(r.inicio)}`, '/reservas', r.id);
    if (r.tipo === 'alquiler' && r.estado === 'Pendiente') add('info', 'Solicitud', 'Solicitud de reserva pendiente de confirmar', who, '/reservas', r.id);
    if (hasDebt(r, d.payments, tc)) { const s = resumenPago(r, d.payments, tc); add('warn', 'Pago', 'Pago pendiente', `${who} · saldo ${money(s.saldo, s.m)}`, '/reservas', r.id); }
  });
  const ord = { crit: 0, warn: 1, info: 2 };
  for (const i of d.incidents || []) if (i.estado === 'Pendiente') add('warn', 'Incidente', i.tipo === 'multa' ? 'Multa pendiente de resolver' : i.tipo === 'siniestro' ? 'Siniestro pendiente de resolver' : 'Incidente pendiente de resolver', `${vName(d.vehicles.find(v => v.id === i.vehicle_id))} · ${fmtDate(i.fecha)} · ${money(i.monto, i.moneda)}`, '/incidentes', i.id);
  return A.sort((a, b) => ord[a.nivel] - ord[b.nivel]);
}

export function monthSeries(d: Data) {
  const [y, m] = todayStr().split('-').map(Number); const tc = d.settings.tipo_cambio; const out = [];
  const names = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  for (let i = 5; i >= 0; i--) {
    let mm = m - i, yy = y; while (mm <= 0) { mm += 12; yy--; }
    const k = `${yy}-${String(mm).padStart(2, '0')}`;
    out.push({
      k, label: `${names[mm - 1]} ${String(yy).slice(2)}`,
      Ingresos: Math.round(d.payments.filter(p => IN_TYPES.includes(p.tipo) && p.fecha.startsWith(k)).reduce((a, p) => a + toPYG(p.monto, p.moneda, tc), 0)),
      Gastos: Math.round(d.expenses.filter(e => e.fecha.startsWith(k)).reduce((a, e) => a + gastoTotal(e, tc), 0))
    });
  }
  return out;
}
export { addDaysStr, nowIso, toLocalInput };
