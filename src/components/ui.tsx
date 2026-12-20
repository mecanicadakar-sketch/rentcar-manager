import { createContext, useCallback, useContext, useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';

export const inp = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-200 disabled:bg-slate-100';

export function Btn({ variant = 'primary', size = 'md', className = '', ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'sec' | 'danger' | 'ghost'; size?: 'sm' | 'md' }) {
  const v = { primary: 'bg-brand text-white hover:bg-brand-dark', sec: 'bg-white text-navy border border-slate-300 hover:bg-slate-50', danger: 'bg-red-600 text-white hover:bg-red-700', ghost: 'text-navy hover:bg-slate-100' }[variant];
  const s = size === 'sm' ? 'px-2.5 py-1 text-xs' : 'px-4 py-2 text-sm';
  return <button type="button" {...p} className={`rounded-lg font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${v} ${s} ${className}`} />;
}
export const Card = ({ title, children, className = '', right }: { title?: string; children: ReactNode; className?: string; right?: ReactNode }) => (
  <section className={`rounded-xl border border-slate-200 bg-white p-4 ${className}`}>
    {(title || right) && <div className="mb-3 flex items-center justify-between gap-2"><h3 className="text-[15px] font-semibold text-navy">{title}</h3>{right}</div>}
    {children}
  </section>
);
const BADGE: Record<string, string> = {
  Disponible: 'bg-green-600', Reservado: 'bg-blue-600', Alquilado: 'bg-violet-600', 'En taller': 'bg-red-600', Inactivo: 'bg-slate-500',
  Pendiente: 'bg-amber-500', Confirmada: 'bg-blue-600', Activa: 'bg-violet-600', Finalizada: 'bg-slate-500', Cancelada: 'bg-slate-400', Bloqueo: 'bg-slate-700', Mantenimiento: 'bg-red-600',
  'Cargado al cliente': 'bg-blue-600', 'Descontado de garantía': 'bg-violet-600', 'Absorbido por la agencia': 'bg-slate-600', Cerrado: 'bg-slate-500'
};
export const Badge = ({ text }: { text: string }) => <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold text-white ${BADGE[text] || 'bg-slate-500'}`}>{text}</span>;
export const Empty = ({ children }: { children: ReactNode }) => <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-slate-500">{children}</div>;
export const Kpi = ({ label, value, tone = 'navy' }: { label: string; value: ReactNode; tone?: 'navy' | 'orange' | 'green' | 'red' | 'blue' }) => {
  const c = { navy: 'border-l-navy', orange: 'border-l-orange-500', green: 'border-l-green-600', red: 'border-l-red-600', blue: 'border-l-blue-600' }[tone];
  return <div className={`rounded-xl border border-slate-200 border-l-4 bg-white px-4 py-3 ${c}`}><div className="text-xs text-slate-500">{label}</div><div className="mt-0.5 text-xl font-bold text-slate-900">{value}</div></div>;
};
export const Field = ({ label, children, full, req }: { label: string; children: ReactNode; full?: boolean; req?: boolean }) => (
  <label className={`block ${full ? 'sm:col-span-2' : ''}`}><span className="mb-1 block text-xs font-semibold text-slate-500">{label}{req && ' *'}</span>{children}</label>
);
export const Section = ({ children }: { children: ReactNode }) => <h5 className="mt-2 text-xs font-bold uppercase tracking-widest text-brand-dark sm:col-span-2">{children}</h5>;
export const Table = ({ head, children, className = '' }: { head: ReactNode[]; children: ReactNode; className?: string }) => (
  <div className={`overflow-x-auto rounded-xl border border-slate-200 bg-white ${className}`}>
    <table className="w-full text-sm"><thead><tr>{head.map((h, i) => <th key={i} className="border-b border-slate-200 px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">{h}</th>)}</tr></thead><tbody className="[&_td]:border-b [&_td]:border-slate-100 [&_td]:px-3 [&_td]:py-2 [&_td]:align-middle">{children}</tbody></table>
  </div>
);

export function Modal({ title, onClose, children, footer, wide }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  const down = useRef(false);
  useEffect(() => { const f = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f); }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/60 p-3 sm:p-8"
      onMouseDown={e => { down.current = e.target === e.currentTarget; }} onClick={e => { if (e.target === e.currentTarget && down.current) onClose(); }}>
      <div className={`w-full rounded-2xl bg-white shadow-2xl ${wide ? 'max-w-4xl' : 'max-w-xl'}`} role="dialog" aria-modal="true">
        <header className="flex items-center justify-between border-b border-slate-200 px-5 py-3"><h2 className="text-base font-bold text-navy">{title}</h2><button type="button" onClick={onClose} className="text-2xl leading-none text-slate-400 hover:text-slate-700" aria-label="Cerrar">×</button></header>
        <div className="px-5 py-4">{children}</div>
        {footer && <footer className="flex flex-wrap justify-end gap-2 border-t border-slate-200 px-5 py-3">{footer}</footer>}
      </div>
    </div>
  );
}

/* ---- avisos y confirmaciones ---- */
interface UiCtx { toast: (m: string, err?: boolean) => void; confirm: (msg: string, label?: string, danger?: boolean) => Promise<boolean> }
const Ui = createContext<UiCtx>(null as unknown as UiCtx);
export const useUi = () => useContext(Ui);
export function UiProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<{ id: number; m: string; err?: boolean }[]>([]);
  const [conf, setConf] = useState<{ msg: string; label: string; danger: boolean; res: (v: boolean) => void } | null>(null);
  const toast = useCallback((m: string, err?: boolean) => { const id = Date.now() + Math.random(); setToasts(t => [...t, { id, m, err }]); setTimeout(() => setToasts(t => t.filter(x => x.id !== id)), err ? 6000 : 3000); }, []);
  const confirm = useCallback((msg: string, label = 'Confirmar', danger = true) => new Promise<boolean>(res => setConf({ msg, label, danger, res })), []);
  return (
    <Ui.Provider value={{ toast, confirm }}>
      {children}
      <div className="fixed bottom-5 left-1/2 z-[80] flex -translate-x-1/2 flex-col items-center gap-2">{toasts.map(t => <div key={t.id} className={`rounded-lg px-4 py-2 text-sm text-white shadow-lg ${t.err ? 'bg-red-600' : 'bg-navy'}`}>{t.m}</div>)}</div>
      {conf && <Modal title="Confirmar" onClose={() => { conf.res(false); setConf(null); }} footer={<><Btn variant="sec" onClick={() => { conf.res(false); setConf(null); }}>Cancelar</Btn><Btn variant={conf.danger ? 'danger' : 'primary'} onClick={() => { conf.res(true); setConf(null); }}>{conf.label}</Btn></>}><p className="text-sm text-slate-700">{conf.msg}</p></Modal>}
    </Ui.Provider>
  );
}
