import { DOW, T, addDaysStr, dow, fmtDT, fromLocalInput, todayStr } from '../lib/format';
import { cName, effEnd, vName, vStatus } from '../lib/logic';
import type { Client, Reservation, Vehicle } from '../lib/types';

const COLOR: Record<string, string> = {
  Confirmada: 'bg-blue-600', Activa: 'bg-violet-600', Pendiente: 'bg-amber-400 text-slate-900', Finalizada: 'bg-slate-400',
  Bloqueo: 'bg-slate-700', Mantenimiento: 'bg-red-600'
};
export const clsOf = (r: Reservation) => (r.tipo === 'alquiler' ? r.estado : r.tipo === 'mantenimiento' ? 'Mantenimiento' : 'Bloqueo');

export function Timeline({ vehicles, reservations, clients, start, span, onOpen, onCell }: {
  vehicles: Vehicle[]; reservations: Reservation[]; clients: Client[]; start: string; span: number;
  onOpen: (r: Reservation) => void; onCell: (vehicleId: string, day: string) => void;
}) {
  const wS = T(fromLocalInput(start + 'T00:00')), wE = T(fromLocalInput(addDaysStr(start, span) + 'T00:00')), now = Date.now(), today = todayStr();
  const days = Array.from({ length: span }, (_, i) => addDaysStr(start, i));
  const pct = (t: number) => ((t - wS) / (wE - wS)) * 100;
  const vs = vehicles.filter(v => v.estado !== 'Inactivo');
  if (!vs.length) return <div className="rounded-xl border border-dashed p-8 text-center text-slate-500">Cargá vehículos en Flota para ver el calendario.</div>;
  void DOW;
  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
      <div style={{ minWidth: 190 + span * 44 }}>
        <div className="flex border-b border-slate-200 bg-slate-50">
          <div className="sticky left-0 z-10 w-44 shrink-0 border-r border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-600">Vehículo</div>
          <div className="grid flex-1" style={{ gridTemplateColumns: `repeat(${span},1fr)` }}>
            {days.map(d => <div key={d} className={`border-r border-slate-200 py-1 text-center text-[11px] ${d === today ? 'bg-orange-100 font-bold text-orange-800' : 'text-slate-500'}`}>{dow(d)}<br />{d.slice(8)}/{d.slice(5, 7)}</div>)}
          </div>
        </div>
        {vs.map(v => {
          const bars = reservations.filter(r => r.vehicle_id === v.id && r.estado !== 'Cancelada' && (r.estado !== 'Pendiente' || r.tipo === 'alquiler') && T(r.inicio) < wE && effEnd(r) > wS);
          return (
            <div key={v.id} className="flex border-b border-slate-100">
              <div className="sticky left-0 z-10 w-44 shrink-0 border-r border-slate-200 bg-white px-3 py-2 text-xs"><b className="block text-slate-800">{vName(v)}</b><span className="text-slate-500">{v.matricula} · {vStatus(v, reservations)}</span></div>
              <div className="relative min-h-[46px] flex-1 cursor-cell"
                style={{ backgroundImage: 'linear-gradient(to right,#e5e9f0 1px,transparent 1px)', backgroundSize: `calc(100%/${span}) 100%` }}
                onClick={e => { if ((e.target as HTMLElement).closest('button')) return; const r = e.currentTarget.getBoundingClientRect(); onCell(v.id, days[Math.min(span - 1, Math.max(0, Math.floor(((e.clientX - r.left) / r.width) * span)))]); }}>
                {now >= wS && now <= wE && <div className="pointer-events-none absolute bottom-0 top-0 z-[1] w-0.5 bg-orange-500" style={{ left: pct(now) + '%' }} />}
                {bars.map(r => {
                  const a = Math.max(T(r.inicio), wS), b = Math.min(effEnd(r), wE), late = r.estado === 'Activa' && T(r.fin) < now;
                  const txt = r.tipo === 'alquiler' ? cName(clients.find(c => c.id === r.client_id), r) : r.tipo === 'mantenimiento' ? 'Mantenimiento' : 'Bloqueado';
                  return <button key={r.id} onClick={() => onOpen(r)} title={`${txt} · ${fmtDT(r.inicio)} → ${fmtDT(r.fin)}`}
                    className={`absolute top-[7px] z-[2] h-8 overflow-hidden text-ellipsis whitespace-nowrap rounded-md px-2 text-left text-[11.5px] text-white ${COLOR[clsOf(r)]} ${late ? 'outline outline-2 outline-red-600' : ''}`}
                    style={{ left: pct(a) + '%', width: Math.max(pct(b) - pct(a), 1.4) + '%' }}>{txt}</button>;
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
