import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useData } from '../context/Data';
import { api } from '../lib/api';
import { vName, vStatus, type VStatus } from '../lib/logic';
import { Badge, Btn, Card, Empty } from '../components/ui';
import { fmtDT } from '../lib/format';

interface P { vehicle_id: string; lat: number; lng: number; velocidad: number; fecha: string | null; estado: string; encendido: boolean | null; bateria: number | null; km: number | null }
interface Fila { id: string; nombre: string; matricula: string; st: VStatus; p?: P }
const COLOR: Record<string, string> = { Disponible: '#16a34a', Reservado: '#2563eb', Alquilado: '#f97316', 'En taller': '#dc2626', Inactivo: '#64748b' };
const HORAS_SIN_SENAL = 6;
const hace = (iso: string | null) => { if (!iso) return 'sin datos'; const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000)); return m < 1 ? 'recién' : m < 60 ? `hace ${m} min` : m < 1440 ? `hace ${Math.round(m / 60)} h` : `hace ${Math.round(m / 1440)} días`; };
const sinSenal = (iso: string | null) => !iso || Date.now() - Date.parse(iso) > HORAS_SIN_SENAL * 36e5;

// --- Demostración: autos ficticios en Encarnación (no se guarda nada) ---
const DEMO_BASE: { lat: number; lng: number; st: VStatus; v: number; min: number; bat: number }[] = [
  { lat: -27.3306, lng: -55.8667, st: 'Alquilado', v: 54, min: 1, bat: 92 }, { lat: -27.348, lng: -55.853, st: 'Disponible', v: 0, min: 3, bat: 88 },
  { lat: -27.315, lng: -55.89, st: 'Alquilado', v: 38, min: 2, bat: 75 }, { lat: -27.36, lng: -55.88, st: 'Reservado', v: 0, min: 6, bat: 95 },
  { lat: -27.325, lng: -55.835, st: 'En taller', v: 0, min: 500, bat: 60 }
];
const DEMO_VEH = [['Toyota Vitz 2019', 'AAXX 123'], ['Kia Rio 2020', 'BCDE 456'], ['Hyundai HB20 2021', 'CFGH 789'], ['Chevrolet Onix 2022', 'DIJK 321'], ['Nissan Versa 2018', 'EMNP 654']];
const demoInicial = (nombres: [string, string][]): Fila[] => DEMO_BASE.map((b, i) => ({ id: 'demo' + i, nombre: nombres[i]?.[0] || DEMO_VEH[i][0], matricula: nombres[i]?.[1] || DEMO_VEH[i][1], st: b.st,
  p: { vehicle_id: 'demo' + i, lat: b.lat, lng: b.lng, velocidad: b.v, fecha: new Date(Date.now() - b.min * 60000).toISOString(), estado: 'online', encendido: b.v > 0, bateria: b.bat, km: null } }));

export default function MapaGps() {
  const { vehicles, reservations } = useData();
  const [pos, setPos] = useState<P[]>([]); const [cfg, setCfg] = useState<boolean | null>(null); const [err, setErr] = useState(''); const [upd, setUpd] = useState<Date | null>(null);
  const [demo, setDemo] = useState<Fila[] | null>(null);
  const el = useRef<HTMLDivElement>(null); const map = useRef<L.Map | null>(null); const layer = useRef<L.LayerGroup | null>(null); const fitted = useRef(false);

  const load = useCallback(async () => {
    try { const r = await api('gps_posiciones'); setCfg(r.configurado === true); setErr(r.error || ''); setPos((r.posiciones as P[]) || []); setUpd(new Date()); }
    catch (e) { setErr((e as Error).message); setCfg(c => c ?? true); }
  }, []);
  useEffect(() => { load(); const t = setInterval(load, 30000); return () => clearInterval(t); }, [load]);

  // La demostración mueve los autos "Alquilado" para mostrar el seguimiento en vivo.
  useEffect(() => {
    if (!demo) return;
    const t = setInterval(() => setDemo(d => d && d.map((f, i) => f.st !== 'Alquilado' || !f.p ? f : { ...f, p: { ...f.p, lat: f.p.lat + 0.00035 * Math.sin(Date.now() / 20000 + i), lng: f.p.lng + 0.00045 * Math.cos(Date.now() / 20000 + i), velocidad: 35 + Math.round(25 * Math.abs(Math.sin(Date.now() / 9000 + i))), fecha: new Date().toISOString() } })), 3000);
    return () => clearInterval(t);
  }, [!!demo]); // eslint-disable-line react-hooks/exhaustive-deps

  const real = useMemo<Fila[]>(() => vehicles.filter(v => v.gps_imei).map(v => ({ id: v.id, nombre: vName(v), matricula: v.matricula, st: vStatus(v, reservations), p: pos.find(x => x.vehicle_id === v.id) })), [vehicles, pos, reservations]);
  const filas = demo || real; const sinGps = vehicles.filter(v => !v.gps_imei).length; const activo = !!demo || cfg === true;

  useEffect(() => {
    if (!activo || !el.current || map.current) return;
    map.current = L.map(el.current).setView([-27.335, -55.865], 12);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(map.current);
    layer.current = L.layerGroup().addTo(map.current);
    return () => { map.current?.remove(); map.current = null; fitted.current = false; };
  }, [activo]);

  useEffect(() => {
    if (!map.current || !layer.current) return; layer.current.clearLayers(); const pts: L.LatLngExpression[] = [];
    filas.forEach(({ nombre, matricula, p, st }) => { if (!p) return; pts.push([p.lat, p.lng]);
      const icon = L.divIcon({ className: '', iconSize: [30, 30], iconAnchor: [15, 15], html: `<div style="width:30px;height:30px;border-radius:50%;background:${COLOR[st]};border:3px solid #fff;box-shadow:0 1px 5px #0006;display:flex;align-items:center;justify-content:center;font-size:14px;opacity:${sinSenal(p.fecha) ? 0.5 : 1}">🚗</div>` });
      L.marker([p.lat, p.lng], { icon }).addTo(layer.current!).bindPopup(`<b>${nombre}</b><br>${matricula}<br>${st} · ${p.velocidad} km/h<br>Último reporte: ${hace(p.fecha)}<br><a target="_blank" rel="noopener" href="https://www.google.com/maps?q=${p.lat},${p.lng}">Abrir en Google Maps</a>`); });
    if (pts.length && !fitted.current) { map.current.fitBounds(L.latLngBounds(pts), { padding: [40, 40], maxZoom: 15 }); fitted.current = true; }
  }, [filas, activo]);

  const ir = (p?: P) => { if (p && map.current) map.current.setView([p.lat, p.lng], 16); };
  const iniciarDemo = () => { fitted.current = false; setDemo(demoInicial(vehicles.slice(0, 5).map(v => [vName(v), v.matricula] as [string, string]))); };
  if (cfg === null && !demo) return <div className="p-6 text-slate-500">Cargando…</div>;
  if (!activo) return (
    <div className="space-y-3"><Empty>El rastreo GPS todavía no está activado para tu agencia. Cuando contrates el servicio, el administrador general lo conecta y los vehículos aparecen acá.</Empty>
      <div className="text-center"><Btn onClick={iniciarDemo}>▶ Ver demostración con autos de ejemplo</Btn></div></div>
  );
  return (
    <div className="space-y-3">
      {demo && <div className="flex flex-wrap items-center gap-3 rounded-lg border border-orange-300 bg-orange-50 px-3 py-2 text-sm text-orange-900"><b>MODO DEMOSTRACIÓN</b><span className="flex-1">Los autos y sus movimientos son de ejemplo. Así se verá tu flota cuando contrates el rastreo GPS.</span><Btn size="sm" variant="sec" onClick={() => setDemo(null)}>Salir de la demostración</Btn></div>}
      {err && !demo && <div className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">No se pudo actualizar la ubicación: {err}</div>}
      <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">{Object.entries(COLOR).map(([k, c]) => <span key={k}><i className="mr-1 inline-block h-3 w-3 rounded-full align-middle" style={{ background: c }} />{k}</span>)}<span className="flex-1" />{!demo && upd && <span>Actualizado {upd.toLocaleTimeString('es-PY', { hour: '2-digit', minute: '2-digit' })}</span>}{!demo && <Btn size="sm" variant="sec" onClick={load}>Actualizar</Btn>}</div>
      <div className="grid gap-3 lg:grid-cols-3">
        <div className="lg:col-span-2"><div ref={el} className="h-[60vh] min-h-[320px] w-full overflow-hidden rounded-xl border border-slate-200" /></div>
        <Card title={`Vehículos con GPS (${filas.length})`}>
          {filas.length ? <ul className="max-h-[56vh] divide-y divide-slate-100 overflow-y-auto">{filas.map(({ id, nombre, matricula, p, st }) => (
            <li key={id} className="py-2 text-sm"><div className="flex items-center gap-2"><b className="flex-1 truncate">{nombre}</b><Badge text={st} /></div>
              <div className="text-xs text-slate-500">{matricula} · {p ? <>{p.velocidad} km/h · {hace(p.fecha)}{sinSenal(p.fecha) && <b className="text-red-600"> · sin señal</b>}{p.encendido === false && ' · apagado'}{p.bateria !== null && ` · batería ${p.bateria}%`}</> : <b className="text-red-600">sin ubicación todavía</b>}</div>
              {p && <div className="mt-1 flex gap-2"><Btn size="sm" variant="sec" onClick={() => ir(p)}>Ver en el mapa</Btn><a className="rounded-lg border border-slate-300 px-3 py-1 text-xs font-semibold text-navy hover:bg-slate-50" target="_blank" rel="noopener noreferrer" href={`https://www.google.com/maps?q=${p.lat},${p.lng}`}>Google Maps</a></div>}
              {p?.fecha && <div className="text-[11px] text-slate-400">{fmtDT(p.fecha)}</div>}</li>))}</ul> : <p className="text-sm text-slate-400">Ningún vehículo tiene IMEI cargado. Cargalo en Flota → editar vehículo → Rastreo GPS.</p>}
          {!demo && sinGps > 0 && filas.length > 0 && <p className="mt-2 text-xs text-slate-400">{sinGps} vehículo(s) sin GPS.</p>}
        </Card>
      </div>
    </div>
  );
}
