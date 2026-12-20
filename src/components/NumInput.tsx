import type { Moneda } from '../lib/types';

const cls = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-orange-500 focus:outline-none focus:ring-1 focus:ring-orange-500 disabled:bg-slate-100';
const miles = (d: string) => d.replace(/\B(?=(\d{3})+(?!\d))/g, '.');

/** Muestra "1.234.567" mientras se escribe, pero entrega al formulario el número limpio ("1234567" o "1234.5"). */
export function NumInput({ value, onChange, prefix, decimals = false, disabled, placeholder, className = '' }:
  { value: string | number; onChange: (v: string) => void; prefix?: string; decimals?: boolean; disabled?: boolean; placeholder?: string; className?: string }) {
  const raw = String(value ?? ''); const [ent, dec] = raw.split('.');
  const shown = raw === '' ? '' : miles(ent) + (dec !== undefined ? ',' + dec : '');
  const handle = (txt: string) => {
    let t = txt.replace(/\./g, '');
    if (!decimals) t = t.replace(/[^\d]/g, ''); else { t = t.replace(/[^\d,]/g, ''); const i = t.indexOf(','); if (i >= 0) t = t.slice(0, i + 1) + t.slice(i + 1).replace(/,/g, '').slice(0, 2); }
    onChange(t.replace(',', '.').replace(/^0+(?=\d)/, ''));
  };
  return (
    <div className={`relative ${className}`}>
      {prefix && <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-500">{prefix}</span>}
      <input className={cls} style={prefix ? { paddingLeft: prefix.length * 8 + 22 } : undefined} inputMode={decimals ? 'decimal' : 'numeric'} disabled={disabled} placeholder={placeholder} value={shown} onChange={e => handle(e.target.value)} />
    </div>
  );
}

/** Importe en guaraníes (Gs.) o dólares (US$, con 2 decimales). */
export const MoneyInput = ({ moneda = 'PYG', ...p }: { moneda?: Moneda; value: string | number; onChange: (v: string) => void; disabled?: boolean; placeholder?: string; className?: string }) =>
  <NumInput {...p} prefix={moneda === 'USD' ? 'US$' : 'Gs.'} decimals={moneda === 'USD'} />;
