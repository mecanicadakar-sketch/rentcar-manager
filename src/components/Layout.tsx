import { useMemo, useState, type ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import { useAuth } from '../context/Auth';
import { useData } from '../context/Data';
import { computeAlerts } from '../lib/logic';

const NAV: { to: string; l: string; m: string; i: string }[] = [
  { to: '/', l: 'Panel', m: 'dashboard', i: '🏠' }, { to: '/flota', l: 'Flota', m: 'flota', i: '🚗' }, { to: '/mapa', l: 'Mapa GPS', m: 'flota', i: '📍' }, { to: '/reservas', l: 'Reservas', m: 'reservas', i: '📅' },
  { to: '/avisos', l: 'Avisos WhatsApp', m: 'reservas', i: '💬' }, { to: '/clientes', l: 'Clientes', m: 'clientes', i: '👥' }, { to: '/incidentes', l: 'Multas y siniestros', m: 'reservas', i: '🚨' }, { to: '/caja', l: 'Caja y pagos', m: 'caja', i: '💰' }, { to: '/mantenimiento', l: 'Mantenimiento', m: 'mantenimiento', i: '🔧' },
  { to: '/reportes', l: 'Reportes', m: 'reportes', i: '📊' }, { to: '/alertas', l: 'Alertas', m: '', i: '🔔' }, { to: '/usuarios', l: 'Usuarios', m: 'usuarios', i: '🔐' }, { to: '/configuracion', l: 'Configuración', m: 'configuracion', i: '⚙️' }, { to: '/cuenta', l: 'Mi cuenta', m: '', i: '👤' }
];

export default function Layout({ children }: { children: ReactNode }) {
  const { can, profile, agency, signOut } = useAuth();
  const d = useData(); const [open, setOpen] = useState(false);
  const n = useMemo(() => computeAlerts(d).filter(a => a.nivel !== 'info').length, [d]);
  return (
    <div className="flex min-h-full">
      <aside className={`fixed inset-y-0 left-0 z-40 flex w-60 flex-col bg-navy text-slate-300 transition-transform lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${open ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="flex items-center gap-3 px-5 py-5 text-white"><span className="grid h-9 w-9 place-items-center rounded-xl bg-brand text-lg">🚘</span><div className="leading-tight"><b className="tracking-widest">RENTCAR</b><small className="block text-[10px] font-bold tracking-[.25em] text-brand">MANAGER</small></div></div>
        <nav className="flex-1 space-y-0.5 overflow-y-auto px-3">
          {NAV.filter(x => !x.m || can(x.m)).map(x => (
            <NavLink key={x.to} to={x.to} end={x.to === '/'} onClick={() => setOpen(false)} className={({ isActive }) => `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm ${isActive ? 'bg-brand font-semibold text-white' : 'hover:bg-navy-700'}`}>
              <span className="w-5 text-center">{x.i}</span>{x.l}{x.to === '/alertas' && n > 0 && <span className="ml-auto rounded-full bg-white px-2 text-xs font-bold text-brand-dark">{n}</span>}
            </NavLink>
          ))}
        </nav>
        <div className="border-t border-white/10 px-5 py-4 text-xs text-slate-400"><b className="block truncate text-slate-200">{agency?.nombre}</b>{profile?.nombre || profile?.usuario} · {profile?.rol}<button onClick={signOut} className="mt-2 block font-semibold text-brand">Cerrar sesión</button></div>
      </aside>
      {open && <div className="fixed inset-0 z-30 bg-black/40 lg:hidden" onClick={() => setOpen(false)} />}
      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-slate-200 bg-white px-4 py-3 lg:hidden">
          <button onClick={() => setOpen(true)} className="grid h-9 w-9 place-items-center rounded-lg border border-slate-200" aria-label="Menú">☰</button>
          <b className="flex-1 truncate text-navy">{agency?.nombre}</b>
        </header>
        <main className="mx-auto max-w-7xl p-4 pb-16 lg:p-6">{children}</main>
      </div>
    </div>
  );
}
