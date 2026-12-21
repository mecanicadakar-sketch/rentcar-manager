import { useCallback, useEffect, useState } from 'react';
import { supabase, errMsg } from '../lib/supabase';
import { api } from '../lib/api';
import { Btn, Card, Field, Modal, Table, inp, useUi } from './ui';
import { genPassword } from './UserManager';
import { fmtDT } from '../lib/format';

interface Sol { id: string; agency_id: string; user_id: string; usuario: string; created_at: string }

/** Pedidos de "olvidé mi clave": el administrador elige una clave nueva y se la pasa a la persona. */
export default function SolicitudesClave({ nombres }: { nombres?: Record<string, string> }) {
  const { toast } = useUi();
  const [rows, setRows] = useState<Sol[]>([]); const [pw, setPw] = useState<{ s: Sol; password: string } | null>(null); const [hecho, setHecho] = useState<{ usuario: string; password: string } | null>(null); const [busy, setBusy] = useState(false);
  const load = useCallback(async () => { const { data } = await supabase.from('clave_solicitudes').select('id,agency_id,user_id,usuario,created_at').eq('estado', 'Pendiente').order('created_at'); setRows((data as Sol[]) || []); }, []);
  useEffect(() => { load(); const t = setInterval(load, 30000); return () => clearInterval(t); }, [load]);
  const cerrar = async (s: Sol, estado: 'Resuelta' | 'Descartada') => { const { error } = await supabase.from('clave_solicitudes').update({ estado, resuelta_at: new Date().toISOString() }).eq('id', s.id); if (error) toast(errMsg(error), true); await load(); };
  const guardar = async () => {
    if (!pw) return; setBusy(true);
    try { await api('cambiar_password', { user_id: pw.s.user_id, password: pw.password }); await cerrar(pw.s, 'Resuelta'); setHecho({ usuario: pw.s.usuario, password: pw.password }); setPw(null); }
    catch (e) { toast((e as Error).message || errMsg(e), true); }
    setBusy(false);
  };
  if (!rows.length && !hecho) return null;
  return (
    <>
      <Card title={`🔑 Pedidos de nueva clave (${rows.length})`} className="border-orange-300 bg-orange-50/40">
        <p className="mb-2 text-xs text-slate-600">Estas personas dijeron que olvidaron su clave. Poné una nueva y avisales (por WhatsApp, por ejemplo). Conviene que después la cambien desde "Mi cuenta".</p>
        <Table head={['Usuario', ...(nombres ? ['Agencia'] : []), 'Pedido', '']}>
          {rows.map(s => <tr key={s.id}><td className="font-mono text-xs">{s.usuario}</td>{nombres && <td>{nombres[s.agency_id] || '—'}</td>}<td>{fmtDT(s.created_at)}</td>
            <td className="whitespace-nowrap text-right"><Btn size="sm" onClick={() => setPw({ s, password: genPassword() })}>Poner nueva clave</Btn> <Btn size="sm" variant="sec" onClick={() => cerrar(s, 'Descartada')}>Descartar</Btn></td></tr>)}
        </Table>
      </Card>
      {pw && <Modal title={`Nueva clave · ${pw.s.usuario}`} onClose={() => setPw(null)} footer={<><Btn variant="sec" onClick={() => setPw(null)}>Cancelar</Btn><Btn disabled={busy} onClick={guardar}>Guardar clave</Btn></>}>
        <Field label="Nueva clave (mín. 8)"><div className="flex gap-1"><input className={inp} value={pw.password} onChange={e => setPw({ ...pw, password: e.target.value })} /><Btn size="sm" variant="sec" onClick={() => setPw({ ...pw, password: genPassword() })}>Generar</Btn></div></Field></Modal>}
      {hecho && <Modal title="Clave cambiada" onClose={() => setHecho(null)} footer={<Btn onClick={() => setHecho(null)}>Listo</Btn>}>
        <p className="text-sm">Pasale esta clave a <b>{hecho.usuario}</b>. Después no se puede volver a ver.</p>
        <div className="mt-3 flex gap-2"><input className={inp + ' font-mono'} readOnly value={hecho.password} onFocus={e => e.target.select()} /><Btn variant="sec" onClick={() => { navigator.clipboard?.writeText(hecho.password); toast('Copiada'); }}>Copiar</Btn></div></Modal>}
    </>
  );
}
