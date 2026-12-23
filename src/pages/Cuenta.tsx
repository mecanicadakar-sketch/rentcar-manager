import { useState } from 'react';
import { useData } from '../context/Data';
import { useAuth } from '../context/Auth';
import { supabase, errMsg } from '../lib/supabase';
import CambiarClave from '../components/CambiarClave';
import { Btn, Card, Field, inp, useUi } from '../components/ui';
import type { Agencia } from '../lib/types';
import { MoneyInput, NumInput } from '../components/NumInput';

export default function Cuenta() {
  const { settings, reload } = useData(); const { agencyId, can, profile } = useAuth(); const { toast } = useUi(); const edit = can('configuracion', true);
  const [a, setA] = useState<Agencia>(settings.agencia || {}); const [tc, setTc] = useState(String(settings.tipo_cambio));
  const pol0 = settings.politicas || {}; const sv = (n?: number) => (n ? String(n) : '');
  const [pol, setPol] = useState({ km: sv(pol0.km_incluidos_dia), kmx: sv(pol0.precio_km_extra), tol: String(pol0.tolerancia_min ?? 60), modo: pol0.atraso_modo || 'hora', limp: sv(pol0.limpieza_monto), comb: sv(pol0.combustible_cuarto), seg: String(pol0.dias_aviso_seguro ?? 5) });
  const save = async () => {
    const t = Number(tc); if (!(t > 0)) return toast('El tipo de cambio debe ser mayor que cero.', true);
    const { error } = await supabase.from('settings').update({ agencia: a, tipo_cambio: t,
      politicas: { km_incluidos_dia: Number(pol.km) || 0, precio_km_extra: Number(pol.kmx) || 0, tolerancia_min: Number(pol.tol) || 0, atraso_modo: pol.modo, limpieza_monto: Number(pol.limp) || 0, combustible_cuarto: Number(pol.comb) || 0, dias_aviso_seguro: Math.max(0, Math.floor(Number(pol.seg))) || 0 } }).eq('agency_id', agencyId);
    if (error) return toast(errMsg(error), true); toast('Datos guardados'); reload();
  };
  const f = (k: keyof Agencia, l: string, full?: boolean) => <Field label={l} full={full}><input className={inp} disabled={!edit} value={a[k] || ''} onChange={e => setA({ ...a, [k]: e.target.value })} /></Field>;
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
          <Field label="Avisar vencimiento del seguro con (días de anticipación)"><NumInput disabled={!edit} value={pol.seg} onChange={v => setPol({ ...pol, seg: v })} /></Field>
          <Field label="Combustible faltante (por cuarto de tanque)"><MoneyInput disabled={!edit} value={pol.comb} onChange={v => setPol({ ...pol, comb: v })} /></Field>
          <Field label="Limpieza (monto sugerido)"><MoneyInput disabled={!edit} value={pol.limp} onChange={v => setPol({ ...pol, limp: v })} /></Field>
        </div></Card>
      {profile && !edit && <p className="text-xs text-slate-500">Solo quien tiene permiso de edición en Configuración puede modificar estos datos.</p>}
      {edit && <Btn onClick={save}>Guardar datos</Btn>}
    </div>
  );
}
