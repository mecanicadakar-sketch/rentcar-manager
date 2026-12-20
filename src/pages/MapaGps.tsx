import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useData } from '../context/Data';
import { api } from '../lib/api';
import { vName, vStatus } from '../lib/logic';
import { Badge, Btn, Card, Empty } from '../components/ui';
import { fmtDT } from '../lib/format';

interface P { vehicle_id: string; lat: number; lng: number; velocidad: number; fecha: string | null; estado: string; encendido: boolean | null; bateria: number | null; km: number | null }
const COLOR: Record<string, string> = { Disponible: '#16a34a', Reservado: '#2563eb', Alquilado: '#f97316', 'En taller': '#dc2626', Inactivo: '#64748b' };
const HORAS_SIN_SENAL = 6;
const hace = (iso: string | null) => { if (!iso) return 'sin datos'; const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000)); return m < 1 ? 'recién' : m < 60 ? `hace ${m} min` : m < 1440 ? `hace ${Math.round(m / 60)} h` : `hace ${Math.round(m / 1440)} días`; };
const sinSenal = (iso: string | null) => !iso || Date.now() - Date.parse(iso) > HORAS_SIN_SENAL * 36e5;

export default function MapaGps() {
  const { vehicles, reservations } = useData();
  const [pos, setPos] = useState<P[]>([]); const [cfg, setCfg] = useState<boolean | null>(null); const [err, setErr] = useState(''); const [upd, setUpd] = useState<Date | null>(null);
  const el = useRef<HTMLDivElement>(null); const map = useRef<L.Map | null>(null); const layer = useRef<L.LayerGroup | null>(null); const fitted = useRef(false);

  const load = useCallback(async () => {
    try { const r = await api('gps_posiciones'); setCfg(r.configurado === true); setErr(r.error || ''); setPos((r.posiciones as P[]) || []); setUpd(new Date()); }
    catch (e) { setErr((e as Error).message); setCfg(c => c ?? true); }
  }, []);
  useEffect(() => { load(); const t = setInterval(load, 30000); return () => clearInterval(t); }, [load]);

  const filas = useMemo(() => vehicles.filter(v => v.gps_imei).map(v => ({ v, p: pos.find(x => x.vehicle_id === v.id), st: vStatus(v, reservations) })), [vehicles, pos, reservations]);
  const sinGps = vehicles.filter(v => !v.gps_imei).length;

  useEffect(() => {
    if (cfg === null || !el.current || map.current) return;
    map.current = L.map(el.current).setView([-27.33, -55.87], 11);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(map.current);
    layer.current = L.layerGroup().addTo(map.current);
    return () => { map.current?.remove(); map.current = null; };
  }, [cfg]);

  useEffect(() => {
    if (!map.current || !layer.current) return; layer.current.clearLayers(); const pts: L.LatLngExpression[] = [];
    filas.forEach(({ v, p, st }) => { if (!p) return; pts.push([p.lat, p.lng]);
      const icon = L.divIcon({ className: '', iconSize: [30, 30], iconAnchor: [15, 15], html: `<div style="width:30px;height:30px;border-radius:50%;background:${COLOR[st]};border:3px solid #fff;box-shadow:0 1px 5px #0006;display:flex;align-items:center;justify-content:center;font-size:14px;opacity:${sinSenal(p.fecha) ? 0.5 : 1}">🚗</div>` });
      L.marker([p.lat, p.lng], { icon }).addTo(layer.current!).bindPopup(`<b>${vName(v)}</b><br>${v.matricula}<br>${st} · ${p.velocidad} km/h<br>Último reporte: ${hace(p.fecha)}<br><a target="_blank" rel="noopener" href="https://www.google.com/maps?q=${p.lat},${p.lng}">Abrir en Google Maps</a>`); });
    if (pts.length && !fitted.current) { map.current.fitBounds(L.latLngBounds(pts), { padding: [40, 40], maxZoom: 15 }); fitted.current = true; }
  }, [filas]);

  const ir = (p?: P) => { if (p && map.current) map.current.setView([p.lat, p.lng], 16); };
  if (cfg === null) return <div className="p-6 text-slate-500">Cargando…</div>;
  if (!cfg) return <Empty>El rastreo GPS todavía no está activado para tu agencia. Cuando contrates el servicio, el administrador general lo conecta y los vehículos aparecen acá.</Empty>;
  return (
    <div className="space-y-3">
      {err && <div className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">No se pudo actualizar la ubicación: {err}</div>}
      <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">{Object.entries(COLOR).map(([k, c]) => <span key={k}><i className="mr-1 inline-block h-3 w-3 rounded-full align-middle" style={{ background: c }} />{k}</span>)}<span className="flex-1" />{upd && <span>Actualizado {upd.toLocaleTimeString('es-PY', { hour: '2-digit', minute: '2-digit' })}</span>}<Btn size="sm" variant="sec" onClick={load}>Actualizar</Btn></div>
      <div className="grid gap-3 lg:grid-cols-3">
        <div className="lg:col-span-2"><div ref={el} className="h-[60vh] min-h-[320px] w-full overflow-hidden rounded-xl border border-slate-200" /></div>
        <Card title={`Vehículos con GPS (${filas.length})`}>
          {filas.length ? <ul className="max-h-[56vh] divide-y divide-slate-100 overflow-y-auto">{filas.map(({ v, p, st }) => (
            <li key={v.id} className="py-2 text-sm"><div className="flex items-center gap-2"><b className="flex-1 truncate">{vName(v)}</b><Badge text={st} /></div>
              <div className="text-xs text-slate-500">{v.matricula} · {p ? <>{p.velocidad} km/h · {hace(p.fecha)}{sinSenal(p.fecha) && <b className="text-red-600"> · sin señal</b>}{p.encendido === false && ' · apagado'}{p.bateria !== null && ` · batería ${p.bateria}%`}</> : <b className="text-red-600">sin ubicación todavía</b>}</div>
              {p && <div className="mt-1 flex gap-2"><Btn size="sm" variant="sec" onClick={() => ir(p)}>Ver en el mapa</Btn><a className="rounded-lg border border-slate-300 px-3 py-1 text-xs font-semibold text-navy hover:bg-slate-50" target="_blank" rel="noopener noreferrer" href={`https://www.google.com/maps?q=${p.lat},${p.lng}`}>Google Maps</a></div>}
              {p?.fecha && <div className="text-[11px] text-slate-400">{fmtDT(p.fecha)}</div>}</li>))}</ul> : <p className="text-sm text-slate-400">Ningún vehículo tiene IMEI cargado. Cargalo en Flota → editar vehículo → Rastreo GPS.</p>}
          {sinGps > 0 && filas.length > 0 && <p className="mt-2 text-xs text-slate-400">{sinGps} vehículo(s) sin GPS.</p>}
        </Card>
      </div>
    </div>
  );
}
