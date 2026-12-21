import { useState } from 'react';
import { supabase, errMsg } from '../lib/supabase';
import { toEmail } from '../lib/api';
import { inp } from '../components/ui';

export default function Login() {
  const [usuario, setUsuario] = useState(''); const [password, setPassword] = useState('');
  const [err, setErr] = useState(() => { try { const m = sessionStorage.getItem('login_error') || ''; sessionStorage.removeItem('login_error'); return m; } catch { return ''; } }); const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setErr(''); setBusy(true);
    const { error } = await supabase.auth.signInWithPassword({ email: toEmail(usuario), password });
    if (error) setErr(/invalid/i.test(error.message) ? 'Usuario o contraseña incorrectos.' : errMsg(error));
    setBusy(false);
  };
  const [olvido, setOlvido] = useState(false); const [enviado, setEnviado] = useState(false);
  const pedir = async (e: React.FormEvent) => { e.preventDefault(); setErr(''); if (!usuario.trim()) return setErr('Escribí tu usuario.'); setBusy(true); const { error } = await supabase.rpc('pedir_clave', { p_usuario: usuario.trim().toLowerCase() }); setBusy(false); if (error) return setErr(errMsg(error)); setEnviado(true); };
  const google = async () => { setErr(''); const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: window.location.origin, queryParams: { prompt: 'select_account' } } }); if (error) setErr(errMsg(error)); };
  return (
    <div className="grid min-h-full place-items-center bg-gradient-to-br from-navy to-navy-700 p-4">
      <div className="w-full max-w-sm rounded-2xl bg-white p-7 shadow-2xl">
        <div className="mb-6 text-center"><div className="mx-auto mb-3 grid h-14 w-14 place-items-center rounded-2xl bg-navy text-3xl">🚘</div><h1 className="text-xl font-extrabold tracking-widest text-navy">RENTCAR</h1><p className="text-[11px] font-bold tracking-[.3em] text-brand">MANAGER</p></div>
        {olvido ? (
          <form onSubmit={pedir} className="space-y-3">
            {enviado ? <div className="rounded-lg bg-green-50 px-3 py-3 text-sm text-green-800">Listo. Si el usuario existe, el administrador recibió tu pedido. Comunicate con él: te va a dar una clave nueva.</div> : <>
              <p className="text-sm text-slate-600">Escribí tu usuario y le avisamos al administrador para que te dé una clave nueva.</p>
              <label className="block"><span className="mb-1 block text-xs font-semibold text-slate-500">Usuario</span><input className={inp} value={usuario} onChange={e => setUsuario(e.target.value)} autoCapitalize="none" required /></label>
              {err && <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{err}</div>}
              <button disabled={busy} className="w-full rounded-lg bg-brand py-2.5 font-semibold text-white hover:bg-brand-dark disabled:opacity-60">{busy ? 'Enviando…' : 'Pedir nueva clave'}</button></>}
            <button type="button" className="w-full text-sm text-slate-500 underline" onClick={() => { setOlvido(false); setEnviado(false); setErr(''); }}>← Volver a ingresar</button>
          </form>
        ) : (
        <form onSubmit={submit} className="space-y-3">
          <label className="block"><span className="mb-1 block text-xs font-semibold text-slate-500">Usuario</span><input className={inp} value={usuario} onChange={e => setUsuario(e.target.value)} autoCapitalize="none" autoComplete="username" required /></label>
          <label className="block"><span className="mb-1 block text-xs font-semibold text-slate-500">Contraseña</span><input className={inp} type="password" value={password} onChange={e => setPassword(e.target.value)} autoComplete="current-password" required /></label>
          {err && <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{err}</div>}
          <button disabled={busy} className="w-full rounded-lg bg-brand py-2.5 font-semibold text-white hover:bg-brand-dark disabled:opacity-60">{busy ? 'Ingresando…' : 'Ingresar'}</button>
          <button type="button" className="w-full text-sm text-slate-500 underline" onClick={() => { setOlvido(true); setErr(''); }}>¿Olvidaste tu clave?</button>
        </form>)}
        <div className="my-5 flex items-center gap-3 text-xs text-slate-400"><span className="h-px flex-1 bg-slate-200" />Administrador general<span className="h-px flex-1 bg-slate-200" /></div>
        <button onClick={google} className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"><span className="text-base font-bold text-[#4285F4]">G</span>Continuar con Google</button>
      </div>
    </div>
  );
}
