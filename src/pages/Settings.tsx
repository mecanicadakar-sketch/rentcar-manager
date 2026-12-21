import { useState } from 'react';
import { useData } from '../context/Data';
import { useAuth } from '../context/Auth';
import { supabase, errMsg } from '../lib/supabase';
import { DEFAULT_CONTRATO, PLACEHOLDERS } from '../lib/contrato';
import CambiarClave from '../components/CambiarClave';
import { Btn, Card, Field, inp, useUi } from '../components/ui';
import type { Agencia } from '../lib/types';
import { MoneyInput, NumInput } from '../components/NumInput';
import { DEFAULT_MENSAJES, TIPOS_AVISO, VARIABLES_MENSAJE } from '../lib/mensajes';

export default function Settings() {
  const { settings, reload } = useData(); const { agencyId, agency, can } = useAuth(); const { toast, confirm } = useUi(); const edit = can('configuracion', true);
  const [a, setA] = useState<Agencia>(settings.agencia || {}); const [tc, setTc] = useState(String(settings.tipo_cambio)); const [ct, setCt] = useState(settings.contrato_plantilla || DEFAULT_CONTRATO);
  const pol0 = settings.politicas || {}; const sv = (n?: number) => (n ? String(n) : '');
  const [pol, setPol] = useState({ km: sv(pol0.km_incluidos_dia), kmx: sv(pol0.precio_km_extra), tol: String(pol0.tolerancia_min ?? 60), modo: pol0.atraso_modo || 'hora', limp: sv(pol0.limpieza_monto), comb: sv(pol0.combustible_cuarto) });
  const [msg, setMsg] = useState<Record<string, string>>({ ...DEFAULT_MENSAJES, ...(settings.mensajes || {}) });
  const save = async () => {
    const t = Number(tc); if (!(t > 0)) return toast('El tipo de cambio debe ser mayor que cero.', true);
    const { error } = await supabase.from('settings').update({ agencia: a, tipo_cambio: t, contrato_plantilla: ct === DEFAULT_CONTRATO ? null : ct,
      politicas: { km_incluidos_dia: Number(pol.km) || 0, precio_km_extra: Number(pol.kmx) || 0, tolerancia_min: Number(pol.tol) || 0, atraso_modo: pol.modo, limpieza_monto: Number(pol.limp) || 0, combustible_cuarto: Number(pol.comb) || 0 },
      mensajes: Object.fromEntries(Object.entries(msg).filter(([k, v]) => v.trim() && v.trim() !== DEFAULT_MENSAJES[k as keyof typeof DEFAULT_MENSAJES])) }).eq('agency_id', agencyId);
    if (error) return toast(errMsg(error), true); toast('Configuración guardada'); reload();
  };
  const f = (k: keyof Agencia, l: string, full?: boolean) => <Field label={l} full={full}><input className={inp} disabled={!edit} value={a[k] || ''} onChange={e => setA({ ...a, [k]: e.target.value })} /></Field>;
  const link = agency ? `${location.origin}/reservar/${agency.slug}` : '';
  return (
    <div className="space-y-5">
      <CambiarClave />
      <Card title="Datos de la agencia"><div className="grid gap-3 sm:grid-cols-2">{f('nombre', 'Nombre')}{f('ruc', 'RUC')}{f('telefono', 'Teléfono')}{f('whatsapp', 'WhatsApp (con código de país, ej. 595981123456)')}{f('email', 'Correo')}{f('ciudad', 'Ciudad')}{f('direccion', 'Dirección', true)}{f('representante', 'Representante legal', true)}</div></Card>
      <Card title="Moneda"><Field label="Tipo de cambio (1 USD = ? Gs.)"><MoneyInput className="w-48" disabled={!edit} value={tc} onChange={setTc} /></Field></Card>
      <Card title="Políticas de recargos"><p className="mb-3 text-xs text-slate-500">Con estos valores el sistema sugiere los recargos al recibir el vehículo. Siempre los revisás antes de cobrarlos. Dejá en blanco lo que tu agencia no cobre. Los montos van en guaraníes.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Kilómetros incluidos por día (vacío = sin límite)"><NumInput disabled={!edit} value={pol.km} onChange={v => setPol({ ...pol, km: v })} /></Field>
          <Field label="Precio por km excedente"><MoneyInput disabled={!edit} value={pol.kmx} onChange={v => setPol({ ...pol, kmx: v })} /></Field>
          <Field label="Tolerancia de atraso (minutos)"><NumInput disabled={!edit} value={pol.tol} onChange={v => setPol({ ...pol, tol: v })} /></Field>
          <Field label="Cobro por atraso"><select className={inp} disabled={!edit} value={pol.modo} onChange={e => setPol({ ...pol, modo: e.target.value as 'hora' | 'dia' })}><option value="hora">Por hora (precio del día ÷ 24)</option><option value="dia">Día completo por cada día o fracción</option></select></Field>
          <Field label="Combustible faltante (por cuarto de tanque)"><MoneyInput disabled={!edit} value={pol.comb} onChange={v => setPol({ ...pol, comb: v })} /></Field>
          <Field label="Limpieza (monto sugerido)"><MoneyInput disabled={!edit} value={pol.limp} onChange={v => setPol({ ...pol, limp: v })} /></Field>
        </div></Card>
      <Card title="Mensajes de WhatsApp"><p className="mb-3 text-xs text-slate-500">Textos de los avisos a clientes. Variables: {VARIABLES_MENSAJE.map(x => `{${x}}`).join(' ')}</p>
        {TIPOS_AVISO.map(t => <Field key={t.k} label={t.l}><textarea className={inp} rows={3} disabled={!edit} value={msg[t.k]} onChange={e => setMsg({ ...msg, [t.k]: e.target.value })} /></Field>)}</Card>
      {link && <Card title="Página pública de reservas"><p className="mb-2 text-sm text-slate-600">Compartí este enlace con tus clientes. Las solicitudes llegan como <b>Pendiente</b> y vos las confirmás.</p><div className="flex gap-2"><input className={inp} readOnly value={link} /><Btn variant="sec" onClick={() => { navigator.clipboard?.writeText(link); toast('Enlace copiado'); }}>Copiar</Btn></div></Card>}
      <Card title="Plantilla del contrato de alquiler" right={edit && <Btn size="sm" variant="sec" onClick={async () => { if (await confirm('¿Volver a la plantilla por defecto?', 'Restaurar')) setCt(DEFAULT_CONTRATO); }}>Restaurar</Btn>}>
        <p className="mb-2 text-xs text-slate-500">Líneas que empiezan con # son títulos. Variables disponibles: {PLACEHOLDERS.map(p => `{{${p}}}`).join(' ')}. Conviene que un abogado revise el texto.</p>
        <textarea className={inp + ' h-96 font-mono text-xs'} disabled={!edit} value={ct} onChange={e => setCt(e.target.value)} /></Card>
      {edit && <Btn onClick={save}>Guardar configuración</Btn>}
    </div>
  );
}
