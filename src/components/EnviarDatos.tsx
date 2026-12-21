import { useState } from 'react';
import { Btn, Field, Modal, inp, useUi } from './ui';
import { waLink } from '../lib/mensajes';

export interface DatosAcceso { empresa: string; usuario: string; password: string; nombre?: string; telefono?: string }

/** Arma el mensaje con los datos de acceso para enviarlo por WhatsApp o copiarlo. */
export default function EnviarDatos({ d, onClose }: { d: DatosAcceso; onClose: () => void }) {
  const { toast } = useUi(); const [tel, setTel] = useState(/\d{6,}/.test(d.telefono || '') ? (d.telefono as string) : '');
  const texto = `Hola${d.nombre ? ' ' + d.nombre : ''}, estos son tus datos de acceso a RENTCAR MANAGER:\n\n🏢 Empresa: ${d.empresa}\n🌐 Ingresá en: ${location.origin}\n👤 Usuario: ${d.usuario}\n🔑 Clave: ${d.password}\n\nTe recomendamos cambiar tu clave desde "Mi cuenta" la primera vez que ingreses. No compartas estos datos con nadie.`;
  const wa = waLink(tel, texto);
  return (
    <Modal title="Enviar datos de acceso" onClose={onClose} footer={<Btn variant="sec" onClick={onClose}>Cerrar</Btn>}>
      <p className="mb-2 text-xs text-amber-700">⚠️ La clave solo se ve ahora. Si la perdés, hay que generar una nueva.</p>
      <textarea className={inp + ' h-48 text-sm'} readOnly value={texto} onFocus={e => e.target.select()} />
      <div className="mt-3 grid gap-3">
        <Field label="WhatsApp de la persona (con o sin 0 / 595)"><input className={inp} inputMode="tel" placeholder="0981 123 456" value={tel} onChange={e => setTel(e.target.value)} /></Field>
        <div className="flex flex-wrap gap-2">
          <a className={`rounded-lg px-4 py-2 text-sm font-semibold text-white ${wa ? 'bg-green-600 hover:bg-green-700' : 'pointer-events-none bg-slate-300'}`} href={wa || undefined} target="_blank" rel="noopener noreferrer">💬 Enviar por WhatsApp</a>
          <Btn variant="sec" onClick={() => { navigator.clipboard?.writeText(texto); toast('Mensaje copiado'); }}>Copiar mensaje</Btn>
        </div>
      </div>
    </Modal>
  );
}
