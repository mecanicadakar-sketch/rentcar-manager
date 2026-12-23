/** Cliente mínimo de la API de Traccar (solo lectura). El guion bajo evita que Vercel lo publique como función. */
export interface Pos {
  imei: string; nombre: string; lat: number; lng: number; velocidad: number; rumbo: number | null;
  fecha: string | null; estado: string; encendido: boolean | null; bateria: number | null; km: number | null;
}

export const limpiarUrl = (u: string) => u.trim().replace(/\/+$/, '').replace(/\/api$/, '');

async function get<T>(base: string, path: string, token: string): Promise<T> {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 10000);
  try {
    const r = await fetch(base + path, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' }, signal: ctl.signal });
    if (r.status === 401 || r.status === 403) throw new Error('Traccar rechazó el token. Generá uno nuevo en Traccar (Ajustes → Preferencias → Token).');
    if (!r.ok) { const raw = await r.clone().text().catch(() => ''); if (/CryptoManager|signature|IndexOutOfBounds/i.test(raw)) throw new Error('El token guardado no es válido (no tiene el formato de Traccar). Generá uno nuevo en Traccar → Ajustes → Preferencias → Token, copialo completo y pegalo de nuevo.'); const det = (await r.text().catch(() => '')).replace(/\s+/g, ' ').slice(0, 160); throw new Error(`Traccar respondió con error ${r.status}${det ? ': ' + det : ''}.`); }
    return (await r.json()) as T;
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw new Error('Traccar no respondió a tiempo.');
    if (/fetch failed|ENOTFOUND|ECONNREFUSED/i.test((e as Error).message)) throw new Error('No se pudo conectar con el servidor Traccar. Revisá la dirección.');
    throw e;
  } finally { clearTimeout(t); }
}

interface TDevice { id: number; positionId?: number | null; uniqueId: string; name?: string; status?: string; lastUpdate?: string | null }
interface TPosition { deviceId: number; latitude: number; longitude: number; speed?: number; course?: number; fixTime?: string; deviceTime?: string; attributes?: Record<string, unknown> }

/** Última posición de cada dispositivo. Si se pasa `imeis`, devuelve solo esos. */
export async function leerTraccar(url: string, token: string, imeis?: Set<string>): Promise<{ dispositivos: number; posiciones: Pos[] }> {
  const base = limpiarUrl(url);
  const devs = await get<TDevice[]>(base, '/api/devices', token);
  // Se piden solo las últimas posiciones por su identificador (la consulta sin filtros no la aceptan todas las versiones de Traccar).
  const ids = devs.filter(d => (!imeis || imeis.has(d.uniqueId)) && d.positionId).map(d => d.positionId as number);
  const poss = ids.length ? await get<TPosition[]>(base, '/api/positions?' + ids.map(i => 'id=' + i).join('&'), token) : [];
  const porDev = new Map<number, TPosition>(); for (const p of poss) { const a = porDev.get(p.deviceId); if (!a || (p.fixTime || '') >= (a.fixTime || '')) porDev.set(p.deviceId, p); }
  const out: Pos[] = [];
  for (const d of devs) {
    if (imeis && !imeis.has(d.uniqueId)) continue;
    const p = porDev.get(d.id); if (!p || typeof p.latitude !== 'number' || typeof p.longitude !== 'number') continue;
    const at = p.attributes || {};
    out.push({
      imei: d.uniqueId, nombre: d.name || d.uniqueId, lat: p.latitude, lng: p.longitude, velocidad: Math.round((p.speed || 0) * 1.852), rumbo: typeof p.course === 'number' ? p.course : null,
      fecha: p.fixTime || p.deviceTime || d.lastUpdate || null, estado: d.status || 'unknown', encendido: typeof at.ignition === 'boolean' ? at.ignition : null,
      bateria: typeof at.batteryLevel === 'number' ? at.batteryLevel : null, km: typeof at.totalDistance === 'number' ? Math.round(at.totalDistance / 1000) : null
    });
  }
  return { dispositivos: devs.length, posiciones: out };
}
