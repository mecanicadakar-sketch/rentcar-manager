import { useState } from 'react';
import { useData } from '../context/Data';
import { supabase, errMsg } from '../lib/supabase';
import { TIPOS_RECARGO, type Recargo, type Reservation, type TipoRecargo } from '../lib/types';
import { nuevoRecargo, sugerirRecargos, type Sugerencia } from '../lib/logic';
import { Btn, Field, Modal, inp, useUi } from './ui';
import { MoneyInput } from './NumInput';
import { fmtDate, money } from '../lib/format';

/** Cargos adicionales de una reserva: atraso, kilómetros, combustible, limpieza, multas... Se suman al saldo. */
export default function Recargos({ r, edit }: { r: Reservation; edit: boolean }) {
  const d = useData(); const { toast, confirm } = useUi(); const tc = d.settings.tipo_cambio; const pol = d.settings.politicas || {};
  const [add, setAdd] = useState<null | { tipo: TipoRecargo; descripcion: string; monto: string }>(null);
  const [sug, setSug] = useState<null | (Sugerencia & { on: boolean; m: string })[]>(null); const [busy, setBusy] = useState(false);
  const lista = r.recargos || [];
  const save = async (next: Recargo[], ok: string) => { setBusy(true); const { error } = await supabase.from('reservations').update({ recargos: next }).eq('id', r.id); setBusy(false); if (error) { toast(errMsg(error), true); return false; } toast(ok); d.reload(); return true; };

  const guardarManual = async () => {
    if (!add) return; const m = Number(add.monto); if (!(m > 0)) return toast('Indicá el monto del cargo.', true);
    if (await save([...lista, nuevoRecargo({ tipo: add.tipo, descripcion: add.descripcion.trim(), monto: m })], 'Cargo agregado')) setAdd(null);
  };
  const calcular = () => {
    const v = d.vehicles.find(x => x.id === r.vehicle_id); const s = sugerirRecargos(r, v, pol, tc);
    if (!s.length) return toast(r.checkin ? 'Según las políticas configuradas no corresponde ningún recargo.' : 'Por ahora no corresponde ningún recargo. Al recibir el vehículo se calculan también km y combustible.');
    setSug(s.map(x => ({ ...x, on: true, m: String(x.monto) })));
  };
  const aplicar = async () => {
    if (!sug) return; const sel = sug.filter(x => x.on && Number(x.m) > 0); if (!sel.length) return setSug(null);
    if (await save([...lista, ...sel.map(x => nuevoRecargo({ tipo: x.tipo, descripcion: x.descripcion, monto: Number(x.m) }))], 'Recargos agregados')) setSug(null);
  };
  const quitar = async (x: Recargo) => { if (await confirm(`¿Quitar el cargo "${x.tipo}" de ${money(x.monto, r.moneda)}?`, 'Quitar')) save(lista.filter(y => y.id !== x.id), 'Cargo quitado'); };

  return (
    <div className="mb-4">
      <div className="mb-2 flex flex-wrap items-center gap-2"><h3 className="font-bold text-navy">Recargos y cargos adicionales</h3><span className="flex-1" />
        {edit && <><Btn size="sm" variant="sec" onClick={calcular}>Calcular recargos sugeridos</Btn><Btn size="sm" variant="sec" onClick={() => setAdd({ tipo: 'Limpieza', descripcion: '', monto: pol.limpieza_monto ? String(Math.round(r.moneda === 'USD' ? pol.limpieza_monto / tc : pol.limpieza_monto)) : '' })}>+ Agregar cargo</Btn></>}</div>
      {lista.length ? <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white text-sm">{lista.map(x => (
        <li key={x.id} className="flex items-center gap-2 px-3 py-2"><div className="flex-1"><b>{x.tipo}</b>{x.descripcion && <span className="text-slate-500"> · {x.descripcion}</span>}<div className="text-[11px] text-slate-400">{fmtDate(x.fecha)}</div></div><b>{money(x.monto, r.moneda)}</b>
          {edit && <button className="text-xs text-red-600 hover:underline" onClick={() => quitar(x)}>Quitar</button>}</li>))}</ul> : <p className="text-sm text-slate-400">Sin cargos adicionales.</p>}
      {add && <Modal title="Agregar cargo" onClose={() => setAdd(null)} footer={<><Btn variant="sec" onClick={() => setAdd(null)}>Cancelar</Btn><Btn disabled={busy} onClick={guardarManual}>Agregar</Btn></>}>
        <div className="grid gap-3"><Field label="Tipo"><select className={inp} value={add.tipo} onChange={e => setAdd({ ...add, tipo: e.target.value as TipoRecargo })}>{TIPOS_RECARGO.map(t => <option key={t}>{t}</option>)}</select></Field>
          <Field label="Detalle"><input className={inp} value={add.descripcion} onChange={e => setAdd({ ...add, descripcion: e.target.value })} /></Field>
          <Field label={`Monto (${r.moneda})`} req><MoneyInput moneda={r.moneda} value={add.monto} onChange={v => setAdd({ ...add, monto: v })} /></Field></div></Modal>}
      {sug && <Modal title="Recargos sugeridos" onClose={() => setSug(null)} footer={<><Btn variant="sec" onClick={() => setSug(null)}>Cancelar</Btn><Btn disabled={busy} onClick={aplicar}>Agregar los marcados</Btn></>}>
        <p className="mb-3 text-xs text-slate-500">Calculados con las políticas de Configuración. Podés corregir los montos o desmarcar los que no quieras cobrar.</p>
        {sug.map((x, i) => <div key={i} className="mb-2 flex items-start gap-3 rounded-lg border border-slate-200 p-3"><input type="checkbox" className="mt-1" checked={x.on} onChange={e => setSug(sug.map((y, j) => j === i ? { ...y, on: e.target.checked } : y))} />
          <div className="flex-1"><b className="text-sm">{x.tipo}</b><div className="text-xs text-slate-500">{x.descripcion}</div></div><div className="w-40"><MoneyInput moneda={r.moneda} value={x.m} onChange={v => setSug(sug.map((y, j) => j === i ? { ...y, m: v } : y))} /></div></div>)}
      </Modal>}
    </div>
  );
}
