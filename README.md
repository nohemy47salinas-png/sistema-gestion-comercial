# Sistema de gestión comercial — Bodega Rivera

Sistema para administrar productos, compras, inventario, pedidos, cobros, cierre de caja, personal, documentos y reportes.

| Parte | Tecnología | Carpeta |
|---|---|---|
| Base de datos y login | PostgreSQL en [Supabase](https://supabase.com) | `supabase/` |
| Backend (API) | [NestJS](https://nestjs.com) | `backend/` |
| Frontend (pantallas) | [Next.js](https://nextjs.org) + Tailwind CSS | `frontend/` |

El diseño de la base de datos (tablas, diagrama, reglas y permisos) está en [docs/diseno_base_de_datos.md](docs/diseno_base_de_datos.md).

## Módulos (según el DFD y los casos de uso)

| Proceso | Pantalla | Quién la usa |
|---|---|---|
| Inicio | Resumen del día: ventas, pedidos por cobrar, existencias bajas, ganancia del mes | Todos (cada rol ve lo suyo) |
| 1 Productos y precios | Catálogo, precio individual y por mayor, categorías, historial de precios | Administradora |
| 2 Compras y proveedores | Facturas de compra con ISV, proveedores e impulsadores. Cada compra suma al inventario | Administradora |
| 3 Inventario | Existencias, conteo físico con diferencias y movimientos (entradas, ventas, ajustes) | Administradora |
| 4 Pedidos y ventas | Punto de venta: busca productos, arma el pedido, aplica precio por mayor y lo envía a caja | Atención al cliente y administradora |
| 5 Cobros y cierre de caja | Apertura con fondo inicial, cobro en efectivo, tarjeta o transferencia, factura SAR de 80 mm (CAI, correlativo y total en letras), anular factura, devoluciones, retiros y gastos de caja, cierre con conteo por billetes y revisión | Caja y administradora |
| 6 Personal y documentos | Crear usuarios de caja y atención al cliente (credenciales), planilla y documentos con vencimiento | Administradora |
| 7 Reportes | Ganancia bruta y neta (ventas sin ISV − costo − planilla − gastos), por cajera y categoría, más vendidos, sin movimiento, cierres, libro de ventas para el contador y bitácora de cambios | Administradora |
| Facturación (CAI) | Datos fiscales de la bodega y rango autorizado por el SAR; avisa cuando el CAI está por vencer | Administradora |

## Cómo ponerlo a funcionar

Necesitas Node.js 22 o más reciente y una cuenta de Supabase.

### 1. Crear la base de datos

1. Entra a Supabase y crea un proyecto nuevo.
2. Abre **SQL Editor** y ejecuta, en orden, el contenido de cada archivo de `supabase/migrations/` (pega y presiona **Run**):
   1. `20261204000000_esquema_inicial.sql`
   2. `20261204000100_seguridad_funciones.sql`
   3. `20261205000000_modulos_completos.sql`
   4. `20261206000000_auditoria_tipos.sql`
   5. `20261206000100_auditoria_correcciones.sql`
   6. `20261207000000_hora_honduras.sql`

   Con la CLI de Supabase también puedes correr `supabase db push`.
3. En **Authentication > Users**, crea tu usuario (correo y contraseña).
4. En **SQL Editor**, regístrate como administradora (cambia el correo y el nombre):

   ```sql
   insert into personal (id, nombre, rol)
   select id, 'Tu nombre', 'administradora' from auth.users where email = 'tu-correo@ejemplo.com';
   ```

5. En **Project Settings > API Keys**, copia la *Project URL*, la clave pública (*anon* o *publishable*) y la clave secreta (*service_role* o *secret*). La secreta solo va en `backend/.env`.

### 2. Backend

```bash
cd backend
cp .env.example .env      # pega la URL, la clave pública y la clave secreta
npm install
npm run start:dev         # queda en http://localhost:3001
```

### 3. Frontend

```bash
cd frontend
cp .env.example .env.local   # pega la URL y la anon key
npm install
npm run dev                  # abre http://localhost:3000
```

Inicia sesión con tu usuario y verás el **Inicio**. Desde **Personal y accesos** creas los usuarios de caja y de atención al cliente.

### 4. Antes de la primera venta

1. **Facturación (CAI)**: llena el RTN, la dirección y el correo de la bodega, y registra el CAI y el rango que te dio el SAR. Sin esto la caja no deja facturar.
2. **Productos**: indica en cada producto si es exento o paga ISV 15 % / 18 %, y su costo (para calcular la ganancia).
3. **Caja**: cada cajera abre su caja con el fondo inicial antes de cobrar, y la cierra al final del día contando el efectivo.

## Publicar en internet, respaldos y seguridad

Sigue [docs/publicar_y_proteger.md](docs/publicar_y_proteger.md): clave secreta nueva, protección de contraseñas, dónde publicar, respaldo diario cifrado y revisión mensual.

## Pruebas

```bash
PGHOST=localhost PGUSER=postgres supabase/tests/correr.sh   # base de datos (necesita PostgreSQL 16)
cd backend && npm test
cd frontend && npm test
```

GitHub corre las tres en cada PR (`.github/workflows/pruebas.yml`).

## Reglas que el sistema hace cumplir

- Nada se borra: las facturas, compras, pagos de planilla y gastos se **anulan** con motivo, y los documentos se **archivan**. Todo cambio queda en la **bitácora**.
- El inventario nunca queda en negativo y solo cambia por compras, ventas, devoluciones, anulaciones y conteos.
- El número de factura sale del rango CAI activo, sin saltos ni repetidos; si el CAI venció o se acabaron los números, la caja no deja facturar.
- La clave secreta de Supabase (`sb_secret_…`) solo va en `backend/.env`. Si alguna vez se compartió, genera una nueva en **Project Settings > API Keys**.

## Roles

- **Administradora**: todo el sistema, incluidas las pantallas de Atención al cliente y de Caja. Crea las credenciales de los demás.
- **Cajera**: cobros y cierre de su caja.
- **Atención al cliente**: pedidos y clientes.

Los permisos se aplican en la base de datos, así que nadie puede saltárselos.
