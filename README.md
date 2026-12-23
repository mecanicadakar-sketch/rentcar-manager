# RENTCAR MANAGER (multi-agencia)

App web en español para administrar agencias de alquiler de autos: flota, reservas, check-in/out con inspección, contratos PDF, caja, reportes y página pública de reservas. Varias agencias en una misma instalación, con un panel de administrador general.

## Cómo funciona
- **Administrador general**: ingresa con **Google** (`mecanicadakar@gmail.com`). Crea agencias, las habilita/deshabilita (falta de pago) y fija fecha "paga hasta".
- **Agencias**: ingresan con **usuario y contraseña** creados por el administrador general. Cada agencia solo ve sus datos (aislamiento por RLS en la base).
- Agencia deshabilitada o vencida → ve "Cuenta suspendida" y no puede usar la app.
- Cada agencia crea sus propios usuarios (administrador, gerente, empleado, operador) y permisos.
- Página pública por agencia: `https://TU-DOMINIO/reservar/SLUG` (las solicitudes quedan Pendientes).

## Puesta en marcha
1. **Supabase → SQL Editor**: pegá y ejecutá `supabase/schema.sql` (se puede re-ejecutar).
2. **Supabase → Authentication → Providers**: activá **Google** (Client ID/Secret de Google Cloud). En *URL Configuration* poné el dominio de Vercel como Site URL y en Redirect URLs.
3. **Supabase → Authentication → Sign In / Providers**: desactivá el registro público de usuarios ("Allow new users to sign up").
4. **Vercel → Environment Variables**:
   - `VITE_SUPABASE_URL` = `https://fbniuipqwyxxdbicsblx.supabase.co`
   - `VITE_SUPABASE_PUBLISHABLE_KEY` = clave publicable
   - `SUPABASE_SECRET_KEY` = clave secreta (**solo en Vercel; nunca en GitHub ni en chats**)
5. Desplegá. Entrá con Google como `mecanicadakar@gmail.com`, creá la primera agencia y su administrador.

## Notas
- Los usuarios se guardan internamente como `usuario@rentcar-manager.app` (no es un correo real).
- `/api/manage` necesita Vercel (o `vercel dev`); con `npm run dev` solo no funciona crear usuarios.
- Zona horaria America/Asuncion; moneda principal Gs., con USD y tipo de cambio configurable.
- La plantilla de contrato debe ser revisada por un abogado.

## Rastreo GPS (Traccar)
La app lee la ubicación desde un servidor [Traccar](https://www.traccar.org). Se activa **por agencia**, cuando contrata el servicio.

1. **Una sola vez** en Supabase → SQL Editor, ejecutar `supabase/gps.sql` (en instalaciones nuevas ya viene dentro de `schema.sql`).
2. En Traccar, de la agencia: Cuenta → **Token** → generar token.
3. En el panel de administrador general: botón **GPS** de la agencia → dirección del servidor (`https://…`) + token → *Guardar y probar*. El token queda solo en el servidor y nunca se muestra.
4. En cada vehículo (Flota → editar → *Rastreo GPS*): cargar el **IMEI** del aparato. El IMEI es lo que vincula el aparato con el vehículo; el número de chip es solo informativo.
5. Aparece **Mapa GPS** en el menú (mapa OpenStreetMap, botón a Google Maps, velocidad, último reporte y aviso "sin señal" pasadas 6 horas).

Comprar GPS 4G compatibles con Traccar y configurarles la dirección del servidor Traccar (por SMS o con la app del fabricante).

## Recargos, extensiones, avisos y multas
Ejecutar **una vez** en Supabase → SQL Editor el archivo `supabase/mejoras.sql` (en instalaciones nuevas ya viene dentro de `schema.sql`). Hacerlo ANTES de usar estas funciones.

- **Extender / cambiar devolución** (detalle de la reserva): recalcula el precio sumando solo la diferencia de tarifa, deja historial y no permite pisar otra reserva del mismo vehículo.
- **Recargos** (detalle de la reserva): atraso, kilómetros excedidos, combustible faltante, limpieza, multas. El botón *Calcular recargos sugeridos* usa las **políticas de Configuración** y siempre se revisan antes de cobrar. Los recargos se suman al saldo.
- **Multas y siniestros** (menú): registro por vehículo y reserva, con fotos. Se pueden *cargar al cliente*, *descontar de la garantía* o *absorber*. Las multas pendientes aparecen en Alertas.
- **Avisos WhatsApp** (menú): lista de confirmaciones, entregas, devoluciones, atrasos y saldos a avisar. Abre WhatsApp con el mensaje escrito y la persona toca *Enviar* (no es un envío automático). Los textos se editan en Configuración. Los números locales se interpretan como Paraguay (595).
- Los importes se escriben con separador de miles y prefijo `Gs.` / `US$`.

## Compartir la flota disponible con un cliente
En **Flota** → botón **🔗 Compartir flota disponible**: copiás el enlace (`/reservar/<agencia>`) o lo enviás por WhatsApp. Si cargás fechas, el cliente ve solo los autos libres y el total estimado. El cliente envía una solicitud que queda **Pendiente**; la agencia la confirma.

## Cambiar la clave y "olvidé mi clave"
- **Mi cuenta** (menú): cambiar la propia clave, datos de la agencia, moneda y políticas de recargos. **Configuración** queda con mensajes de WhatsApp, página pública y contrato.
- En la pantalla de ingreso: **¿Olvidaste tu clave?** → escribe su usuario y se genera un pedido. El administrador de la agencia lo ve en **Usuarios** (el administrador general, en su panel), elige una clave nueva y se la pasa a la persona.
- Requiere ejecutar `supabase/claves.sql` una vez en el SQL Editor de Supabase.

## Límite de vehículos por agencia (según el plan pagado)
El administrador general fija, en **Editar** (o al crear la agencia), el **límite de vehículos habilitados**; vacío = sin límite. Cuentan los vehículos que no están en estado *Inactivo*. Al llegar al límite la agencia no puede agregar ni reactivar vehículos hasta que se amplíe. Requiere ejecutar `supabase/limites.sql` una vez en el SQL Editor de Supabase.
