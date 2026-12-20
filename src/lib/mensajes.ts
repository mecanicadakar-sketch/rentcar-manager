/** Mensajes de WhatsApp. Se abren con un enlace wa.me: la persona revisa y toca "Enviar" en su propio WhatsApp. */
export const TIPOS_AVISO = [
  { k: 'confirmacion', l: 'Confirmación de reserva' },
  { k: 'entrega', l: 'Recordatorio de entrega' },
  { k: 'devolucion', l: 'Recordatorio de devolución' },
  { k: 'atraso', l: 'Devolución atrasada' },
  { k: 'pago', l: 'Saldo pendiente' }
] as const;
export type TipoAviso = (typeof TIPOS_AVISO)[number]['k'];

export const VARIABLES_MENSAJE = ['cliente', 'vehiculo', 'matricula', 'fecha_entrega', 'fecha_devolucion', 'saldo', 'numero', 'agencia', 'telefono_agencia'];

export const DEFAULT_MENSAJES: Record<TipoAviso, string> = {
  confirmacion: 'Hola {cliente}, te confirmamos tu reserva Nº {numero} del {vehiculo} ({matricula}).\nEntrega: {fecha_entrega}\nDevolución: {fecha_devolucion}\nCualquier consulta, escribinos. ¡Gracias por elegir {agencia}!',
  entrega: 'Hola {cliente}, te recordamos que la entrega del {vehiculo} está prevista para {fecha_entrega}. Recordá traer tu cédula y tu licencia de conducir vigentes. — {agencia}',
  devolucion: 'Hola {cliente}, te recordamos que la devolución del {vehiculo} ({matricula}) es el {fecha_devolucion}. Si necesitás extender el alquiler, avisanos con tiempo. — {agencia}',
  atraso: 'Hola {cliente}, el {vehiculo} ({matricula}) debía devolverse el {fecha_devolucion} y todavía no lo recibimos. Por favor comunicate con nosotros. — {agencia} {telefono_agencia}',
  pago: 'Hola {cliente}, te recordamos que tenés un saldo pendiente de {saldo} por el alquiler Nº {numero} del {vehiculo}. Por favor comunicate con nosotros para coordinar el pago. — {agencia}'
};

export const armarMensaje = (plantilla: string, vars: Record<string, string>) => plantilla.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '').replace(/ +\n/g, '\n').trim();

/** Convierte un teléfono local o internacional al formato que pide WhatsApp (solo dígitos, con código de país). Por defecto Paraguay (595). */
export function waNumero(raw?: string | null, pais = '595'): string {
  const d = (raw || '').replace(/\D/g, ''); if (!d) return '';
  if (d.startsWith(pais)) return d;
  if (d.startsWith('0')) return pais + d.slice(1);
  if (d.length <= 9) return pais + d;
  return d;
}
export const waLink = (tel: string | null | undefined, texto: string, pais?: string) => { const n = waNumero(tel, pais); return n ? `https://wa.me/${n}?text=${encodeURIComponent(texto)}` : ''; };
