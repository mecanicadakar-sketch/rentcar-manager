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
