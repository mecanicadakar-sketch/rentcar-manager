/**
 * Funciones del servidor (Vercel). Necesitan la clave SECRETA de Supabase, que solo vive en
 * las variables de entorno de Vercel (SUPABASE_SECRET_KEY). Nunca se envía al navegador.
 *
 * Acciones (POST /api/manage  { action, ... }):
 *   crear_agencia   (solo administrador general)  -> crea la agencia y su usuario administrador
 *   crear_usuario   (administrador general o administrador de la agencia)
 *   cambiar_password
 *   eliminar_usuario
 */
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { createClient } from '@supabase/supabase-js';
import { leerTraccar, limpiarUrl } from './_traccar.js';

const DOMAIN = 'rentcar-manager.app';
const ROLES = ['administrador', 'gerente', 'empleado', 'operador'];
const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '';
const secret = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '';

const bad = (res: VercelResponse, code: number, error: string) => res.status(code).json({ error });
const okUser = (u: string) => /^[a-z0-9][a-z0-9._-]{2,39}$/.test(u);

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') return bad(res, 405, 'Método no permitido');
  if (!url || !secret) return bad(res, 500, 'Falta configurar SUPABASE_SECRET_KEY en Vercel.');
  const admin = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });

  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  const { data: au } = await admin.auth.getUser(token);
  const caller = au?.user;
  if (!caller) return bad(res, 401, 'Sesión no válida. Volvé a iniciar sesión.');

  const { data: sa, error: saErr } = await admin.from('super_admins').select('email').eq('email', (caller.email || '').toLowerCase()).maybeSingle();
  if (saErr) return bad(res, 500, 'La clave SUPABASE_SECRET_KEY de Vercel no es válida o no tiene acceso (' + saErr.message + '). Revisala y hacé Redeploy.');
  const providers: string[] = (caller.app_metadata?.providers as string[]) || [];
  const isSuper = !!sa && providers.includes('google');
  let callerAgency: string | null = null; let callerAdmin = false; let callerRol = '';
  if (!isSuper) {
    const { data: p } = await admin.from('profiles').select('agency_id, rol, activo').eq('id', caller.id).maybeSingle();
    if (p?.activo) {
      const { data: ag } = await admin.from('agencies').select('id, activa, vence').eq('id', p.agency_id).maybeSingle();
      const vigente = ag && ag.activa && (!ag.vence || ag.vence >= new Date().toISOString().slice(0, 10));
      if (vigente) { callerAgency = p.agency_id; callerRol = p.rol; callerAdmin = p.rol === 'administrador'; }
    }
  }
  if (!isSuper && !callerAgency) return bad(res, 403, 'No tenés permiso para esta acción.');

  const b = (req.body || {}) as Record<string, string>;
  try {
    if (['crear_usuario', 'cambiar_password', 'eliminar_usuario'].includes(b.action) && !isSuper && !callerAdmin) return bad(res, 403, 'No tenés permiso para esta acción.');

    if (b.action === 'gps_estado') {
      if (!isSuper) return bad(res, 403, 'Solo el administrador general.');
      const { data: c } = await admin.from('gps_config').select('url, activo').eq('agency_id', b.agency_id).maybeSingle();
      return res.json({ configurado: !!c, url: c?.url || '', activo: c?.activo ?? false });
    }

    if (b.action === 'gps_guardar') {
      if (!isSuper) return bad(res, 403, 'Solo el administrador general.');
      if (!b.agency_id) return bad(res, 400, 'Falta la agencia.');
      if (b.quitar) { await admin.from('gps_config').delete().eq('agency_id', b.agency_id); return res.json({ ok: true, quitado: true }); }
      const u = limpiarUrl(b.url || '');
      if (!/^https?:\/\/[^\s/]+/i.test(u)) return bad(res, 400, 'La dirección del servidor debe empezar con https:// (o http://).');
      const { data: prev } = await admin.from('gps_config').select('token').eq('agency_id', b.agency_id).maybeSingle();
      const nuevo = (b.token || '').replace(/^\s*bearer\s+/i, '').replace(/[\s"']+/g, '');
      if (nuevo && nuevo.length < 40) return bad(res, 400, 'Eso no parece un token de Traccar: son textos largos (más de 100 caracteres). Revisá que no hayas pegado la clave de tu cuenta. Se genera en Traccar → Ajustes → Preferencias → Token.');
      const token = nuevo || prev?.token || '';
      if (!token) return bad(res, 400, 'Falta el token de Traccar.');
      const { error } = await admin.from('gps_config').upsert({ agency_id: b.agency_id, url: u, token, activo: b.activo !== 'false' && (b.activo as unknown) !== false, updated_at: new Date().toISOString() });
      if (error) return bad(res, 400, error.message);
      try { const r = await leerTraccar(u, token); return res.json({ ok: true, prueba: { ok: true, dispositivos: r.dispositivos } }); }
      catch (e) { return res.json({ ok: true, prueba: { ok: false, mensaje: (e as Error).message } }); }
    }

    if (b.action === 'gps_posiciones') {
      const agency = isSuper ? b.agency_id : callerAgency;
      if (!agency) return bad(res, 400, 'Falta la agencia.');
      if (!isSuper && callerRol !== 'administrador') {
        const { data: perm } = await admin.from('role_permissions').select('ver').eq('agency_id', agency).eq('rol', callerRol).eq('modulo', 'flota').maybeSingle();
        if (!perm?.ver) return bad(res, 403, 'No tenés permiso para esta acción.');
      }
      const { data: c } = await admin.from('gps_config').select('url, token, activo').eq('agency_id', agency).maybeSingle();
      if (!c || !c.activo) return res.json({ configurado: false, posiciones: [] });
      const { data: vs } = await admin.from('vehicles').select('id, gps_imei').eq('agency_id', agency).not('gps_imei', 'is', null);
      const porImei = new Map((vs || []).map(v => [v.gps_imei as string, v.id as string]));
      if (!porImei.size) return res.json({ configurado: true, posiciones: [] });
      try {
        const r = await leerTraccar(c.url, c.token, new Set(porImei.keys()));
        return res.json({ configurado: true, posiciones: r.posiciones.map(p => ({ ...p, vehicle_id: porImei.get(p.imei) })) });
      } catch (e) { return res.json({ configurado: true, error: (e as Error).message, posiciones: [] }); }
    }

    if (b.action === 'crear_agencia') {
      if (!isSuper) return bad(res, 403, 'Solo el administrador general puede crear agencias.');
      const usuario = (b.usuario || '').trim().toLowerCase(); const slug = (b.slug || '').trim().toLowerCase();
      if (!b.nombre?.trim()) return bad(res, 400, 'Falta el nombre de la agencia.');
      if (!/^[a-z0-9][a-z0-9-]{1,38}$/.test(slug)) return bad(res, 400, 'El identificador (slug) solo admite letras minúsculas, números y guiones.');
      if (!okUser(usuario)) return bad(res, 400, 'El usuario debe tener 3 a 40 caracteres: letras minúsculas, números, punto, guion.');
      if (!b.password || b.password.length < 8) return bad(res, 400, 'La contraseña debe tener al menos 8 caracteres.');
      const { data: ag, error: e1 } = await admin.from('agencies').insert({ nombre: b.nombre.trim(), slug, contacto: b.contacto || null, vence: b.vence || null, activa: true, max_vehiculos: b.max_vehiculos !== undefined && b.max_vehiculos !== '' && Number(b.max_vehiculos) >= 0 ? Math.floor(Number(b.max_vehiculos)) : null }).select().single();
      if (e1) return bad(res, 400, e1.code === '23505' ? 'Ya existe una agencia con ese identificador.' : e1.message);
      const { data: nu, error: e2 } = await admin.auth.admin.createUser({ email: `${usuario}@${DOMAIN}`, password: b.password, email_confirm: true, user_metadata: { nombre: b.nombre_admin || usuario } });
      if (e2 || !nu.user) { await admin.from('agencies').delete().eq('id', ag.id); return bad(res, 400, /already|registered/i.test(e2?.message || '') ? 'Ese usuario ya existe. Elegí otro.' : e2?.message || 'No se pudo crear el usuario.'); }
      const { error: e3 } = await admin.from('profiles').insert({ id: nu.user.id, agency_id: ag.id, usuario, email: `${usuario}@${DOMAIN}`, nombre: b.nombre_admin || usuario, rol: 'administrador', activo: true });
      if (e3) { await admin.auth.admin.deleteUser(nu.user.id); await admin.from('agencies').delete().eq('id', ag.id); return bad(res, 400, e3.message); }
      return res.json({ ok: true, agency_id: ag.id });
    }

    if (b.action === 'crear_usuario') {
      const agency = isSuper ? b.agency_id : callerAgency;
      const usuario = (b.usuario || '').trim().toLowerCase();
      if (!agency) return bad(res, 400, 'Falta la agencia.');
      if (!okUser(usuario)) return bad(res, 400, 'El usuario debe tener 3 a 40 caracteres: letras minúsculas, números, punto, guion.');
      if (!b.password || b.password.length < 8) return bad(res, 400, 'La contraseña debe tener al menos 8 caracteres.');
      if (!ROLES.includes(b.rol)) return bad(res, 400, 'Rol no válido.');
      const { data: nu, error } = await admin.auth.admin.createUser({ email: `${usuario}@${DOMAIN}`, password: b.password, email_confirm: true, user_metadata: { nombre: b.nombre || usuario } });
      if (error || !nu.user) return bad(res, 400, /already|registered/i.test(error?.message || '') ? 'Ese usuario ya existe. Elegí otro.' : error?.message || 'No se pudo crear el usuario.');
      const { error: e3 } = await admin.from('profiles').insert({ id: nu.user.id, agency_id: agency, usuario, email: `${usuario}@${DOMAIN}`, nombre: b.nombre || usuario, rol: b.rol, activo: true });
      if (e3) { await admin.auth.admin.deleteUser(nu.user.id); return bad(res, 400, e3.message); }
      return res.json({ ok: true });
    }

    if (b.action === 'cambiar_password' || b.action === 'eliminar_usuario') {
      const { data: target } = await admin.from('profiles').select('id, agency_id').eq('id', b.user_id).maybeSingle();
      if (!target) return bad(res, 404, 'Usuario no encontrado.');
      if (!isSuper && target.agency_id !== callerAgency) return bad(res, 403, 'Ese usuario no es de tu agencia.');
      if (b.action === 'cambiar_password') {
        if (!b.password || b.password.length < 8) return bad(res, 400, 'La contraseña debe tener al menos 8 caracteres.');
        const { error } = await admin.auth.admin.updateUserById(target.id, { password: b.password });
        if (error) return bad(res, 400, error.message);
        return res.json({ ok: true });
      }
      if (target.id === caller.id) return bad(res, 400, 'No podés eliminar tu propio usuario.');
      const { error } = await admin.auth.admin.deleteUser(target.id);
      if (error) return bad(res, 400, error.message);
      return res.json({ ok: true });
    }
    return bad(res, 400, 'Acción desconocida.');
  } catch (e) {
    return bad(res, 500, (e as Error).message || 'Error del servidor.');
  }
}
