import { useMemo, useState } from 'react';
import { useData } from '../context/Data';
import { useAuth } from '../context/Auth';
import { supabase, errMsg } from '../lib/supabase';
import type { Vehicle } from '../lib/types';
import { Badge, Btn, Empty, Field, Modal, Section, Table, inp, useUi } from '../components/ui';
import { PhotoField, StorageImg } from '../components/Media';
import { cName, vName, vStatus } from '../lib/logic';
import { diffDaysStr, fmtDT, fmtDate, fmtN, money, num, todayStr } from '../lib/format';
import { MoneyInput, NumInput } from '../components/NumInput';
import CompartirFlota from '../components/CompartirFlota';

const COMB = ['Nafta', 'Diésel', 'Híbrido', 'Eléctrico', 'GNC', 'Flex'];
const CATS = ['Económico', 'Compacto', 'Sedán', 'SUV', 'Pick-up', 'Van', 'Premium'];
type F = Record<string, any> & { fotos: string[] };
const toForm = (v?: Vehicle): F => ({
  codigo: v?.codigo || '', matricula: v?.matricula || '', marca: v?.marca || '', modelo: v?.modelo || '', anio: String(v?.anio ?? ''), color: v?.color || '', chasis: v?.chasis || '', motor: v?.motor || '',
  combustible: v?.combustible || 'Nafta', transmision: v?.transmision || 'Manual', km: String(v?.km ?? ''), pasajeros: String(v?.pasajeros ?? ''), categoria: v?.categoria || 'Sedán', estado: v?.estado || 'Disponible',
  precio_dia: String(v?.precio_dia ?? ''), precio_semana: String(v?.precio_semana ?? ''), precio_mes: String(v?.precio_mes ?? ''), seguro_cia: v?.seguro_cia || '', seguro_vence: v?.seguro_vence || '', hab_vence: v?.hab_vence || '',
  mant_cada_km: String(v?.mant_cada_km ?? ''), ult_mant_km: String(v?.ult_mant_km ?? ''), fotos: v?.fotos || [],
  gps_imei: v?.gps_imei || '', gps_sim: v?.gps_sim || '', gps_operadora: v?.gps_operadora || ''
});

function chips(v: Vehicle, diasSeguro = 5) {
  const out: { t: string; crit: boolean }[] = []; const today = todayStr();
  ([['Seguro', v.seguro_vence], ['Habilitación', v.hab_vence]] as const).forEach(([l, f]) => { if (!f) return; const k = diffDaysStr(today, f); if (k < 0) out.push({ t: `${l} vencido`, crit: true }); else if (k <= (l === 'Seguro' ? diasSeguro : 30)) out.push({ t: `${l}: ${k} d`, crit: false }); });
  if (v.mant_cada_km) { const rest = (v.ult_mant_km || 0) + v.mant_cada_km - v.km; if (rest <= 0) out.push({ t: 'Mantenimiento atrasado', crit: true }); else if (rest <= 500) out.push({ t: `Mant. en ${fmtN(rest)} km`, crit: false }); }
  return out;
}

export default function Fleet() {
  const { vehicles, reservations, expenses, clients, settings, reload } = useData(); const { can, agencyId } = useAuth(); const { toast, confirm } = useUi(); const [share, setShare] = useState(false); const { agency } = useAuth(); const lim = agency?.max_vehiculos ?? null; const hab = vehicles.filter(v => v.estado !== 'Inactivo').length; const lleno = lim !== null && hab >= lim;
  const edit = can('flota', true);
  const [q, setQ] = useState(''); const [fe, setFe] = useState('');
  const [form, setForm] = useState<{ id: string | null; newId: string; f: F } | null>(null);
  const [hist, setHist] = useState<Vehicle | null>(null); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);

  const list = useMemo(() => vehicles.filter(v => (!q || [v.marca, v.modelo, v.matricula, v.codigo, v.color].join(' ').toLowerCase().includes(q.toLowerCase())) && (!fe || vStatus(v, reservations) === fe)), [vehicles, reservations, q, fe]);
  const open = (v?: Vehicle) => { setErr(''); setForm({ id: v?.id || null, newId: crypto.randomUUID(), f: toForm(v ? v : undefined) }); if (!v) setForm(s => s && { ...s, f: { ...s.f, codigo: 'VH-' + String(vehicles.length + 1).padStart(3, '0') } }); };

  const save = async () => {
    if (!form) return; const f = form.f; setErr('');
    for (const [k, l] of [['codigo', 'ID'], ['matricula', 'Matrícula'], ['marca', 'Marca'], ['modelo', 'Modelo'], ['km', 'Kilometraje'], ['precio_dia', 'Precio por día']]) if (!f[k]?.trim()) return setErr(`Completá el campo "${l}".`);
    const y = num(f.anio); if (y !== null && (y < 1980 || y > new Date().getFullYear() + 1)) return setErr('El año no es válido.');
    const row = {
      codigo: f.codigo.trim(), matricula: f.matricula.trim().toUpperCase(), marca: f.marca.trim(), modelo: f.modelo.trim(), anio: y, color: f.color || null, chasis: f.chasis.trim() || null, motor: f.motor || null,
      combustible: f.combustible, transmision: f.transmision, km: num(f.km) ?? 0, pasajeros: num(f.pasajeros), categoria: f.categoria, estado: f.estado, precio_dia: num(f.precio_dia) ?? 0, precio_semana: num(f.precio_semana), precio_mes: num(f.precio_mes),
      seguro_cia: f.seguro_cia || null, seguro_vence: f.seguro_vence || null, hab_vence: f.hab_vence || null, mant_cada_km: num(f.mant_cada_km), ult_mant_km: num(f.ult_mant_km) ?? 0, fotos: f.fotos,
      gps_imei: f.gps_imei.trim().replace(/\s/g, '') || null, gps_sim: f.gps_sim.trim() || null, gps_operadora: f.gps_operadora.trim() || null
    };
    setBusy(true);
    const { error } = form.id ? await supabase.from('vehicles').update(row).eq('id', form.id) : await supabase.from('vehicles').insert({ ...row, id: form.newId });
    setBusy(false); if (error) return setErr(errMsg(error));
    toast('Vehículo guardado'); setForm(null); reload();
  };
  const del = async (v: Vehicle) => {
    if (reservations.some(r => r.vehicle_id === v.id) || expenses.some(e => e.vehicle_id === v.id)) return toast('Este vehículo tiene historial. Marcalo como "Inactivo" en lugar de eliminarlo.', true);
    if (!(await confirm(`¿Eliminar ${vName(v)} (${v.matricula})? No se puede deshacer.`, 'Eliminar'))) return;
    const { error } = await supabase.from('vehicles').delete().eq('id', v.id); if (error) return toast(errMsg(error), true); toast('Vehículo eliminado'); reload();
  };
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => form && setForm({ ...form, f: { ...form.f, [k]: e.target.value } });
  const f = form?.f;

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <input className={inp + ' !w-64'} placeholder="Buscar marca, modelo, matrícula…" value={q} onChange={e => setQ(e.target.value)} />
        <select className={inp + ' !w-auto'} value={fe} onChange={e => setFe(e.target.value)}><option value="">Todos los estados</option>{['Disponible', 'Reservado', 'Alquilado', 'En taller', 'Inactivo'].map(s => <option key={s}>{s}</option>)}</select>
        <div className="flex-1" /><Btn variant="sec" onClick={() => setShare(true)}>🔗 Compartir flota disponible</Btn>{lim !== null && <span className={`rounded-full px-3 py-1 text-xs font-semibold ${lleno ? 'bg-red-100 text-red-700' : 'bg-slate-100 text-slate-600'}`}>Habilitados: {hab} de {lim}</span>}{edit && <Btn disabled={lleno} onClick={() => open()}>+ Nuevo vehículo</Btn>}
      </div>
      {lleno && <div className="mb-3 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800">Llegaste al límite de vehículos de tu plan ({lim}). Para habilitar más, pedile al administrador que amplíe el plan, o pasá a "Inactivo" algún vehículo que no uses.</div>}
      {share && <CompartirFlota onClose={() => setShare(false)} />}
      {list.length ? (
        <div className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(15rem,19rem))]">
          {list.map(v => (
            <div key={v.id} className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white">
              <div className="relative flex h-44 shrink-0 items-center justify-center overflow-hidden bg-white text-5xl text-slate-300">{v.fotos[0] ? <StorageImg bucket="vehiculos" path={v.fotos[0]} className="absolute inset-0 h-full w-full" contain /> : '🚗'}</div>
              <div className="flex-1 p-3"><div className="flex items-start justify-between gap-2"><h4 className="font-bold text-navy">{vName(v)}</h4><Badge text={vStatus(v, reservations)} /></div>
                <p className="text-xs text-slate-500">{v.codigo} · {v.matricula} · {v.categoria}</p><p className="text-xs text-slate-500">{v.transmision} · {v.combustible} · {v.pasajeros || '-'} pasajeros · {fmtN(v.km)} km</p>
                <p className="my-2 font-semibold text-navy">{money(v.precio_dia)} / día</p>
                {chips(v, settings.politicas?.dias_aviso_seguro ?? 5).map((c, i) => <span key={i} className={`mr-1 inline-block rounded px-2 py-0.5 text-[11.5px] ${c.crit ? 'bg-red-100 text-red-800' : 'bg-amber-100 text-amber-800'}`}>{c.t}</span>)}</div>
              <div className="flex flex-wrap gap-1.5 px-3 pb-3">{edit && <Btn size="sm" variant="sec" onClick={() => open(v)}>Editar</Btn>}<Btn size="sm" variant="sec" onClick={() => setHist(v)}>Historial</Btn>{edit && <Btn size="sm" variant="sec" onClick={() => del(v)}>Eliminar</Btn>}</div>
            </div>
          ))}
        </div>
      ) : <Empty>{vehicles.length ? 'No hay vehículos con ese filtro.' : 'Todavía no cargaste vehículos.'}</Empty>}

      {form && f && (
        <Modal title={form.id ? 'Editar vehículo' : 'Nuevo vehículo'} wide onClose={() => setForm(null)} footer={<><Btn variant="sec" onClick={() => setForm(null)}>Cancelar</Btn><Btn disabled={busy} onClick={save}>Guardar</Btn></>}>
          {err && <div className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{err}</div>}
          <div className="grid gap-3 sm:grid-cols-2">
            <Section>Identificación</Section>
            <Field label="ID del vehículo" req><input className={inp} value={f.codigo} onChange={set('codigo')} /></Field><Field label="Matrícula" req><input className={inp} value={f.matricula} onChange={set('matricula')} /></Field>
            <Field label="Marca" req><input className={inp} value={f.marca} onChange={set('marca')} /></Field><Field label="Modelo" req><input className={inp} value={f.modelo} onChange={set('modelo')} /></Field>
            <Field label="Año"><input className={inp} type="number" value={f.anio} onChange={set('anio')} /></Field><Field label="Color"><input className={inp} value={f.color} onChange={set('color')} /></Field>
            <Field label="Número de chasis"><input className={inp} value={f.chasis} onChange={set('chasis')} /></Field><Field label="Número de motor"><input className={inp} value={f.motor} onChange={set('motor')} /></Field>
            <Section>Características</Section>
            <Field label="Combustible"><select className={inp} value={f.combustible} onChange={set('combustible')}>{COMB.map(x => <option key={x}>{x}</option>)}</select></Field>
            <Field label="Transmisión"><select className={inp} value={f.transmision} onChange={set('transmision')}><option>Manual</option><option>Automática</option></select></Field>
            <Field label="Kilometraje actual" req><NumInput value={f.km} onChange={v => setForm({ ...form, f: { ...f, km: v } })} /></Field><Field label="Capacidad de pasajeros"><NumInput value={f.pasajeros} onChange={v => setForm({ ...form, f: { ...f, pasajeros: v } })} /></Field>
            <Field label="Categoría"><select className={inp} value={f.categoria} onChange={set('categoria')}>{CATS.map(x => <option key={x}>{x}</option>)}</select></Field>
            <Field label="Estado (Reservado y Alquilado se calculan solos)"><select className={inp} value={f.estado} onChange={set('estado')}><option>Disponible</option><option>En taller</option><option>Inactivo</option></select></Field>
            <Section>Tarifas (Gs.)</Section>
            <Field label="Precio por día" req><MoneyInput value={f.precio_dia} onChange={v => setForm({ ...form, f: { ...f, precio_dia: v } })} /></Field><Field label="Precio semanal"><MoneyInput value={f.precio_semana} onChange={v => setForm({ ...form, f: { ...f, precio_semana: v } })} /></Field><Field label="Precio mensual"><MoneyInput value={f.precio_mes} onChange={v => setForm({ ...form, f: { ...f, precio_mes: v } })} /></Field>
            <Section>Documentos y mantenimiento</Section>
            <Field label="Compañía de seguro"><input className={inp} value={f.seguro_cia} onChange={set('seguro_cia')} /></Field><Field label="Vencimiento del seguro"><input className={inp} type="date" value={f.seguro_vence} onChange={set('seguro_vence')} /></Field>
            <Field label="Vencimiento de la habilitación"><input className={inp} type="date" value={f.hab_vence} onChange={set('hab_vence')} /></Field><span />
            <Field label="Mantenimiento cada (km)"><NumInput value={f.mant_cada_km} onChange={v => setForm({ ...form, f: { ...f, mant_cada_km: v } })} /></Field><Field label="Km del último mantenimiento"><NumInput value={f.ult_mant_km} onChange={v => setForm({ ...form, f: { ...f, ult_mant_km: v } })} /></Field>
            <Section>Rastreo GPS (opcional)</Section>
            <Field label="IMEI del GPS (15 dígitos, está impreso en el aparato)"><input className={inp} inputMode="numeric" value={f.gps_imei} onChange={set('gps_imei')} /></Field><Field label="Número del chip (SIM)"><input className={inp} value={f.gps_sim} onChange={set('gps_sim')} /></Field>
            <Field label="Operadora del chip"><input className={inp} value={f.gps_operadora} onChange={set('gps_operadora')} /></Field><span />
            <Section>Fotografías (se muestran en la página pública de reservas)</Section>
            <div className="sm:col-span-2"><PhotoField bucket="vehiculos" folder={`${agencyId}/${form.id || form.newId}`} value={f.fotos} onChange={v => setForm({ ...form, f: { ...f, fotos: v } })} /></div>
          </div>
        </Modal>
      )}
      {hist && (
        <Modal title={`Historial · ${vName(hist)}`} wide onClose={() => setHist(null)}>
          <h3 className="mb-2 font-bold text-navy">Alquileres y bloqueos</h3>
          {(() => { const rs = reservations.filter(r => r.vehicle_id === hist.id).sort((a, b) => b.inicio.localeCompare(a.inicio)); return rs.length ? <Table head={['Cliente', 'Salida', 'Devolución', 'Estado']}>{rs.map(r => <tr key={r.id}><td>{r.tipo === 'alquiler' ? cName(clients.find(c => c.id === r.client_id), r) : r.tipo}</td><td>{fmtDT(r.inicio)}</td><td>{fmtDT(r.fin)}</td><td><Badge text={r.estado} /></td></tr>)}</Table> : <p className="text-sm text-slate-400">Sin movimientos.</p>; })()}
          <h3 className="mb-2 mt-5 font-bold text-navy">Mantenimiento y gastos</h3>
          {(() => { const es = expenses.filter(e => e.vehicle_id === hist.id).sort((a, b) => b.fecha.localeCompare(a.fecha)); return es.length ? <Table head={['Fecha', 'Tipo', 'Km', 'Total']}>{es.map(e => <tr key={e.id}><td>{fmtDate(e.fecha)}</td><td>{e.categoria}{e.descripcion ? ' · ' + e.descripcion : ''}</td><td>{e.km ? fmtN(e.km) : ''}</td><td>{money(e.repuestos + e.mano_obra, e.moneda)}</td></tr>)}</Table> : <p className="text-sm text-slate-400">Sin gastos registrados.</p>; })()}
        </Modal>
      )}
    </div>
  );
}
