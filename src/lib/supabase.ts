import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;

export const configured = Boolean(url && key);
export const supabase = createClient(url || 'https://placeholder.supabase.co', key || 'placeholder', {
  auth: { persistSession: true, autoRefreshToken: true }
});

/** Traduce errores comunes de Postgres/Supabase a mensajes claros en español. */
export function errMsg(e: unknown): string {
  const x = e as { code?: string; message?: string; details?: string };
  if (x?.code === '23P01') return 'Ese vehículo ya tiene una reserva confirmada o activa que se superpone con esas fechas.';
  if (x?.code === '23505') {
    const d = `${x.message || ''} ${x.details || ''}`;
    if (d.includes('cedula')) return 'Ya existe un cliente con esa cédula.';
    if (d.includes('matricula')) return 'Ya existe un vehículo con esa matrícula.';
    if (d.includes('codigo')) return 'Ya existe un vehículo con ese ID.';
    if (d.includes('chasis')) return 'Ya existe un vehículo con ese número de chasis.';
    return 'Ya existe un registro con esos datos.';
  }
  if (x?.code === '23503') return 'No se puede eliminar: tiene registros relacionados (reservas, pagos o gastos).';
  if (x?.code === '42501') return 'No tenés permiso para realizar esta acción.';
  if (x?.code === '23514') return 'Hay un dato fuera de rango. Revisá los valores ingresados.';
  return x?.message || 'Ocurrió un error inesperado.';
}
