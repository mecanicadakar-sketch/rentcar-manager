import { useState } from 'react';
import { useAuth } from '../context/Auth';
import { supabase, errMsg } from '../lib/supabase';
import { Btn, Card, Field, inp, useUi } from './ui';

/** El propio usuario cambia su contraseña (pide la actual y la nueva dos veces). */
export default function CambiarClave() {
  const { session, profile } = useAuth(); const { toast } = useUi();
  const [a, setA] = useState(''); const [n, setN] = useState(''); const [r, setR] = useState(''); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const email = session?.user.email || '';
  if (!profile) return <Card title="Cambiar mi clave de acceso"><p className="text-sm text-slate-600">Ingresás con Google: tu clave se maneja desde tu cuenta de Google.</p></Card>;
  const guardar = async (e: React.FormEvent) => {
    e.preventDefault(); setErr('');
    if (n.length < 8) return setErr('La nueva clave debe tener al menos 8 caracteres.');
    if (n !== r) return setErr('Las dos claves nuevas no coinciden.');
    if (n === a) return setErr('La nueva clave debe ser distinta de la actual.');
    setBusy(true);
    const ver = await supabase.auth.signInWithPassword({ email, password: a });
    if (ver.error) { setBusy(false); return setErr('La clave actual no es correcta.'); }
    const { error } = await supabase.auth.updateUser({ password: n }); setBusy(false);
    if (error) return setErr(errMsg(error));
    setA(''); setN(''); setR(''); toast('Clave cambiada. Usá la nueva la próxima vez que ingreses.');
  };
  return (
    <Card title="Cambiar mi clave de acceso">
      <form onSubmit={guardar} className="grid max-w-md gap-3">
        <p className="text-xs text-slate-500">Usuario: <b className="font-mono">{profile.usuario}</b>. Si no recordás la clave actual, cerrá sesión y tocá "¿Olvidaste tu clave?" en la pantalla de ingreso.</p>
        <Field label="Clave actual"><input className={inp} type="password" autoComplete="current-password" value={a} onChange={e => setA(e.target.value)} required /></Field>
        <Field label="Nueva clave (mínimo 8 caracteres)"><input className={inp} type="password" autoComplete="new-password" value={n} onChange={e => setN(e.target.value)} required /></Field>
        <Field label="Repetir la nueva clave"><input className={inp} type="password" autoComplete="new-password" value={r} onChange={e => setR(e.target.value)} required /></Field>
        {err && <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{err}</div>}
        <div><Btn type="submit" disabled={busy}>{busy ? 'Guardando…' : 'Guardar nueva clave'}</Btn></div>
      </form>
    </Card>
  );
}
