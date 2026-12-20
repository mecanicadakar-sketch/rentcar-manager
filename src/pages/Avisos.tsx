import { useMemo, useState } from 'react';
import { useData } from '../context/Data';
import { useAuth } from '../context/Auth';
import { supabase, errMsg } from '../lib/supabase';
import type { Reservation } from '../lib/types';
import { Btn, Card, Empty, useUi } from '../components/ui';
import { DEFAULT_MENSAJES, TIPOS_AVISO, armarMensaje, waLink, type TipoAviso } from '../lib/mensajes';
import { cName, hasDebt, resumenPago, vName } from '../lib/logic';
import { addDaysStr, fmtDT, money, nowIso, todayStr, toLocalInput } from '../lib/format';

const dia = (iso: string) => toLocalInput(iso).slice(0, 10);
interface Fila { r: Reservation; tipo: TipoAviso; nombre: string; veh: string; tel: string; texto: string; enviado: boolean; cuando?: string }

export default function Avisos() {
  const d = useData(); const { can } = useAuth(); const { toast } = useUi(); const tc = d.settings.tipo_cambio; const edit = can('reservas', true);
  const [ver, setVer] = useState<'pend' | 'env'>('pend'); const [busy, setBusy] = useState('');

  const filas = useMemo<Fila[]>(() => {
    const hoy = todayStr(), man = addDaysStr(hoy, 1), now = Date.now(); const out: Fila[] = []; const ag = d.settings.agencia || {};
    const add = (r: Reservation, tipo: TipoAviso, soloUnaVez = false) => {
      const c = d.clients.find(x => x.id === r.client_id); const v = d.vehicles.find(x => x.id === r.vehicle_id); const s = resumenPago(r, d.payments, tc);
      const sent = (r.avisos || {})[tipo]; const enviado = !!sent && (soloUnaVez || dia(sent) === hoy);
      const nombre = cName(c, r).replace(' (solicitud web)', ''); const tel = c?.whatsapp || c?.telefono || r.solicitante?.telefono || '';
      const vars = { cliente: nombre.split(' ')[0], vehiculo: vName(v), matricula: v?.matricula || '', fecha_entrega: fmtDT(r.inicio), fecha_devolucion: fmtDT(r.fin), saldo: money(s.saldo, s.m), numero: String(r.numero).padStart(4, '0'), agencia: ag.nombre || '', telefono_agencia: ag.telefono || '' };
      out.push({ r, tipo, nombre, veh: `${vName(v)} · ${v?.matricula || ''}`, tel, texto: armarMensaje(d.settings.mensajes?.[tipo]?.trim() || DEFAULT_MENSAJES[tipo], vars), enviado, cuando: sent });
    };
    for (const r of d.reservations) {
      if (r.tipo !== 'alquiler') continue;
      if (r.estado === 'Confirmada' && Date.parse(r.inicio) > now) { add(r, 'confirmacion', true); if ([hoy, man].includes(dia(r.inicio))) add(r, 'entrega'); }
      if (r.estado === 'Activa') { if (Date.parse(r.fin) < now) add(r, 'atraso'); else if ([hoy, man].includes(dia(r.fin))) add(r, 'devolucion'); }
      if (['Activa', 'Finalizada'].includes(r.estado) && hasDebt(r, d.payments, tc)) add(r, 'pago');
    }
    return out;
  }, [d, tc]);

  const lista = filas.filter(f => (ver === 'env') === f.enviado); const pend = filas.filter(f => !f.enviado).length;
  const marcar = async (f: Fila, enviado: boolean) => {
    if (!edit) return; setBusy(f.r.id + f.tipo); const av = { ...(f.r.avisos || {}) }; if (enviado) av[f.tipo] = nowIso(); else delete av[f.tipo];
    const { error } = await supabase.from('reservations').update({ avisos: av }).eq('id', f.r.id); setBusy(''); if (error) return toast(errMsg(error), true); d.reload();
  };
  const enviar = (f: Fila) => { const url = waLink(f.tel, f.texto); if (!url) return toast('Este cliente no tiene teléfono cargado.', true); window.open(url, '_blank', 'noopener'); marcar(f, true); };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2"><Btn variant={ver === 'pend' ? 'primary' : 'sec'} onClick={() => setVer('pend')}>Pendientes ({pend})</Btn><Btn variant={ver === 'env' ? 'primary' : 'sec'} onClick={() => setVer('env')}>Enviados ({filas.length - pend})</Btn></div>
      <p className="text-xs text-slate-500">Se abre WhatsApp con el mensaje ya escrito y vos tocás "Enviar". Los textos se editan en Configuración. Los avisos de entrega, devolución y saldo se pueden repetir cada día; la confirmación se envía una sola vez.</p>
      {TIPOS_AVISO.map(t => { const g = lista.filter(f => f.tipo === t.k); return g.length ? (
        <Card key={t.k} title={`${t.l} (${g.length})`}>
          <ul className="divide-y divide-slate-100">{g.map(f => (
            <li key={f.r.id + f.tipo} className="flex flex-wrap items-center gap-2 py-2 text-sm">
              <div className="min-w-[200px] flex-1"><b>{f.nombre}</b> <span className="text-xs text-slate-500">· Nº {String(f.r.numero).padStart(4, '0')} · {f.veh}</span>
                <div className="text-xs text-slate-500">{t.k === 'entrega' || t.k === 'confirmacion' ? 'Entrega ' + fmtDT(f.r.inicio) : 'Devolución ' + fmtDT(f.r.fin)}{t.k === 'pago' && ' · saldo ' + money(resumenPago(f.r, d.payments, tc).saldo, f.r.moneda)}{f.cuando && ` · enviado ${fmtDT(f.cuando)}`}</div>
                {!f.tel && <b className="text-xs text-red-600">Sin teléfono cargado</b>}</div>
              {f.enviado ? <>{<Btn size="sm" variant="sec" onClick={() => enviar(f)}>Reenviar</Btn>}{edit && <Btn size="sm" variant="sec" disabled={busy === f.r.id + f.tipo} onClick={() => marcar(f, false)}>Deshacer</Btn>}</>
                : <><Btn size="sm" disabled={!f.tel} onClick={() => enviar(f)}>💬 Enviar por WhatsApp</Btn>{edit && <Btn size="sm" variant="sec" disabled={busy === f.r.id + f.tipo} onClick={() => marcar(f, true)}>Ya lo envié</Btn>}</>}
            </li>))}</ul></Card>) : null; })}
      {!lista.length && <Empty>{ver === 'pend' ? 'No hay avisos pendientes. ¡Todo al día!' : 'Todavía no se envió ningún aviso hoy.'}</Empty>}
    </div>
  );
}
