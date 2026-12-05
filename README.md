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
| 5 Cobros y cierre de caja | Cobro en efectivo, tarjeta o transferencia, factura para imprimir, cierre con contado contra esperado y revisión | Caja y administradora |
| 6 Personal y documentos | Crear usuarios de caja y atención al cliente (credenciales), planilla y documentos con vencimiento | Administradora |
| 7 Reportes | Ventas, compras, planilla, ganancia, más vendidos, cierres y existencias bajas por período; exportar a Excel | Administradora |

## Cómo ponerlo a funcionar

Necesitas Node.js 22 o más reciente y una cuenta de Supabase.

### 1. Crear la base de datos

1. Entra a Supabase y crea un proyecto nuevo.
2. Abre **SQL Editor** y ejecuta, en orden, el contenido de cada archivo de `supabase/migrations/` (pega y presiona **Run**):
   1. `20261204000000_esquema_inicial.sql`
   2. `20261204000100_seguridad_funciones.sql`
   3. `20261205000000_modulos_completos.sql`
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

## Roles

- **Administradora**: todo el sistema, incluidas las pantallas de Atención al cliente y de Caja. Crea las credenciales de los demás.
- **Cajera**: cobros y cierre de su caja.
- **Atención al cliente**: pedidos y clientes.

Los permisos se aplican en la base de datos, así que nadie puede saltárselos.
