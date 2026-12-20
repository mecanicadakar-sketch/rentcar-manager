import type { Moneda } from './types';

export const TZ = 'America/Asuncion';
const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
function parts(d: Date) { const o: Record<string, string> = {}; fmt.formatToParts(d).forEach(p => (o[p.type] = p.value)); return o; }

/** ISO (UTC) -> "YYYY-MM-DDTHH:mm" en hora de Asunción (para <input type="datetime-local">). */
export function toLocalInput(iso?: string | null): string {
  if (!iso) return '';
  const p = parts(new Date(iso));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}
/** "YYYY-MM-DDTHH:mm" interpretado en hora de Asunción -> ISO UTC. */
export function fromLocalInput(s: string): string {
  const [d, t] = s.split('T'); const [y, m, da] = d.split('-').map(Number); const [h, mi] = (t || '00:00').split(':').map(Number);
  const target = Date.UTC(y, m - 1, da, h, mi); let guess = target;
  for (let i = 0; i < 2; i++) { const p = parts(new Date(guess)); guess -= Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute) - target; }
  return new Date(guess).toISOString();
}
export const nowIso = () => new Date().toISOString();
export const todayStr = () => toLocalInput(nowIso()).slice(0, 10);
export const monthStart = () => todayStr().slice(0, 8) + '01';
export const addDaysStr = (s: string, n: number) => new Date(Date.parse(s.slice(0, 10) + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
export const diffDaysStr = (a: string, b: string) => Math.round((Date.parse(b.slice(0, 10) + 'T00:00:00Z') - Date.parse(a.slice(0, 10) + 'T00:00:00Z')) / 864e5);
export const T = (s: string) => Date.parse(s);
export const DOW = ['do', 'lu', 'ma', 'mi', 'ju', 'vi', 'sá'];
export const dow = (d: string) => DOW[new Date(d.slice(0, 10) + 'T00:00:00Z').getUTCDay()];

export const fmtDate = (s?: string | null) => (s ? (s.length === 10 ? s : toLocalInput(s).slice(0, 10)).split('-').reverse().join('/') : '');
export const fmtDT = (s?: string | null) => (s ? fmtDate(s) + ' ' + toLocalInput(s).slice(11, 16) : '');

export const fmtN = (n: number) => Math.round(n || 0).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
export const money = (n: number, m: Moneda = 'PYG') =>
  m === 'USD' ? 'US$ ' + (Math.round((n || 0) * 100) / 100).toLocaleString('es-PY', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : 'Gs. ' + fmtN(n || 0);

export const num = (v: unknown): number | null => (v === '' || v === null || v === undefined ? null : Number(v));
