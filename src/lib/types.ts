export type Rol = 'administrador' | 'gerente' | 'empleado' | 'operador';
export type Moneda = 'PYG' | 'USD';
export type EstadoReserva = 'Pendiente' | 'Confirmada' | 'Activa' | 'Finalizada' | 'Cancelada';
export type TipoReserva = 'alquiler' | 'bloqueo' | 'mantenimiento';

export interface Agency { id: string; nombre: string; slug: string; activa: boolean; vence: string | null; contacto: string | null; nota: string | null; max_vehiculos: number | null; created_at: string }
export interface AgencyResumen { agency_id: string; vehiculos: number; clientes: number; reservas: number; usuarios: number; ultima_actividad: string | null; vehiculos_habilitados: number }
export interface Profile { id: string; agency_id: string; usuario: string; email: string | null; nombre: string | null; rol: Rol; activo: boolean; created_at: string }
export interface Permission { agency_id?: string; rol: Rol; modulo: string; ver: boolean; editar: boolean }
export interface Agencia { nombre?: string; ruc?: string; telefono?: string; whatsapp?: string; email?: string; direccion?: string; ciudad?: string; representante?: string }
export interface Politicas { km_incluidos_dia?: number; precio_km_extra?: number; tolerancia_min?: number; atraso_modo?: 'hora' | 'dia'; limpieza_monto?: number; combustible_cuarto?: number; dias_aviso_seguro?: number }
export interface Settings { id: number; agencia: Agencia; tipo_cambio: number; contrato_plantilla: string | null; politicas: Politicas; mensajes: Record<string, string> }
export type TipoRecargo = 'Atraso' | 'Kilometraje' | 'Combustible' | 'Limpieza' | 'Multa' | 'Siniestro' | 'Otro';
export const TIPOS_RECARGO: TipoRecargo[] = ['Atraso', 'Kilometraje', 'Combustible', 'Limpieza', 'Multa', 'Siniestro', 'Otro'];
export interface Recargo { id: string; tipo: TipoRecargo; descripcion: string; monto: number; fecha: string; incident_id?: string }
export interface Cambio { fecha: string; tipo: string; fin_anterior: string; fin_nuevo: string; precio_anterior: number; precio_nuevo: number; nota?: string }
export type EstadoIncidente = 'Pendiente' | 'Cargado al cliente' | 'Descontado de garantía' | 'Absorbido por la agencia' | 'Cerrado';
export const ESTADOS_INCIDENTE: EstadoIncidente[] = ['Pendiente', 'Cargado al cliente', 'Descontado de garantía', 'Absorbido por la agencia', 'Cerrado'];
export interface Incident { id: string; vehicle_id: string; reservation_id: string | null; client_id: string | null; tipo: 'multa' | 'siniestro' | 'otro'; fecha: string; descripcion: string | null; lugar: string | null; monto: number; moneda: Moneda; estado: EstadoIncidente; fotos: string[]; created_at: string }

export interface Vehicle {
  id: string; codigo: string; marca: string; modelo: string; anio: number | null; matricula: string; color: string | null;
  chasis: string | null; motor: string | null; combustible: string | null; transmision: string | null; km: number; pasajeros: number | null;
  categoria: string | null; precio_dia: number; precio_semana: number | null; precio_mes: number | null; seguro_cia: string | null;
  seguro_vence: string | null; hab_vence: string | null; mant_cada_km: number | null; ult_mant_km: number | null;
  estado: 'Disponible' | 'En taller' | 'Inactivo'; fotos: string[]; created_at: string;
  gps_imei: string | null; gps_sim: string | null; gps_operadora: string | null;
}
export interface Client {
  id: string; nombre: string; cedula: string; licencia: string | null; lic_vence: string | null; telefono: string | null; whatsapp: string | null;
  email: string | null; direccion: string | null; docs: string[]; obs: string | null; created_at: string;
}
export interface Damage { id: string; x: number; y: number; vista: 'top'; tipo: string; nota: string; nuevo?: boolean }
export interface Inspection {
  fecha: string; km: number; combustible: string; exterior: string; interior: string; danos: Damage[]; fotos: string[]; obs: string;
  firma: string | null; multas?: number; multas_desc?: string;
}
export interface Reservation {
  id: string; numero: number; vehicle_id: string; client_id: string | null; tipo: TipoReserva; estado: EstadoReserva; inicio: string; fin: string;
  moneda: Moneda; precio_total: number; garantia_prevista: number; obs: string | null; origen: string;
  solicitante: { nombre?: string; cedula?: string; telefono?: string; email?: string } | null;
  checkout: Inspection | null; checkin: Inspection | null; created_at: string;
  recargos: Recargo[]; historial: Cambio[]; avisos: Record<string, string>;
}
export type TipoPago = 'Seña' | 'Pago' | 'Garantía' | 'Devolución de garantía' | 'Gasto adicional';
export interface Payment { id: string; reservation_id: string; tipo: TipoPago; monto: number; moneda: Moneda; metodo: string; fecha: string; nota: string | null; created_at: string }
export interface Expense { id: string; vehicle_id: string; categoria: string; fecha: string; km: number | null; descripcion: string | null; repuestos: number; mano_obra: number; moneda: Moneda; created_at: string }
export interface AuditRow { id: number; at: string; agency_id: string | null; user_email: string | null; tabla: string; accion: string; registro_id: string | null }

export const MODULOS: { k: string; l: string }[] = [
  { k: 'dashboard', l: 'Panel' }, { k: 'flota', l: 'Flota' }, { k: 'reservas', l: 'Reservas' }, { k: 'inspecciones', l: 'Check-in / Check-out' },
  { k: 'clientes', l: 'Clientes' }, { k: 'caja', l: 'Caja y pagos' }, { k: 'mantenimiento', l: 'Mantenimiento' }, { k: 'reportes', l: 'Reportes' },
  { k: 'usuarios', l: 'Usuarios y auditoría' }, { k: 'configuracion', l: 'Configuración' }
];
