# Publicar el sistema y protegerlo

Esta guía es para dejar el sistema funcionando en internet (con candado https), con respaldos y con las cuentas protegidas.
Los precios cambian: revísalos en la página de cada servicio antes de contratar.

## 1. Antes de publicar (obligatorio)

1. **Cambia la clave secreta de Supabase.** En Supabase > Project Settings > API Keys, crea una nueva clave secreta (`sb_secret_…`), ponla en el backend y desactiva la anterior. La clave vieja se compartió por chat, así que hay que considerarla expuesta.
2. **Aplica todas las migraciones** de `supabase/migrations/` (en orden). Revisa en Supabase > Database > Migrations que estén todas. La `20261207000000_hora_honduras.sql` hace que los reportes usen la hora de Honduras.
3. **Protege las cuentas** en Supabase > Authentication:
   - *Policies / Passwords*: largo mínimo **10**, que pida letras y números, y activa **Leaked password protection** (rechaza contraseñas filtradas). Esta opción necesita el plan Pro.
   - *Sign In / Providers > Email*: desactiva **Allow new users to sign up** (solo la administradora crea usuarios desde el sistema).
   - *Multi-Factor*: activa TOTP y configúralo al menos para la cuenta de la administradora.
   - *URL Configuration*: pon la dirección pública del sistema en **Site URL**.

## 2. Dónde publicarlo

| Parte | Recomendado | Por qué |
|---|---|---|
| Frontend (pantallas) | Vercel | Hecho para Next.js. El plan gratis (Hobby) es solo para uso **no comercial**; para la bodega usa el plan Pro, o publica el frontend en Render. |
| Backend (API) | Render, servicio *Starter* | El plan gratis se apaga a los 15 minutos sin uso y tarda en despertar: la caja se quedaría esperando. El plan Starter queda siempre encendido. |
| Base de datos | Supabase | Ya está ahí. El plan Pro incluye respaldo diario y protección de contraseñas filtradas. |

### Backend en Render
La forma más fácil es con el archivo `render.yaml` que ya está en el repositorio:
1. Render > **New** > **Blueprint** > elige este repositorio > **Connect**.
2. Render pide cuatro valores: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (la **nueva** clave secreta) y `FRONTEND_URL` (la dirección del frontend; si aún no la tienes pon `http://localhost:3000` y cámbiala después).
3. Presiona **Deploy Blueprint**. `NODE_ENV=production`, los comandos y el *health check* ya vienen puestos.

Si prefieres crearlo a mano (New > Web Service): *Root directory* `backend`, Build `npm ci --include=dev && npm run build`, Start `npm run start:prod`, *Health check path* `/`, y las mismas variables más `NODE_ENV=production`. Ojo: con solo `npm ci` la compilación falla, porque con `NODE_ENV=production` no se instalan las herramientas de compilación.

`render.yaml` usa el plan **free** para empezar. Para uso real en la bodega cambia el servicio a **Starter** en Render > Settings > Instance Type.

### Frontend en Vercel
1. Importa el repositorio. *Root directory*: `frontend`.
2. Variables: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` y `NEXT_PUBLIC_API_URL=https://tu-backend.onrender.com`.
3. Si tienes dominio propio (por ejemplo `sistema.bodegarivera.hn`), agrégalo en Vercel > Domains; el candado https es automático. Después agrega ese dominio también en `FRONTEND_URL` del backend (separado por coma).
4. Si cambias una variable `NEXT_PUBLIC_…`, vuelve a publicar (Deployments > ⋯ > Redeploy): se graban al compilar.

## 3. Lo que el backend ya hace para protegerse
- Cabeceras de seguridad (helmet) y sin la cabecera `x-powered-by`.
- Límite de **300 solicitudes por minuto** por equipo (frena abusos; la caja normal usa muy pocas).
- Solicitudes de máximo 200 KB.
- En producción solo acepta pedidos desde la dirección del frontend (CORS), no desde cualquier equipo de la red.
- Todas las reglas de dinero e inventario se validan dentro de la base de datos, aunque alguien llame la API directamente.
- El **costo** de los productos y de cada venta solo lo ve la administradora, también si alguien consulta la base directamente con su sesión (permisos por columna, migración `20261208000000_seguridad_costos.sql`). En migraciones nuevas no uses `grant select on all tables`: daría otra vez acceso a esas columnas.
- Los archivos de documentos aceptan máximo 10 MB y solo PDF, imágenes, Word y Excel.
- Las pantallas envían cabeceras de seguridad: no se pueden meter dentro de otra página (evita engaños de clic).

## 4. Respaldos
- **Supabase Pro**: respaldo diario automático (7 días). Es la opción más simple.
- **Respaldo propio (gratis)**: el workflow `.github/workflows/respaldo.yml` copia la base cada día a las 3 a. m., la cifra y la guarda 30 días en GitHub. Para activarlo, en GitHub > Settings > Secrets and variables > Actions agrega:
  - `SUPABASE_DB_URL`: en Supabase > **Connect** > *Session pooler* (con tu contraseña de la base).
  - `RESPALDO_CLAVE`: una contraseña larga, guardada en un lugar seguro. Sin ella no se puede abrir el respaldo.
- Para restaurar un respaldo: descárgalo de GitHub > Actions, descífralo con `gpg -d archivo.dump.gpg > respaldo.dump` y cárgalo con `pg_restore`. Pide ayuda para este paso; es delicado.
- Prueba restaurar un respaldo en un proyecto de prueba al menos una vez, para saber que funciona.

## 5. Revisión mensual (10 minutos)
- Supabase > Advisors: que no haya avisos rojos de seguridad.
- Facturación (CAI): días y facturas que le quedan al rango.
- Personal: desactivar a quien ya no trabaja en la bodega.
- GitHub > Actions: que el respaldo diario esté en verde.
