-- =====================================================================
-- Sistema de gestión comercial — Bodega Rivera
-- Migración 001: esquema inicial para Supabase (PostgreSQL)
-- Cada sección indica el almacén del DFD (D1 a D8) que representa.
-- =====================================================================

-- ---------- Tipos (listas de valores permitidos) ----------
create type rol_usuario      as enum ('administradora', 'cajera', 'atencion_cliente');
create type tipo_proveedor   as enum ('proveedor', 'impulsador');
create type estado_pedido    as enum ('pendiente', 'cobrado', 'cancelado');
create type tipo_precio      as enum ('individual', 'mayor');
create type forma_pago       as enum ('efectivo', 'transferencia', 'tarjeta');
create type tipo_movimiento  as enum ('entrada_compra', 'salida_venta', 'ajuste_conteo');
create type estado_cierre    as enum ('pendiente_revision', 'revisado', 'con_observaciones');

-- =====================================================================
-- D8 Personal (proceso 6.3 / 6.6)
-- Cada persona usa el login de Supabase (auth.users). Aquí guardamos
-- sus datos y su rol, que decide qué puede ver y hacer.
-- =====================================================================
create table personal (
  id             uuid primary key references auth.users(id) on delete cascade,
  nombre         text not null,
  identidad      text unique,                 -- número de identidad
  telefono       text,
  rol            rol_usuario not null,
  salario        numeric(10,2) check (salario >= 0),   -- salario mensual
  activo         boolean not null default true,
  fecha_ingreso  date not null default current_date,
  creado_en      timestamptz not null default now()
);

-- Pagos de planilla (salarios pagados). Se restan en el reporte de ganancia.
create table pagos_planilla (
  id           bigint generated always as identity primary key,
  personal_id  uuid not null references personal(id),
  periodo      text not null,                   -- ej. 2026-12 o 2026-12 Q1
  monto        numeric(12,2) not null check (monto > 0),
  fecha_pago   date not null default current_date,
  nota         text,
  registrado_por uuid references personal(id),
  creado_en    timestamptz not null default now(),
  unique (personal_id, periodo)
);

-- Devuelve el rol del usuario conectado (se usa en los permisos).
create or replace function rol_actual() returns rol_usuario
language sql stable security definer set search_path = public as $$
  select rol from personal where id = auth.uid() and activo
$$;

-- =====================================================================
-- D1 Productos (proceso 1)
-- =====================================================================
create table categorias (
  id      bigint generated always as identity primary key,
  nombre  text not null unique
);

create table productos (
  id                    bigint generated always as identity primary key,
  codigo                text unique,               -- código de barras o interno
  nombre                text not null,
  categoria_id          bigint references categorias(id),
  unidad                text not null default 'unidad',
  precio_individual     numeric(10,2) not null check (precio_individual > 0),
  precio_mayor          numeric(10,2) not null check (precio_mayor > 0),
  cantidad_minima_mayor integer not null default 12 check (cantidad_minima_mayor > 0),
  stock_minimo          integer not null default 0,
  activo                boolean not null default true,
  creado_en             timestamptz not null default now(),
  actualizado_en        timestamptz not null default now()
);
-- Evita duplicados por nombre (sin importar mayúsculas).
create unique index productos_nombre_unico on productos (lower(nombre));

-- Guarda el precio anterior cada vez que cambia (caso 1.2 / 1.3).
create table historial_precios (
  id                 bigint generated always as identity primary key,
  producto_id        bigint not null references productos(id) on delete cascade,
  precio_individual  numeric(10,2) not null,
  precio_mayor       numeric(10,2) not null,
  cambiado_por       uuid references personal(id),
  cambiado_en        timestamptz not null default now()
);

-- =====================================================================
-- D3 Proveedores e impuestos (proceso 2)
-- =====================================================================
create table proveedores (
  id        bigint generated always as identity primary key,
  nombre    text not null,
  tipo      tipo_proveedor not null default 'proveedor',
  rtn       text unique,
  contacto  text,
  telefono  text,
  correo    text,
  direccion text,
  activo    boolean not null default true,
  creado_en timestamptz not null default now()
);

create table impuestos (
  id         bigint generated always as identity primary key,
  nombre     text not null unique,               -- ej. ISV 15%
  porcentaje numeric(5,2) not null check (porcentaje >= 0),
  activo     boolean not null default true
);

-- =====================================================================
-- D2 Compras (proceso 2)
-- =====================================================================
create table compras (
  id              bigint generated always as identity primary key,
  proveedor_id    bigint not null references proveedores(id),
  numero_factura  text not null,
  fecha           date not null default current_date,
  impuesto_id     bigint references impuestos(id),
  subtotal        numeric(12,2) not null default 0,
  impuesto        numeric(12,2) not null default 0,
  total           numeric(12,2) not null default 0,
  registrado_por  uuid references personal(id),
  creado_en       timestamptz not null default now(),
  unique (proveedor_id, numero_factura)          -- no registrar la misma factura dos veces
);

create table compra_detalle (
  id              bigint generated always as identity primary key,
  compra_id       bigint not null references compras(id) on delete cascade,
  producto_id     bigint not null references productos(id),
  cantidad        integer not null check (cantidad > 0),
  costo_unitario  numeric(10,2) not null check (costo_unitario >= 0),
  subtotal        numeric(12,2) generated always as (cantidad * costo_unitario) stored
);

-- =====================================================================
-- D4 Inventario (proceso 3)
-- existencias = cantidad actual por producto
-- movimientos_inventario = de dónde salió cada cambio (compra, venta, conteo)
-- =====================================================================
create table existencias (
  producto_id     bigint primary key references productos(id) on delete cascade,
  cantidad        integer not null default 0,
  actualizado_en  timestamptz not null default now()
);

create table movimientos_inventario (
  id               bigint generated always as identity primary key,
  producto_id      bigint not null references productos(id),
  tipo             tipo_movimiento not null,
  cantidad         integer not null,             -- + entra, - sale
  compra_id        bigint references compras(id),
  pedido_id        bigint,                       -- se enlaza más abajo
  nota             text,
  registrado_por   uuid references personal(id),
  creado_en        timestamptz not null default now()
);

-- =====================================================================
-- D5 Ventas y pedidos (proceso 4)
-- =====================================================================
create table clientes (
  id         bigint generated always as identity primary key,
  nombre     text not null,
  telefono   text,
  rtn        text unique,                       -- para facturar con RTN
  creado_en  timestamptz not null default now()
);

create table pedidos (
  id              bigint generated always as identity primary key,
  numero          bigint generated always as identity (start with 1000) unique,
  cliente_id      bigint references clientes(id),  -- opcional: consumidor final
  cliente_nombre  text,
  estado          estado_pedido not null default 'pendiente',
  total           numeric(12,2) not null default 0,
  atendido_por    uuid references personal(id),
  creado_en       timestamptz not null default now()
);

alter table movimientos_inventario
  add constraint movimientos_pedido_fk foreign key (pedido_id) references pedidos(id);

create table pedido_detalle (
  id               bigint generated always as identity primary key,
  pedido_id        bigint not null references pedidos(id) on delete cascade,
  producto_id      bigint not null references productos(id),
  cantidad         integer not null check (cantidad > 0),
  tipo_precio      tipo_precio not null,
  precio_unitario  numeric(10,2) not null,       -- precio al momento del pedido
  subtotal         numeric(12,2) generated always as (cantidad * precio_unitario) stored
);

-- =====================================================================
-- D6 Caja (proceso 5)
-- =====================================================================
create table cierres_caja (
  id                   bigint generated always as identity primary key,
  fecha                date not null default current_date,
  cajera_id            uuid not null references personal(id),
  total_efectivo       numeric(12,2) not null default 0,
  total_transferencia  numeric(12,2) not null default 0,
  total_tarjeta        numeric(12,2) not null default 0,
  total                numeric(12,2) not null default 0,
  estado               estado_cierre not null default 'pendiente_revision',
  observaciones        text,
  revisado_por         uuid references personal(id),
  revisado_en          timestamptz,
  creado_en            timestamptz not null default now(),
  unique (fecha, cajera_id)
);

create table cobros (
  id              bigint generated always as identity primary key,
  pedido_id       bigint not null unique references pedidos(id),   -- un pedido se cobra una sola vez
  numero_factura  bigint generated always as identity (start with 1) unique,
  total           numeric(12,2) not null,
  monto_recibido  numeric(12,2) not null,
  forma_pago      forma_pago not null,
  referencia      text,                           -- obligatoria si no es efectivo
  cambio          numeric(12,2) generated always as (monto_recibido - total) stored,
  cajera_id       uuid not null references personal(id),
  cierre_id       bigint references cierres_caja(id),
  cobrado_en      timestamptz not null default now(),
  check (monto_recibido >= total),
  check (forma_pago = 'efectivo' or referencia is not null)
);

-- =====================================================================
-- D7 Documentos administrativos (proceso 6.4)
-- El archivo se guarda en Supabase Storage; aquí va su ruta.
-- =====================================================================
create table documentos (
  id                 bigint generated always as identity primary key,
  titulo             text not null,
  tipo               text not null,               -- permiso, contrato, factura, etc.
  descripcion        text,
  archivo_ruta       text,
  fecha_documento    date,
  fecha_vencimiento  date,
  subido_por         uuid references personal(id),
  creado_en          timestamptz not null default now()
);

-- =====================================================================
-- REGLAS AUTOMÁTICAS (triggers)
-- =====================================================================

-- Producto nuevo => crea su fila de existencias en 0.
create or replace function crear_existencia() returns trigger
language plpgsql as $$
begin
  insert into existencias (producto_id) values (new.id);
  return new;
end $$;
create trigger tr_producto_existencia after insert on productos
  for each row execute function crear_existencia();

-- Cambio de precio => guarda el precio anterior en el historial.
create or replace function guardar_historial_precio() returns trigger
language plpgsql as $$
begin
  if new.precio_individual <> old.precio_individual or new.precio_mayor <> old.precio_mayor then
    insert into historial_precios (producto_id, precio_individual, precio_mayor, cambiado_por)
    values (old.id, old.precio_individual, old.precio_mayor, auth.uid());
  end if;
  new.actualizado_en := now();
  return new;
end $$;
create trigger tr_producto_precio before update on productos
  for each row execute function guardar_historial_precio();

-- Cada movimiento de inventario actualiza las existencias.
create or replace function aplicar_movimiento() returns trigger
language plpgsql as $$
begin
  update existencias
     set cantidad = cantidad + new.cantidad, actualizado_en = now()
   where producto_id = new.producto_id;
  return new;
end $$;
create trigger tr_movimiento_existencia after insert on movimientos_inventario
  for each row execute function aplicar_movimiento();

-- Línea de compra => entrada de inventario (proceso 2 -> 3) y recalcula la compra.
create or replace function entrada_por_compra() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_porcentaje numeric := 0;
begin
  insert into movimientos_inventario (producto_id, tipo, cantidad, compra_id, registrado_por)
  values (new.producto_id, 'entrada_compra', new.cantidad, new.compra_id, auth.uid());

  select coalesce(i.porcentaje, 0) into v_porcentaje
    from compras c left join impuestos i on i.id = c.impuesto_id
   where c.id = new.compra_id;

  update compras c set
    subtotal = s.subtotal,
    impuesto = round(s.subtotal * v_porcentaje / 100, 2),
    total    = s.subtotal + round(s.subtotal * v_porcentaje / 100, 2)
  from (select sum(subtotal) subtotal from compra_detalle where compra_id = new.compra_id) s
  where c.id = new.compra_id;
  return new;
end $$;
create trigger tr_compra_detalle after insert on compra_detalle
  for each row execute function entrada_por_compra();

-- Línea de pedido => usa el precio vigente y recalcula el total del pedido.
create or replace function preparar_linea_pedido() returns trigger
language plpgsql as $$
declare p productos%rowtype;
begin
  select * into p from productos where id = new.producto_id and activo;
  if not found then raise exception 'El producto % no existe o está inactivo', new.producto_id; end if;
  if new.cantidad >= p.cantidad_minima_mayor then
    new.tipo_precio := 'mayor';      new.precio_unitario := p.precio_mayor;
  else
    new.tipo_precio := 'individual'; new.precio_unitario := p.precio_individual;
  end if;
  return new;
end $$;
create trigger tr_pedido_detalle_precio before insert on pedido_detalle
  for each row execute function preparar_linea_pedido();

create or replace function total_pedido() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update pedidos set total = (select coalesce(sum(subtotal),0) from pedido_detalle
                               where pedido_id = coalesce(new.pedido_id, old.pedido_id))
   where id = coalesce(new.pedido_id, old.pedido_id);
  return null;
end $$;
create trigger tr_pedido_total after insert or update or delete on pedido_detalle
  for each row execute function total_pedido();

-- Cobro => valida, marca el pedido como cobrado y descuenta inventario (5 -> 3 y 5 -> 4).
-- Regla del DFD: el inventario solo baja cuando la venta se cobra.
create or replace function registrar_cobro() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_pedido pedidos%rowtype;
begin
  select * into v_pedido from pedidos where id = new.pedido_id for update;
  if v_pedido.estado <> 'pendiente' then
    raise exception 'El pedido % ya fue cobrado o está cancelado', v_pedido.numero;
  end if;
  new.total := v_pedido.total;
  if new.monto_recibido < new.total then
    raise exception 'El monto recibido es menor al total (%)', new.total;
  end if;
  return new;
end $$;
create trigger tr_cobro_validar before insert on cobros
  for each row execute function registrar_cobro();

create or replace function despues_de_cobro() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update pedidos set estado = 'cobrado' where id = new.pedido_id;
  insert into movimientos_inventario (producto_id, tipo, cantidad, pedido_id, registrado_por)
  select producto_id, 'salida_venta', -cantidad, new.pedido_id, new.cajera_id
    from pedido_detalle where pedido_id = new.pedido_id;
  return new;
end $$;
create trigger tr_cobro_inventario after insert on cobros
  for each row execute function despues_de_cobro();

-- Cierre de caja => junta los cobros del día de esa cajera y suma por forma de pago.
create or replace function cerrar_caja() returns bigint
language plpgsql security definer set search_path = public as $$
declare v_id bigint;
begin
  if rol_actual() is distinct from 'cajera' then
    raise exception 'Solo una cajera puede cerrar caja';
  end if;
  insert into cierres_caja (cajera_id) values (auth.uid()) returning id into v_id;
  update cobros set cierre_id = v_id
   where cajera_id = auth.uid() and cierre_id is null and cobrado_en::date = current_date;
  update cierres_caja c set
    total_efectivo      = coalesce((select sum(total) from cobros where cierre_id = v_id and forma_pago = 'efectivo'), 0),
    total_transferencia = coalesce((select sum(total) from cobros where cierre_id = v_id and forma_pago = 'transferencia'), 0),
    total_tarjeta       = coalesce((select sum(total) from cobros where cierre_id = v_id and forma_pago = 'tarjeta'), 0),
    total               = coalesce((select sum(total) from cobros where cierre_id = v_id), 0)
  where c.id = v_id;
  return v_id;
end $$;

-- =====================================================================
-- D7 Reportes (proceso 7): vistas de solo lectura
-- =====================================================================
create view reporte_ventas_diarias with (security_invoker = true) as
  select cobrado_en::date as dia, count(*) as ventas, sum(total) as total_vendido
    from cobros group by 1;

create view reporte_compras_diarias with (security_invoker = true) as
  select fecha as dia, count(*) as compras, sum(total) as total_comprado
    from compras group by 1;

-- Ganancia por mes = ventas cobradas - compras - planilla pagada.
create view reporte_ganancia_mensual with (security_invoker = true) as
  with v as (select date_trunc('month', cobrado_en)::date mes, sum(total) t from cobros group by 1),
       c as (select date_trunc('month', fecha)::date mes, sum(total) t from compras group by 1),
       p as (select date_trunc('month', fecha_pago)::date mes, sum(monto) t from pagos_planilla group by 1),
       m as (select mes from v union select mes from c union select mes from p)
  select m.mes,
         coalesce(v.t, 0) as ventas,
         coalesce(c.t, 0) as compras,
         coalesce(p.t, 0) as planilla,
         coalesce(v.t, 0) - coalesce(c.t, 0) - coalesce(p.t, 0) as ganancia
    from m left join v using (mes) left join c using (mes) left join p using (mes);

create view reporte_existencias_bajas with (security_invoker = true) as
  select p.id, p.nombre, e.cantidad, p.stock_minimo
    from productos p join existencias e on e.producto_id = p.id
   where p.activo and e.cantidad <= p.stock_minimo;

-- =====================================================================
-- PERMISOS POR ROL (Row Level Security)
-- A = administradora, C = cajera, AC = atención al cliente
-- =====================================================================
alter table personal               enable row level security;
alter table pagos_planilla         enable row level security;
alter table clientes               enable row level security;
alter table categorias             enable row level security;
alter table productos              enable row level security;
alter table historial_precios      enable row level security;
alter table proveedores            enable row level security;
alter table impuestos              enable row level security;
alter table compras                enable row level security;
alter table compra_detalle         enable row level security;
alter table existencias            enable row level security;
alter table movimientos_inventario enable row level security;
alter table pedidos                enable row level security;
alter table pedido_detalle         enable row level security;
alter table cobros                 enable row level security;
alter table cierres_caja           enable row level security;
alter table documentos             enable row level security;

-- La administradora puede todo en todas las tablas.
do $$
declare t text;
begin
  foreach t in array array['personal','pagos_planilla','clientes','categorias','productos','historial_precios','proveedores',
    'impuestos','compras','compra_detalle','existencias','movimientos_inventario','pedidos',
    'pedido_detalle','cobros','cierres_caja','documentos'] loop
    execute format('create policy admin_todo on %I for all to authenticated
                    using (rol_actual() = ''administradora'')
                    with check (rol_actual() = ''administradora'')', t);
  end loop;
end $$;

-- Cada persona ve sus propios datos.
create policy ver_mis_datos on personal for select to authenticated using (id = auth.uid());

-- Todos los usuarios activos consultan catálogo, precios y existencias.
create policy ver_catalogo   on productos   for select to authenticated using (rol_actual() is not null);
create policy ver_categorias on categorias  for select to authenticated using (rol_actual() is not null);
create policy ver_existencias on existencias for select to authenticated using (rol_actual() is not null);

-- Atención al cliente: crea pedidos y sus líneas; ve pedidos.
create policy ac_crear_pedido on pedidos for insert to authenticated
  with check (rol_actual() = 'atencion_cliente' and atendido_por = auth.uid() and estado = 'pendiente');
create policy ac_c_ver_pedidos on pedidos for select to authenticated
  using (rol_actual() in ('atencion_cliente','cajera'));
create policy ac_crear_lineas on pedido_detalle for insert to authenticated
  with check (rol_actual() = 'atencion_cliente'
              and exists (select 1 from pedidos p where p.id = pedido_id and p.estado = 'pendiente'));
create policy ac_c_ver_lineas on pedido_detalle for select to authenticated
  using (rol_actual() in ('atencion_cliente','cajera'));

-- Atención al cliente y cajera: buscan y registran clientes.
create policy ac_c_ver_clientes on clientes for select to authenticated
  using (rol_actual() in ('atencion_cliente','cajera'));
create policy ac_c_crear_clientes on clientes for insert to authenticated
  with check (rol_actual() in ('atencion_cliente','cajera'));

-- Cajera: registra cobros y ve sus cobros y cierres.
create policy c_crear_cobro on cobros for insert to authenticated
  with check (rol_actual() = 'cajera' and cajera_id = auth.uid());
create policy c_ver_cobros on cobros for select to authenticated
  using (rol_actual() = 'cajera' and cajera_id = auth.uid());
create policy c_ver_cierres on cierres_caja for select to authenticated
  using (rol_actual() = 'cajera' and cajera_id = auth.uid());

-- Solo usuarios con sesión pueden llamar a cerrar_caja().
revoke execute on function cerrar_caja() from public, anon;
