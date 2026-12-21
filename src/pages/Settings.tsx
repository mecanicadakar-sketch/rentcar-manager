import { useState } from 'react';
import { useData } from '../context/Data';
import { useAuth } from '../context/Auth';
import { supabase, errMsg } from '../lib/supabase';
import { DEFAULT_CONTRATO, PLACEHOLDERS } from '../lib/contrato';
import { Btn, Card, Field, inp, useUi } from '../components/ui';
import { DEFAULT_MENSAJES, TIPOS_AVISO, VARIABLES_MENSAJE } from '../lib/mensajes';

export default function Settings() {
  const { settings, reload } = useData(); const { agencyId, agency, can } = useAuth(); const { toast, confirm } = useUi(); const edit = can('configuracion', true);
  const [ct, setCt] = useState(settings.contrato_plantilla || DEFAULT_CONTRATO);
  const [msg, setMsg] = useState<Record<string, string>>({ ...DEFAULT_MENSAJES, ...(settings.mensajes || {}) });
  const save = async () => {
    const { error } = await supabase.from('settings').update({ contrato_plantilla: ct === DEFAULT_CONTRATO ? null : ct,
      mensajes: Object.fromEntries(Object.entries(msg).filter(([k, v]) => v.trim() && v.trim() !== DEFAULT_MENSAJES[k as keyof typeof DEFAULT_MENSAJES])) }).eq('agency_id', agencyId);
    if (error) return toast(errMsg(error), true); toast('Configuración guardada'); reload();
  };
  const link = agency ? `${location.origin}/reservar/${agency.slug}` : '';
  return (
    <div className="space-y-5">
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
