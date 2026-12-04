# Sistema de gestión comercial — Bodega Rivera

Sistema para administrar productos, compras, inventario, pedidos, cobros, cierre de caja, personal, documentos y reportes.

| Parte | Tecnología | Carpeta |
|---|---|---|
| Base de datos y login | PostgreSQL en [Supabase](https://supabase.com) | `supabase/` |
| Backend (API) | [NestJS](https://nestjs.com) | `backend/` |
| Frontend (pantallas) | [Next.js](https://nextjs.org) + Tailwind CSS | `frontend/` |

El diseño de la base de datos (tablas, diagrama, reglas y permisos) está en [docs/diseno_base_de_datos.md](docs/diseno_base_de_datos.md).

## Cómo ponerlo a funcionar

Necesitas Node.js 22 o más reciente y una cuenta de Supabase.

### 1. Crear la base de datos

1. Entra a Supabase y crea un proyecto nuevo.
2. Abre **SQL Editor**, pega el contenido de `supabase/migrations/20261204000000_esquema_inicial.sql` y presiona **Run**.
3. En **Authentication > Users**, crea tu usuario (correo y contraseña).
4. En **SQL Editor**, regístrate como administradora (cambia el correo y el nombre):

   ```sql
   insert into personal (id, nombre, rol)
   select id, 'Tu nombre', 'administradora' from auth.users where email = 'tu-correo@ejemplo.com';
   ```

5. En **Project Settings > API**, copia la *Project URL* y la *anon public key*.

### 2. Backend

```bash
cd backend
cp .env.example .env      # pega la URL y la anon key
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

Inicia sesión con tu usuario y verás la pantalla de **Productos y precios**.

## Roles

- **Administradora**: todo el sistema.
- **Cajera**: cobros y cierre de su caja.
- **Atención al cliente**: pedidos y clientes.

Los permisos se aplican en la base de datos, así que nadie puede saltárselos.
