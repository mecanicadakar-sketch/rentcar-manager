import { useState } from 'react';
import { useAuth } from '../context/Auth';
import { useData } from '../context/Data';
import { Btn, Field, Modal, inp, useUi } from './ui';
import { waLink } from '../lib/mensajes';

/** Enlace para enviarle al cliente la flota disponible y que elija el vehículo. Opcionalmente con fechas ya cargadas. */
export default function CompartirFlota({ onClose }: { onClose: () => void }) {
  const { agency } = useAuth(); const { settings } = useData(); const { toast } = useUi();
  const [desde, setDesde] = useState(''); const [hasta, setHasta] = useState(''); const [tel, setTel] = useState('');
  const base = agency ? `${location.origin}/reservar/${agency.slug}` : '';
  const q = new URLSearchParams(); if (desde && hasta) { q.set('desde', desde); q.set('hasta', hasta); }
  const link = base + (q.toString() ? '?' + q.toString() : '');
  const nombre = settings.agencia?.nombre || agency?.nombre || 'nuestra agencia';
  const texto = `Hola, te comparto la flota disponible de ${nombre}. Elegí el vehículo que más te guste y pedí tu reserva desde acá:\n${link}`;
  const wa = waLink(tel, texto); const fechasMal = (desde && !hasta) || (!desde && hasta) || (desde && hasta && hasta <= desde);
  return (
    <Modal title="Compartir flota disponible" onClose={onClose} footer={<Btn variant="sec" onClick={onClose}>Cerrar</Btn>}>
      <p className="mb-3 text-sm text-slate-600">El cliente ve los vehículos con fotos y precios y te envía una solicitud de reserva. Vos la confirmás: nada se reserva solo.</p>
      <div className="grid gap-3">
        <div className="grid gap-3 sm:grid-cols-2"><Field label="Entrega (opcional)"><input className={inp} type="datetime-local" value={desde} onChange={e => setDesde(e.target.value)} /></Field><Field label="Devolución (opcional)"><input className={inp} type="datetime-local" value={hasta} onChange={e => setHasta(e.target.value)} /></Field></div>
        <p className="-mt-1 text-xs text-slate-500">{fechasMal ? <b className="text-red-600">Completá las dos fechas, y que la devolución sea posterior.</b> : 'Si cargás las fechas, el cliente ve solo los autos libres en esos días y el precio estimado.'}</p>
        <Field label="Enlace"><div className="flex gap-2"><input className={inp} readOnly value={link} onFocus={e => e.target.select()} /><Btn variant="sec" onClick={() => { navigator.clipboard?.writeText(link); toast('Enlace copiado'); }}>Copiar</Btn></div></Field>
        <Field label="Enviar por WhatsApp a (opcional)"><input className={inp} inputMode="tel" placeholder="0981 123 456" value={tel} onChange={e => setTel(e.target.value)} /></Field>
        <div className="flex flex-wrap gap-2">
          <a className={`rounded-lg px-4 py-2 text-sm font-semibold text-white ${wa && !fechasMal ? 'bg-green-600 hover:bg-green-700' : 'pointer-events-none bg-slate-300'}`} href={wa || undefined} target="_blank" rel="noopener noreferrer">💬 Enviar por WhatsApp</a>
          <a className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-navy hover:bg-slate-50" href={link} target="_blank" rel="noopener noreferrer">Ver como lo ve el cliente</a>
        </div>
        {!wa && <p className="text-xs text-slate-500">Escribí un número para abrir WhatsApp con el mensaje, o copiá el enlace y pegalo en cualquier chat.</p>}
      </div>
    </Modal>
  );
}
