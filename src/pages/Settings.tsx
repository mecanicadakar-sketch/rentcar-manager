import { useState } from 'react';
import { useData } from '../context/Data';
import { useAuth } from '../context/Auth';
import { supabase, errMsg } from '../lib/supabase';
import { DEFAULT_CONTRATO, PLACEHOLDERS } from '../lib/contrato';
import { Btn, Card, Field, inp, useUi } from '../components/ui';
import type { Agencia } from '../lib/types';

export default function Settings() {
  const { settings, reload } = useData(); const { agencyId, agency, can } = useAuth(); const { toast, confirm } = useUi(); const edit = can('configuracion', true);
  const [a, setA] = useState<Agencia>(settings.agencia || {}); const [tc, setTc] = useState(String(settings.tipo_cambio)); const [ct, setCt] = useState(settings.contrato_plantilla || DEFAULT_CONTRATO);
  const save = async () => {
    const t = Number(tc); if (!(t > 0)) return toast('El tipo de cambio debe ser mayor que cero.', true);
    const { error } = await supabase.from('settings').update({ agencia: a, tipo_cambio: t, contrato_plantilla: ct === DEFAULT_CONTRATO ? null : ct }).eq('agency_id', agencyId);
    if (error) return toast(errMsg(error), true); toast('Configuración guardada'); reload();
  };
  const f = (k: keyof Agencia, l: string, full?: boolean) => <Field label={l} full={full}><input className={inp} disabled={!edit} value={a[k] || ''} onChange={e => setA({ ...a, [k]: e.target.value })} /></Field>;
  const link = agency ? `${location.origin}/reservar/${agency.slug}` : '';
  return (
    <div className="space-y-5">
      <Card title="Datos de la agencia"><div className="grid gap-3 sm:grid-cols-2">{f('nombre', 'Nombre')}{f('ruc', 'RUC')}{f('telefono', 'Teléfono')}{f('whatsapp', 'WhatsApp (con código de país, ej. 595981123456)')}{f('email', 'Correo')}{f('ciudad', 'Ciudad')}{f('direccion', 'Dirección', true)}{f('representante', 'Representante legal', true)}</div></Card>
      <Card title="Moneda"><Field label="Tipo de cambio (1 USD = ? Gs.)"><input className={inp + ' !w-48'} type="number" min={1} disabled={!edit} value={tc} onChange={e => setTc(e.target.value)} /></Field></Card>
      {link && <Card title="Página pública de reservas"><p className="mb-2 text-sm text-slate-600">Compartí este enlace con tus clientes. Las solicitudes llegan como <b>Pendiente</b> y vos las confirmás.</p><div className="flex gap-2"><input className={inp} readOnly value={link} /><Btn variant="sec" onClick={() => { navigator.clipboard?.writeText(link); toast('Enlace copiado'); }}>Copiar</Btn></div></Card>}
      <Card title="Plantilla del contrato de alquiler" right={edit && <Btn size="sm" variant="sec" onClick={async () => { if (await confirm('¿Volver a la plantilla por defecto?', 'Restaurar')) setCt(DEFAULT_CONTRATO); }}>Restaurar</Btn>}>
        <p className="mb-2 text-xs text-slate-500">Líneas que empiezan con # son títulos. Variables disponibles: {PLACEHOLDERS.map(p => `{{${p}}}`).join(' ')}. Conviene que un abogado revise el texto.</p>
        <textarea className={inp + ' h-96 font-mono text-xs'} disabled={!edit} value={ct} onChange={e => setCt(e.target.value)} /></Card>
      {edit && <Btn onClick={save}>Guardar configuración</Btn>}
    </div>
  );
}
