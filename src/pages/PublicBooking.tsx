import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { supabase, errMsg } from '../lib/supabase';
import { publicUrl } from '../lib/storage';
import { fromLocalInput, money, todayStr } from '../lib/format';

interface PV { id: string; marca: string; modelo: string; anio: number | null; color: string | null; transmision: string | null; combustible: string | null; pasajeros: number | null; categoria: string | null; precio_dia: number; precio_semana: number | null; precio_mes: number | null; fotos: string[] }
interface Info { nombre: string; telefono?: string; whatsapp?: string; direccion?: string; ciudad?: string }
const f = 'w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-orange-500 focus:outline-none';

export default function PublicBooking() {
  const { slug = '' } = useParams(); const [info, setInfo] = useState<Info | null | undefined>(undefined); const [vs, setVs] = useState<PV[]>([]);
  const [sel, setSel] = useState<PV | null>(null); const [ok, setOk] = useState(false);
  const [form, setForm] = useState({ inicio: '', fin: '', nombre: '', cedula: '', telefono: '', email: '', obs: '' }); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  useEffect(() => { (async () => {
    const i = await supabase.rpc('public_info', { p_slug: slug }); setInfo((i.data as Info) || null);
    if (i.data) { const v = await supabase.rpc('public_vehiculos', { p_slug: slug }); setVs((v.data as PV[]) || []); }
  })(); }, [slug]);
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm({ ...form, [k]: e.target.value });
  const send = async () => {
    setErr(''); if (!sel) return; if (!form.inicio || !form.fin) return setErr('Indicá fecha y hora de entrega y de devolución.');
    const a = fromLocalInput(form.inicio), b = fromLocalInput(form.fin); if (Date.parse(b) <= Date.parse(a)) return setErr('La devolución debe ser posterior a la entrega.'); if (Date.parse(a) < Date.now() - 36e5) return setErr('La fecha de entrega ya pasó.');
    if (!form.nombre.trim() || !form.telefono.trim()) return setErr('Completá tu nombre y teléfono.');
    setBusy(true); const { error } = await supabase.rpc('solicitar_reserva', { p_vehicle: sel.id, p_inicio: a, p_fin: b, p_nombre: form.nombre, p_cedula: form.cedula, p_telefono: form.telefono, p_email: form.email, p_obs: form.obs }); setBusy(false);
    if (error) return setErr(errMsg(error)); setOk(true);
  };
  if (info === undefined) return <div className="p-10 text-center text-slate-500">Cargando…</div>;
  if (!info) return <div className="p-10 text-center text-slate-600">Esta página de reservas no está disponible.</div>;
  const wa = info.whatsapp ? `https://wa.me/${info.whatsapp.replace(/\D/g, '')}` : '';
  return (
    <div className="min-h-screen bg-slate-100">
      <header className="bg-navy px-4 py-5 text-white"><div className="mx-auto max-w-5xl"><h1 className="text-xl font-bold">{info.nombre}</h1><p className="text-sm text-slate-300">Alquiler de vehículos · {[info.ciudad, info.telefono].filter(Boolean).join(' · ')}</p></div></header>
      <main className="mx-auto max-w-5xl p-4">
        {ok ? <div className="rounded-xl bg-white p-8 text-center shadow"><div className="text-4xl">✅</div><h2 className="mt-2 text-lg font-bold text-navy">¡Solicitud enviada!</h2><p className="mt-1 text-slate-600">La agencia revisará tu pedido y te confirmará por teléfono o WhatsApp. Esta solicitud todavía <b>no es una reserva confirmada</b>.</p>{wa && <a href={wa} className="mt-4 inline-block rounded-lg bg-green-600 px-4 py-2 font-semibold text-white">Escribir por WhatsApp</a>}</div>
        : sel ? (
          <div className="mx-auto max-w-lg rounded-xl bg-white p-5 shadow"><button className="mb-3 text-sm text-slate-500" onClick={() => setSel(null)}>← Volver</button><h2 className="text-lg font-bold text-navy">{sel.marca} {sel.modelo} {sel.anio}</h2><p className="mb-3 text-sm text-slate-500">{money(sel.precio_dia)} por día</p>
            {err && <div className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{err}</div>}
            <div className="grid gap-3"><label className="text-sm">Entrega<input className={f} type="datetime-local" min={todayStr() + 'T00:00'} value={form.inicio} onChange={set('inicio')} /></label><label className="text-sm">Devolución<input className={f} type="datetime-local" value={form.fin} onChange={set('fin')} /></label>
              <label className="text-sm">Nombre y apellido *<input className={f} value={form.nombre} onChange={set('nombre')} /></label><label className="text-sm">Cédula<input className={f} value={form.cedula} onChange={set('cedula')} /></label><label className="text-sm">Teléfono / WhatsApp *<input className={f} value={form.telefono} onChange={set('telefono')} /></label><label className="text-sm">Correo<input className={f} type="email" value={form.email} onChange={set('email')} /></label><label className="text-sm">Observaciones<textarea className={f} value={form.obs} onChange={set('obs')} /></label></div>
            <button disabled={busy} onClick={send} className="mt-4 w-full rounded-lg bg-brand px-4 py-2.5 font-semibold text-white disabled:opacity-50">Enviar solicitud</button><p className="mt-2 text-xs text-slate-500">La agencia confirmará tu solicitud; no se reserva automáticamente.</p></div>
        ) : vs.length ? <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{vs.map(v => (
          <div key={v.id} className="overflow-hidden rounded-xl bg-white shadow">{v.fotos?.[0] ? <img src={publicUrl('vehiculos', v.fotos[0])} alt="" className="h-44 w-full object-cover" /> : <div className="flex h-44 items-center justify-center bg-slate-200 text-4xl">🚗</div>}
            <div className="p-4"><h3 className="font-bold text-navy">{v.marca} {v.modelo} {v.anio}</h3><p className="text-xs text-slate-500">{[v.categoria, v.transmision, v.combustible, v.pasajeros && v.pasajeros + ' pasajeros'].filter(Boolean).join(' · ')}</p>
              <p className="mt-2 text-lg font-bold text-brand-dark">{money(v.precio_dia)} <span className="text-xs font-normal text-slate-500">/ día</span></p>{v.precio_semana ? <p className="text-xs text-slate-500">Semana {money(v.precio_semana)}{v.precio_mes ? ` · Mes ${money(v.precio_mes)}` : ''}</p> : null}
              <button className="mt-3 w-full rounded-lg bg-navy px-3 py-2 text-sm font-semibold text-white" onClick={() => setSel(v)}>Solicitar reserva</button></div></div>))}</div>
        : <div className="rounded-xl bg-white p-8 text-center text-slate-500">No hay vehículos disponibles por el momento.</div>}
      </main>
    </div>
  );
}
