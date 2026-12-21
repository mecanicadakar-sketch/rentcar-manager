import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/Auth';
import { DataProvider } from './context/Data';
import { UiProvider } from './components/ui';
import Layout from './components/Layout';
import Login from './pages/Login';
import SuperPanel from './pages/SuperPanel';
import Dashboard from './pages/Dashboard';
import Avisos from './pages/Avisos';
import Incidentes from './pages/Incidentes';
import MapaGps from './pages/MapaGps';
import Fleet from './pages/Fleet';
import Clients from './pages/Clients';
import Reservations from './pages/Reservations';
import Caja from './pages/Caja';
import Maintenance from './pages/Maintenance';
import Reports from './pages/Reports';
import Alerts from './pages/Alerts';
import Users from './pages/Users';
import Cuenta from './pages/Cuenta';
import Settings from './pages/Settings';
import PublicBooking from './pages/PublicBooking';
import { configured } from './lib/supabase';

function Screen({ title, children }: { title: string; children: React.ReactNode }) {
  const { signOut } = useAuth();
  return (
    <div className="flex min-h-full items-center justify-center bg-[#f3f5f9] p-6">
      <div className="max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <div className="mx-auto mb-4 grid h-12 w-12 place-items-center rounded-xl bg-navy text-2xl text-brand">!</div>
        <h1 className="mb-2 text-lg font-bold text-navy">{title}</h1>
        <div className="mb-5 text-sm text-slate-600">{children}</div>
        <button onClick={signOut} className="rounded-lg bg-navy px-5 py-2 text-sm font-semibold text-white">Cerrar sesión</button>
      </div>
    </div>
  );
}

function Gate() {
  const { session, profile, agency, isSuper, loading, blocked, can } = useAuth();
  const loc = useLocation();
  if (!configured) return <div className="p-8 text-sm text-red-700">Falta configurar VITE_SUPABASE_URL y VITE_SUPABASE_PUBLISHABLE_KEY (ver README).</div>;
  if (loading) return <div className="grid h-full place-items-center text-slate-500">Cargando…</div>;
  if (!session) return <Login />;
  if (isSuper) return <SuperPanel />;
  if (!profile || !agency) return <Screen title="Sin acceso">Tu usuario no está asociado a ninguna agencia. Comunicate con el administrador.</Screen>;
  if (blocked) return <Screen title="Cuenta suspendida">El acceso de <b>{agency.nombre}</b> está deshabilitado{agency.vence && agency.activa ? ' porque venció el plazo de servicio' : ' por falta de pago'}. Comunicate con el administrador de la plataforma para regularizar tu servicio.</Screen>;
  if (!profile.activo) return <Screen title="Usuario desactivado">Tu usuario fue desactivado por el administrador de tu agencia.</Screen>;
  const guard = (m: string, el: JSX.Element) => (can(m) ? el : <Navigate to="/" replace state={{ from: loc.pathname }} />);
  return (
    <DataProvider>
      <Layout>
        <Routes>
          <Route path="/" element={can('dashboard') ? <Dashboard /> : <Navigate to="/reservas" replace />} />
          <Route path="/flota" element={guard('flota', <Fleet />)} />
          <Route path="/mapa" element={guard('flota', <MapaGps />)} />
          <Route path="/reservas" element={guard('reservas', <Reservations />)} />
          <Route path="/avisos" element={guard('reservas', <Avisos />)} />
          <Route path="/incidentes" element={guard('reservas', <Incidentes />)} />
          <Route path="/clientes" element={guard('clientes', <Clients />)} />
          <Route path="/caja" element={guard('caja', <Caja />)} />
          <Route path="/mantenimiento" element={guard('mantenimiento', <Maintenance />)} />
          <Route path="/reportes" element={guard('reportes', <Reports />)} />
          <Route path="/alertas" element={<Alerts />} />
          <Route path="/usuarios" element={guard('usuarios', <Users />)} />
          <Route path="/cuenta" element={<Cuenta />} />
          <Route path="/configuracion" element={guard('configuracion', <Settings />)} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Layout>
    </DataProvider>
  );
}

export default function App() {
  return (
    <UiProvider>
      <Routes>
        <Route path="/reservar/:slug" element={<PublicBooking />} />
        <Route path="*" element={<AuthProvider><Gate /></AuthProvider>} />
      </Routes>
    </UiProvider>
  );
}
