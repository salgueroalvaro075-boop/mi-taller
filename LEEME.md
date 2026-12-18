# Taller de Camiones — Guía de instalación (sin tecnicismos)

Necesita: una cuenta en **Supabase**, una en **GitHub** y una en **Vercel** (las tres tienen plan gratuito).

## PARTE 1 — Supabase (base de datos)

1. Entre a https://supabase.com → **New project**. Anote la contraseña de la base de datos y espere a que termine de crearse.
2. Menú izquierdo **SQL Editor** → **New query**. Abra el archivo `supabase/01_schema.sql`, copie TODO, péguelo y presione **Run**. Debe decir *Success*.
3. Menú **Authentication → Users → Add user → Create new user**. Escriba SU correo y SU contraseña y marque **Auto Confirm User**. Presione Create.
4. Vuelva a **SQL Editor → New query**. Abra `supabase/02_administrador.sql`, cambie `CAMBIE_ESTE_CORREO@ejemplo.com` por su correo (el mismo del paso 3), péguelo y **Run**. Abajo debe aparecer su correo con rol `principal` y `is_active = true`.
5. Menú **Authentication → Sign In / Providers → Email**: **desactive "Confirm email"** (así los usuarios que cree desde el sistema pueden entrar de inmediato). **NO desactive** "Allow new users to sign up" (el sistema lo necesita para crear usuarios; las cuentas no autorizadas quedan sin acceso).
6. Menú **Project Settings → API**: copie la **Project URL** y la clave **anon / publishable**. Las necesitará en la Parte 2.

**Buckets:** este sistema NO guarda imágenes ni archivos, así que NO necesita crear ningún bucket.

## PARTE 2 — GitHub y Vercel

1. Cree un repositorio en GitHub y suba TODO el contenido de esta carpeta (en GitHub: *Add file → Upload files*).
2. En https://vercel.com → **Add New → Project** → importe ese repositorio. Vercel detecta Vite solo.
3. Antes de presionar Deploy abra **Environment Variables**. Copie `.env.example` a un archivo llamado `.env`, escriba su URL y su clave, y use el botón **Import .env** de Vercel (o pegue el contenido). Quedan estas dos variables:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
4. Presione **Deploy**. Cuando termine, abra la dirección que le da Vercel e ingrese con su correo y contraseña.

> Si agrega o cambia variables después, vaya a *Deployments → ⋯ → Redeploy*.

## Instalar en celular / computadora
Abra la dirección en Chrome (Android/PC) o Safari (iPhone) → *Instalar aplicación* / *Agregar a pantalla de inicio*. En el sistema también hay un botón en **Ajustes**.

## Uso rápido
- **Clientes → Camiones → Órdenes**: registre primero el cliente, luego su camión y después la orden con sus trabajos y precios.
- **Orden**: cambie el estado, agregue avances/observaciones, llene el informe final y registre pagos (parciales o completos).
- **Usuarios** (solo principal): cree administradores adicionales, desactívelos o actívelos.
- **Sin Internet**: puede seguir trabajando; verá "⏳ pendiente" en lo no sincronizado. Al volver la conexión se sube solo. Si algo falla, aparece en **Ajustes → Operaciones con problemas**.
- **Anular un pago** (solo principal, con Internet): dentro de la orden, botón *Anular*; queda registrado el motivo.
- Antes de **Salir** debe haberse sincronizado todo, para no perder datos.

## Lista de verificación recomendada (en la dirección de Vercel)
Ingreso · crear cliente/camión/orden · pago parcial y completo · crear 2.º administrador y entrar con él · desactivarlo · reportes · instalar PWA · modo avión: crear cliente y registrar avance, luego volver el Internet y revisar que se sincroniza · probar desde 2 dispositivos.

## Actualización: órdenes cerradas, alta rápida y PDF
- Instalación nueva: ejecute en SQL Editor, en orden, `01_schema.sql`, `02_administrador.sql` y `03_orden_cerrada.sql`.
- Si ya tenía el sistema: ejecute solo `supabase/03_orden_cerrada.sql` y suba los archivos nuevos a GitHub.
