-- =====================================================================
-- Migración 005: correcciones de la auditoría
--   * Factura según el Régimen de Facturación del SAR (CAI, rango, correlativo, ISV 15/18)
--   * Impuesto por producto, descuentos (precio por mayor y ofertas) y costo promedio
--   * Las ventas no se borran: anulación de facturas y devoluciones con motivo
--   * Inventario nunca negativo (se revisa otra vez al cobrar)
--   * Caja con apertura, fondo inicial, retiros/gastos y conteo obligatorio
--   * Ganancia correcta: ventas sin ISV − costo de lo vendido − planilla − gastos
--   * Permisos: las ventas, cobros, cierres e inventario solo cambian por funciones
--     que validan todo; nadie (ni la administradora) puede borrarlos
--   * Bitácora de cambios
--   * Permisos más rápidos (asesores de Supabase) e índices
-- =====================================================================

-- ---------------------------------------------------------------------
-- 0. Esquema privado (no se expone en la API) y funciones de apoyo
-- ---------------------------------------------------------------------
create schema if not exists privado;
grant usage on schema privado to authenticated;

create or replace function privado.rol_actual() returns rol_usuario
language sql stable security definer set search_path = public as $$
  select rol from public.personal where id = (select auth.uid()) and activo
$$;
revoke execute on function privado.rol_actual() from public, anon;
grant execute on function privado.rol_actual() to authenticated;

-- Lanza un error si el usuario conectado no tiene uno de los roles indicados.
create or replace function privado.exigir_rol(variadic p_roles rol_usuario[]) returns rol_usuario
language plpgsql stable security definer set search_path = public as $$
declare v rol_usuario := privado.rol_actual();
begin
  if v is null then raise exception 'Tu usuario no está activo en el sistema'; end if;
  if not (v = any (p_roles)) then raise exception 'Tu rol no tiene permiso para hacer esto'; end if;
  return v;
end $$;
revoke execute on function privado.exigir_rol(rol_usuario[]) from public, anon;
grant execute on function privado.exigir_rol(rol_usuario[]) to authenticated;

-- Tasa del ISV según el tipo de impuesto del producto.
create or replace function privado.tasa_isv(p tipo_impuesto) returns numeric
language sql immutable set search_path = public as $$
  select case p::text when 'gravado_15' then 0.15 when 'gravado_18' then 0.18 else 0 end
$$;
grant execute on function privado.tasa_isv(tipo_impuesto) to authenticated;

-- Quita todos los permisos (policies) anteriores: se vuelven a crear abajo, más simples y rápidos.
do $$
declare r record;
begin
  for r in select policyname, tablename from pg_policies where schemaname = 'public' loop
    execute format('drop policy %I on public.%I', r.policyname, r.tablename);
  end loop;
end $$;
drop policy if exists documentos_admin_todo on storage.objects;

-- Triggers y funciones que se reemplazan
drop trigger if exists tr_cobro_validar on cobros;
drop trigger if exists tr_cobro_inventario on cobros;
drop function if exists registrar_cobro();
drop function if exists despues_de_cobro();
drop function if exists cerrar_caja(numeric, numeric, numeric, numeric, text);
drop function if exists crear_pedido(bigint, text, jsonb);
drop function if exists registrar_compra(bigint, text, date, bigint, jsonb);
drop function if exists registrar_conteo(jsonb, text);
drop function if exists reporte_periodo(date, date);
drop view if exists reporte_ganancia_mensual;
drop view if exists reporte_ventas_diarias;
drop view if exists reporte_compras_diarias;

-- ---------------------------------------------------------------------
-- 1. Validación de formatos (RTN 14 dígitos, identidad 13, teléfono 8+)
-- ---------------------------------------------------------------------
create or replace function privado.telefono_valido(t text) returns boolean
language sql immutable as $$ select t is null or length(regexp_replace(t, '\D', '', 'g')) between 8 and 15 $$;

alter table clientes    add constraint clientes_rtn_formato    check (rtn is null or rtn ~ '^\d{14}$'),
                        add constraint clientes_telefono_formato check (privado.telefono_valido(telefono));
alter table proveedores add constraint proveedores_rtn_formato check (rtn is null or rtn ~ '^\d{14}$'),
                        add constraint proveedores_telefono_formato check (privado.telefono_valido(telefono));
alter table personal    add constraint personal_identidad_formato check (identidad is null or identidad ~ '^\d{13}$'),
                        add constraint personal_telefono_formato check (privado.telefono_valido(telefono));

-- ---------------------------------------------------------------------
-- 2. Datos fiscales de la bodega y rangos de facturación autorizados (CAI)
-- ---------------------------------------------------------------------
create table configuracion_fiscal (
  id               smallint primary key default 1 check (id = 1),
  nombre_comercial text not null default 'RIVERA',
  eslogan          text default 'BODEGA & COMERCIAL',
  razon_social     text not null default 'BODEGA Y COMERCIAL RIVERA',
  rtn              text check (rtn is null or rtn ~ '^\d{14}$'),
  telefonos        text,
  direccion        text,
  correo           text,
  mensaje_pie      text default '¡Gracias por su compra!',
  actualizado_en   timestamptz not null default now()
);
insert into configuracion_fiscal (id) values (1) on conflict do nothing;

create table rangos_cai (
  id               bigint generated always as identity primary key,
  cai              text not null check (cai ~ '^[0-9A-F]{6}(-[0-9A-F]{6}){4}-[0-9A-F]{2}$'),
  establecimiento  text not null default '000' check (establecimiento ~ '^\d{3}$'),
  punto_emision    text not null default '001' check (punto_emision ~ '^\d{3}$'),
  tipo_documento   text not null default '01' check (tipo_documento ~ '^\d{2}$'),
  numero_inicial   bigint not null check (numero_inicial > 0 and numero_inicial <= 99999999),
  numero_final     bigint not null check (numero_final <= 99999999),
  fecha_limite     date not null,
  siguiente        bigint not null,
  activo           boolean not null default true,
  registrado_por   uuid references personal(id),
  creado_en        timestamptz not null default now(),
  check (numero_final >= numero_inicial),
  check (siguiente between numero_inicial and numero_final + 1)
);
create unique index rangos_cai_un_activo on rangos_cai ((true)) where activo;

create or replace function privado.formato_factura(r rangos_cai, n bigint) returns text
language sql immutable as $$
  select r.establecimiento || '-' || r.punto_emision || '-' || r.tipo_documento || '-' || lpad(n::text, 8, '0')
$$;

-- ---------------------------------------------------------------------
-- 3. Productos: impuesto, costo promedio, ofertas, equivalente y próxima llegada
-- ---------------------------------------------------------------------
alter table productos
  add column tipo_impuesto   tipo_impuesto not null default 'gravado_15',
  add column costo_promedio  numeric(12,4) not null default 0 check (costo_promedio >= 0),
  add column precio_oferta   numeric(10,2) check (precio_oferta > 0),
  add column oferta_hasta    date,
  add column equivalente_id  bigint references productos(id) on delete set null,
  add column proxima_llegada date,
  add constraint productos_precio_mayor_valido check (precio_mayor <= precio_individual),
  add constraint productos_stock_minimo_valido check (stock_minimo >= 0),
  add constraint productos_equivalente_distinto check (equivalente_id is null or equivalente_id <> id);

alter table existencias add constraint existencias_no_negativas check (cantidad >= 0);

-- ---------------------------------------------------------------------
-- 4. Líneas de pedido: precio de lista, descuento, impuesto y costo
-- ---------------------------------------------------------------------
alter table pedido_detalle
  add column precio_lista      numeric(10,2) not null default 0,
  add column tipo_impuesto     tipo_impuesto not null default 'gravado_15',
  add column descuento         numeric(12,2) generated always as (round(cantidad * greatest(precio_lista - precio_unitario, 0), 2)) stored,
  add column base              numeric(12,2) generated always as (round(cantidad * precio_unitario / (1 + privado.tasa_isv(tipo_impuesto)), 2)) stored,
  add column isv               numeric(12,2) generated always as (cantidad * precio_unitario - round(cantidad * precio_unitario / (1 + privado.tasa_isv(tipo_impuesto)), 2)) stored,
  add column costo_unitario    numeric(12,4),
  add column cantidad_devuelta integer not null default 0 check (cantidad_devuelta >= 0),
  add constraint pedido_detalle_devuelta_valida check (cantidad_devuelta <= cantidad);

-- Precio vigente: oferta (si está activa y es menor), por mayor o individual.
-- Los precios ya incluyen el ISV; la factura lo separa.
create or replace function preparar_linea_pedido() returns trigger
language plpgsql security definer set search_path = public as $$
declare p productos%rowtype;
begin
  select * into p from productos where id = new.producto_id and activo;
  if not found then raise exception 'El producto % no existe o está inactivo', new.producto_id; end if;
  new.precio_lista  := p.precio_individual;
  new.tipo_impuesto := p.tipo_impuesto;
  if new.cantidad >= p.cantidad_minima_mayor then
    new.tipo_precio := 'mayor';      new.precio_unitario := p.precio_mayor;
  else
    new.tipo_precio := 'individual'; new.precio_unitario := p.precio_individual;
  end if;
  if p.precio_oferta is not null and (p.oferta_hasta is null or p.oferta_hasta >= current_date)
     and p.precio_oferta < new.precio_unitario then
    new.tipo_precio := 'oferta'; new.precio_unitario := p.precio_oferta;
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------------
-- 5. Cobros = facturas: datos fiscales, desglose de ISV y anulación
-- ---------------------------------------------------------------------
alter table cobros
  add column factura            text unique,
  add column cai                text,
  add column rango_id           bigint references rangos_cai(id),
  add column cliente_rtn        text check (cliente_rtn is null or cliente_rtn ~ '^\d{14}$'),
  add column cliente_nombre     text,
  add column orden_compra_exenta text,
  add column registro_exonerado text,
  add column registro_sag       text,
  add column descuentos         numeric(12,2) not null default 0,
  add column subtotal           numeric(12,2) not null default 0,
  add column exento             numeric(12,2) not null default 0,
  add column exonerado          numeric(12,2) not null default 0,
  add column gravado_15         numeric(12,2) not null default 0,
  add column gravado_18         numeric(12,2) not null default 0,
  add column isv_15             numeric(12,2) not null default 0,
  add column isv_18             numeric(12,2) not null default 0,
  add column emisor             jsonb,
  add column estado             text not null default 'vigente' check (estado in ('vigente', 'anulada')),
  add column motivo_anulacion   text,
  add column anulado_por        uuid references personal(id),
  add column anulado_en         timestamptz;

-- ---------------------------------------------------------------------
-- 6. Devoluciones (total o parcial)
-- ---------------------------------------------------------------------
create table devoluciones (
  id             bigint generated always as identity primary key,
  cobro_id       bigint not null references cobros(id),
  cierre_id      bigint references cierres_caja(id),
  forma_pago     forma_pago not null,
  total          numeric(12,2) not null check (total > 0),
  motivo         text not null,
  reingresa      boolean not null default true,
  registrado_por uuid not null references personal(id),
  creado_en      timestamptz not null default now()
);
create table devolucion_detalle (
  id                bigint generated always as identity primary key,
  devolucion_id     bigint not null references devoluciones(id),
  pedido_detalle_id bigint not null references pedido_detalle(id),
  producto_id       bigint not null references productos(id),
  cantidad          integer not null check (cantidad > 0),
  monto             numeric(12,2) not null,
  base              numeric(12,2) not null,
  costo_unitario    numeric(12,4) not null default 0
);

-- ---------------------------------------------------------------------
-- 7. Caja: apertura, retiros, gastos e ingresos del turno
-- ---------------------------------------------------------------------
alter table cierres_caja
  add column abierto_en          timestamptz,
  add column cerrado_en          timestamptz,
  add column total_retiros       numeric(12,2) not null default 0,
  add column total_gastos        numeric(12,2) not null default 0,
  add column total_ingresos      numeric(12,2) not null default 0,
  add column total_devoluciones  numeric(12,2) not null default 0,
  add column total_anulado       numeric(12,2) not null default 0,
  add column efectivo_esperado   numeric(12,2) not null default 0,
  add column diferencia          numeric(12,2) not null default 0;
create unique index cierres_un_turno_abierto on cierres_caja (cajera_id) where estado = 'abierto';

create table movimientos_caja (
  id             bigint generated always as identity primary key,
  cierre_id      bigint not null references cierres_caja(id),
  tipo           text not null check (tipo in ('retiro', 'gasto', 'ingreso')),
  monto          numeric(12,2) not null check (monto > 0),
  motivo         text not null check (length(trim(motivo)) >= 3),
  registrado_por uuid not null references personal(id),
  creado_en      timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 8. Compras: impuesto por línea y anulación
-- ---------------------------------------------------------------------
alter table compra_detalle
  add column tipo_impuesto tipo_impuesto not null default 'gravado_15',
  add column impuesto      numeric(12,2) generated always as (round(cantidad * costo_unitario * privado.tasa_isv(tipo_impuesto), 2)) stored;
alter table compras
  add column estado           text not null default 'vigente' check (estado in ('vigente', 'anulada')),
  add column motivo_anulacion text,
  add column anulado_por      uuid references personal(id),
  add column anulado_en       timestamptz;
alter table compras drop constraint if exists compras_proveedor_id_numero_factura_key;
create unique index compras_numero_factura_vigente on compras (proveedor_id, numero_factura) where estado = 'vigente';

-- ---------------------------------------------------------------------
-- 9. Planilla, gastos y documentos: se anulan o archivan, no se borran
-- ---------------------------------------------------------------------
alter table pagos_planilla
  add column anulado          boolean not null default false,
  add column motivo_anulacion text,
  add column anulado_en       timestamptz;
alter table pagos_planilla drop constraint if exists pagos_planilla_personal_id_periodo_key;
create unique index pagos_planilla_periodo_vigente on pagos_planilla (personal_id, periodo) where not anulado;

create table gastos (
  id               bigint generated always as identity primary key,
  fecha            date not null default current_date,
  categoria        text not null,
  descripcion      text,
  monto            numeric(12,2) not null check (monto > 0),
  anulado          boolean not null default false,
  motivo_anulacion text,
  registrado_por   uuid references personal(id),
  creado_en        timestamptz not null default now()
);

alter table documentos add column archivado boolean not null default false;

-- ---------------------------------------------------------------------
-- 10. Bitácora de cambios
-- ---------------------------------------------------------------------
create table bitacora (
  id          bigint generated always as identity primary key,
  tabla       text not null,
  registro_id text,
  accion      text not null,
  antes       jsonb,
  despues     jsonb,
  usuario_id  uuid,
  creado_en   timestamptz not null default now()
);
create index bitacora_creado_idx on bitacora (creado_en desc);
create index bitacora_tabla_idx on bitacora (tabla, registro_id);

create or replace function privado.registrar_bitacora() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_antes jsonb; v_despues jsonb;
begin
  if tg_op <> 'INSERT' then v_antes := to_jsonb(old); end if;
  if tg_op <> 'DELETE' then v_despues := to_jsonb(new); end if;
  if tg_op = 'UPDATE' and v_antes = v_despues then return null; end if;
  insert into bitacora (tabla, registro_id, accion, antes, despues, usuario_id)
  values (tg_table_name, coalesce(v_despues->>'id', v_antes->>'id'), lower(tg_op), v_antes, v_despues, auth.uid());
  return null;
end $$;

do $$
declare t text;
begin
  foreach t in array array['productos','categorias','proveedores','clientes','personal','pagos_planilla','documentos',
    'configuracion_fiscal','rangos_cai','cobros','pedidos','compras','cierres_caja','gastos','impuestos','devoluciones','movimientos_caja'] loop
    execute format('drop trigger if exists tr_bitacora on %I', t);
    execute format('create trigger tr_bitacora after insert or update or delete on %I for each row execute function privado.registrar_bitacora()', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- 11. Triggers existentes: ahora con permisos propios (las tablas ya no
--     se pueden modificar directamente desde la API)
-- ---------------------------------------------------------------------
alter function crear_existencia()         security definer;
alter function guardar_historial_precio() security definer;
alter function aplicar_movimiento()       security definer;
revoke execute on function crear_existencia(), guardar_historial_precio(), aplicar_movimiento(),
  preparar_linea_pedido() from public, anon, authenticated;

-- Línea de compra => entrada al inventario, totales de la compra y costo promedio.
create or replace function entrada_por_compra() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_exist int; v_costo numeric;
begin
  select greatest(cantidad, 0) into v_exist from existencias where producto_id = new.producto_id for update;
  select costo_promedio into v_costo from productos where id = new.producto_id;
  update productos set costo_promedio =
    round((coalesce(v_exist, 0) * coalesce(v_costo, 0) + new.cantidad * new.costo_unitario) / (coalesce(v_exist, 0) + new.cantidad), 4)
   where id = new.producto_id;

  insert into movimientos_inventario (producto_id, tipo, cantidad, compra_id, registrado_por)
  values (new.producto_id, 'entrada_compra', new.cantidad, new.compra_id, auth.uid());

  update compras c set subtotal = s.subtotal, impuesto = s.impuesto, total = s.subtotal + s.impuesto
    from (select coalesce(sum(subtotal), 0) subtotal, coalesce(sum(impuesto), 0) impuesto
            from compra_detalle where compra_id = new.compra_id) s
   where c.id = new.compra_id;
  return new;
end $$;
revoke execute on function entrada_por_compra(), total_pedido() from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 12. Funciones del sistema (la API llama a estas; validan rol y reglas)
-- ---------------------------------------------------------------------

-- 6.x Datos fiscales y CAI
create or replace function registrar_rango_cai(
  p_cai text, p_establecimiento text, p_punto_emision text, p_tipo_documento text,
  p_numero_inicial bigint, p_numero_final bigint, p_fecha_limite date
) returns bigint
language plpgsql security definer set search_path = public as $$
declare v_id bigint; v_cai text := upper(trim(p_cai));
begin
  perform privado.exigir_rol('administradora');
  if p_fecha_limite < current_date then raise exception 'La fecha límite de emisión ya pasó'; end if;
  if exists (select 1 from rangos_cai r where r.establecimiento = p_establecimiento and r.punto_emision = p_punto_emision
               and r.tipo_documento = p_tipo_documento
               and int8range(r.numero_inicial, r.numero_final, '[]') && int8range(p_numero_inicial, p_numero_final, '[]')) then
    raise exception 'Ese rango se cruza con un rango ya registrado';
  end if;
  update rangos_cai set activo = false where activo;
  insert into rangos_cai (cai, establecimiento, punto_emision, tipo_documento, numero_inicial, numero_final, fecha_limite, siguiente, registrado_por)
  values (v_cai, p_establecimiento, p_punto_emision, coalesce(p_tipo_documento, '01'), p_numero_inicial, p_numero_final, p_fecha_limite,
          p_numero_inicial, auth.uid())
  returning id into v_id;
  return v_id;
end $$;

-- Estado de la facturación (para avisos en Inicio y en Caja).
create or replace function estado_facturacion() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r rangos_cai%rowtype; c configuracion_fiscal%rowtype;
begin
  if privado.rol_actual() is null then raise exception 'Tu usuario no está activo en el sistema'; end if;
  select * into c from configuracion_fiscal where id = 1;
  select * into r from rangos_cai where activo;
  return jsonb_build_object(
    'datos_completos', c.rtn is not null and coalesce(trim(c.direccion), '') <> '',
    'tiene_rango', r.id is not null,
    'cai', r.cai,
    'siguiente', case when r.id is null then null else privado.formato_factura(r, r.siguiente) end,
    'restantes', case when r.id is null then 0 else r.numero_final - r.siguiente + 1 end,
    'fecha_limite', r.fecha_limite,
    'dias_restantes', case when r.id is null then null else r.fecha_limite - current_date end,
    'puede_facturar', c.rtn is not null and r.id is not null and r.fecha_limite >= current_date and r.siguiente <= r.numero_final
  );
end $$;

-- 4.1 a 4.5 Pedido: valida productos y disponibilidad y lo registra pendiente de cobro.
create or replace function crear_pedido(p_cliente_id bigint, p_cliente_nombre text, p_lineas jsonb) returns bigint
language plpgsql security definer set search_path = public as $$
declare v_id bigint; l record; v_nombre text; v_hay int;
begin
  perform privado.exigir_rol('atencion_cliente', 'administradora');
  if p_lineas is null or jsonb_typeof(p_lineas) <> 'array' or jsonb_array_length(p_lineas) = 0 then
    raise exception 'El pedido no tiene productos';
  end if;
  if p_cliente_id is not null and not exists (select 1 from clientes where id = p_cliente_id) then
    raise exception 'El cliente no existe';
  end if;
  -- Une líneas repetidas del mismo producto.
  for l in select (x->>'producto_id')::bigint producto_id, sum((x->>'cantidad')::int) cantidad
             from jsonb_array_elements(p_lineas) x group by 1 loop
    if l.cantidad is null or l.cantidad <= 0 then raise exception 'Las cantidades deben ser mayores que 0'; end if;
    v_nombre := null; v_hay := 0;
    select p.nombre, coalesce(e.cantidad, 0) into v_nombre, v_hay
      from productos p left join existencias e on e.producto_id = p.id
     where p.id = l.producto_id and p.activo;
    if v_nombre is null then raise exception 'Un producto del pedido no existe o está inactivo'; end if;
    if l.cantidad > v_hay then
      raise exception 'No hay suficiente "%": pidió %, hay %', v_nombre, l.cantidad, v_hay;
    end if;
  end loop;
  insert into pedidos (cliente_id, cliente_nombre, atendido_por, estado)
  values (p_cliente_id, nullif(trim(coalesce(p_cliente_nombre, '')), ''), auth.uid(), 'pendiente')
  returning id into v_id;
  for l in select (x->>'producto_id')::bigint producto_id, sum((x->>'cantidad')::int) cantidad
             from jsonb_array_elements(p_lineas) x group by 1 order by 1 loop
    insert into pedido_detalle (pedido_id, producto_id, cantidad, tipo_precio, precio_unitario)
    values (v_id, l.producto_id, l.cantidad, 'individual', 0);   -- el trigger pone el precio vigente
  end loop;
  return v_id;
end $$;

create or replace function cancelar_pedido(p_pedido_id bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform privado.exigir_rol('atencion_cliente', 'cajera', 'administradora');
  update pedidos set estado = 'cancelado' where id = p_pedido_id and estado = 'pendiente';
  if not found then raise exception 'Solo se puede cancelar un pedido pendiente de cobro'; end if;
end $$;

-- 5.x Caja: abrir turno con fondo inicial
create or replace function abrir_caja(p_fondo_inicial numeric) returns bigint
language plpgsql security definer set search_path = public as $$
declare v_id bigint;
begin
  perform privado.exigir_rol('cajera', 'administradora');
  if p_fondo_inicial is null or p_fondo_inicial < 0 then raise exception 'Escribe el fondo inicial (0 o más)'; end if;
  if exists (select 1 from cierres_caja where cajera_id = auth.uid() and estado = 'abierto') then
    raise exception 'Ya tienes una caja abierta';
  end if;
  insert into cierres_caja (cajera_id, fondo_inicial, estado, abierto_en)
  values (auth.uid(), round(p_fondo_inicial, 2), 'abierto', now()) returning id into v_id;
  return v_id;
end $$;

create or replace function privado.turno_abierto() returns bigint
language sql stable security definer set search_path = public as $$
  select id from cierres_caja where cajera_id = auth.uid() and estado = 'abierto'
$$;

create or replace function registrar_movimiento_caja(p_tipo text, p_monto numeric, p_motivo text) returns bigint
language plpgsql security definer set search_path = public as $$
declare v_turno bigint; v_id bigint;
begin
  perform privado.exigir_rol('cajera', 'administradora');
  v_turno := privado.turno_abierto();
  if v_turno is null then raise exception 'Primero abre la caja'; end if;
  if p_tipo not in ('retiro', 'gasto', 'ingreso') then raise exception 'Tipo de movimiento no válido'; end if;
  if p_monto is null or p_monto <= 0 then raise exception 'El monto debe ser mayor que 0'; end if;
  if coalesce(length(trim(p_motivo)), 0) < 3 then raise exception 'Escribe el motivo'; end if;
  insert into movimientos_caja (cierre_id, tipo, monto, motivo, registrado_por)
  values (v_turno, p_tipo, round(p_monto, 2), trim(p_motivo), auth.uid()) returning id into v_id;
  return v_id;
end $$;

-- 5.3 Cobrar: valida pago, existencias y facturación; emite la factura con su número correlativo.
create or replace function cobrar(
  p_pedido_id bigint, p_forma_pago forma_pago, p_monto_recibido numeric, p_referencia text default null,
  p_cliente_rtn text default null, p_cliente_nombre text default null,
  p_orden_compra_exenta text default null, p_registro_exonerado text default null, p_registro_sag text default null
) returns bigint
language plpgsql security definer set search_path = public as $$
declare
  v_pedido pedidos%rowtype; v_turno bigint; r rangos_cai%rowtype; c configuracion_fiscal%rowtype;
  l record; v_id bigint; v_rtn text; v_nombre text; v_exonerado boolean;
  t record; v_total numeric; v_monto numeric; v_ref text := nullif(trim(coalesce(p_referencia, '')), '');
begin
  perform privado.exigir_rol('cajera', 'administradora');
  select * into v_pedido from pedidos where id = p_pedido_id for update;
  if not found then raise exception 'El pedido no existe'; end if;
  if v_pedido.estado <> 'pendiente' then
    raise exception 'El pedido #% ya fue cobrado, cancelado o anulado', v_pedido.numero;
  end if;
  v_turno := privado.turno_abierto();
  if v_turno is null then raise exception 'Primero abre la caja con el fondo inicial'; end if;

  -- Datos fiscales y rango autorizado (SAR)
  select * into c from configuracion_fiscal where id = 1;
  if c.rtn is null or coalesce(trim(c.direccion), '') = '' then
    raise exception 'Faltan los datos fiscales de la bodega (RTN y dirección). La administradora los llena en Configuración.';
  end if;
  select * into r from rangos_cai where activo for update;
  if not found then raise exception 'No hay un rango de facturación (CAI) activo. La administradora lo registra en Configuración.'; end if;
  if r.fecha_limite < current_date then raise exception 'El CAI venció el %. Registra el nuevo rango autorizado por el SAR.', to_char(r.fecha_limite, 'DD/MM/YYYY'); end if;
  if r.siguiente > r.numero_final then raise exception 'Se terminaron los números del rango autorizado. Registra el nuevo CAI.'; end if;

  -- Existencias: se revisan otra vez al cobrar (con bloqueo) para que nunca queden negativas.
  for l in select d.producto_id, p.nombre, sum(d.cantidad) cantidad
             from pedido_detalle d join productos p on p.id = d.producto_id
            where d.pedido_id = p_pedido_id group by d.producto_id, p.nombre order by d.producto_id loop
    if (select cantidad from existencias where producto_id = l.producto_id for update) < l.cantidad then
      raise exception 'Ya no hay suficiente "%" para este pedido (hay %). Cancela el pedido o pide que lo ajusten.',
        l.nombre, (select cantidad from existencias where producto_id = l.producto_id);
    end if;
  end loop;

  -- Cliente
  v_rtn := nullif(regexp_replace(coalesce(p_cliente_rtn, ''), '\D', '', 'g'), '');
  if v_rtn is null and v_pedido.cliente_id is not null then
    select rtn into v_rtn from clientes where id = v_pedido.cliente_id;
  end if;
  if v_rtn is not null and v_rtn !~ '^\d{14}$' then raise exception 'El RTN del cliente debe tener 14 números'; end if;
  v_nombre := coalesce(nullif(trim(coalesce(p_cliente_nombre, '')), ''),
                       (select nombre from clientes where id = v_pedido.cliente_id),
                       v_pedido.cliente_nombre, 'CONSUMIDOR FINAL');
  v_exonerado := nullif(trim(coalesce(p_registro_exonerado, '')), '') is not null;

  -- Totales de la factura
  select coalesce(sum(descuento), 0) descuentos,
         coalesce(sum(base) filter (where tipo_impuesto = 'exento'), 0) exento,
         coalesce(sum(base) filter (where tipo_impuesto = 'gravado_15'), 0) g15,
         coalesce(sum(base) filter (where tipo_impuesto = 'gravado_18'), 0) g18,
         coalesce(sum(isv)  filter (where tipo_impuesto = 'gravado_15'), 0) i15,
         coalesce(sum(isv)  filter (where tipo_impuesto = 'gravado_18'), 0) i18
    into t from pedido_detalle where pedido_id = p_pedido_id;

  if v_exonerado then
    v_total := t.exento + t.g15 + t.g18;
  else
    v_total := t.exento + t.g15 + t.g18 + t.i15 + t.i18;
  end if;

  -- Pago
  if p_forma_pago = 'efectivo' then
    v_monto := round(coalesce(p_monto_recibido, 0), 2);
    if v_monto < v_total then raise exception 'El efectivo recibido es menor al total (L %)', to_char(v_total, 'FM999,999,990.00'); end if;
  else
    if v_ref is null then raise exception 'Escribe la referencia de la transferencia o del voucher de tarjeta'; end if;
    v_monto := v_total;
  end if;

  insert into cobros (pedido_id, total, monto_recibido, forma_pago, referencia, cajera_id, cierre_id,
                      factura, cai, rango_id, cliente_rtn, cliente_nombre,
                      orden_compra_exenta, registro_exonerado, registro_sag,
                      descuentos, subtotal, exento, exonerado, gravado_15, gravado_18, isv_15, isv_18, emisor)
  values (p_pedido_id, v_total, v_monto, p_forma_pago, v_ref, auth.uid(), v_turno,
          privado.formato_factura(r, r.siguiente), r.cai, r.id, v_rtn, upper(v_nombre),
          nullif(trim(coalesce(p_orden_compra_exenta, '')), ''), nullif(trim(coalesce(p_registro_exonerado, '')), ''),
          nullif(trim(coalesce(p_registro_sag, '')), ''),
          t.descuentos, t.exento + t.g15 + t.g18, t.exento,
          case when v_exonerado then t.g15 + t.g18 else 0 end,
          case when v_exonerado then 0 else t.g15 end, case when v_exonerado then 0 else t.g18 end,
          case when v_exonerado then 0 else t.i15 end, case when v_exonerado then 0 else t.i18 end,
          jsonb_build_object('nombre_comercial', c.nombre_comercial, 'eslogan', c.eslogan, 'razon_social', c.razon_social,
            'rtn', c.rtn, 'telefonos', c.telefonos, 'direccion', c.direccion, 'correo', c.correo, 'mensaje_pie', c.mensaje_pie,
            'rango_inicial', privado.formato_factura(r, r.numero_inicial), 'rango_final', privado.formato_factura(r, r.numero_final),
            'fecha_limite', r.fecha_limite))
  returning id into v_id;

  update rangos_cai set siguiente = siguiente + 1 where id = r.id;

  -- Costo de lo vendido (costo promedio al momento de la venta)
  update pedido_detalle d set costo_unitario = p.costo_promedio
    from productos p where p.id = d.producto_id and d.pedido_id = p_pedido_id;

  update pedidos set estado = 'cobrado' where id = p_pedido_id;
  insert into movimientos_inventario (producto_id, tipo, cantidad, pedido_id, registrado_por)
  select producto_id, 'salida_venta', -cantidad, p_pedido_id, auth.uid() from pedido_detalle where pedido_id = p_pedido_id;
  return v_id;
end $$;

-- Anular factura: queda registrada como anulada (no se borra) y el inventario regresa.
create or replace function anular_factura(p_cobro_id bigint, p_motivo text) returns void
language plpgsql security definer set search_path = public as $$
declare v_rol rol_usuario; v cobros%rowtype; v_turno_estado estado_cierre;
begin
  v_rol := privado.exigir_rol('cajera', 'administradora');
  if coalesce(length(trim(p_motivo)), 0) < 5 then raise exception 'Escribe el motivo de la anulación'; end if;
  select * into v from cobros where id = p_cobro_id for update;
  if not found then raise exception 'La factura no existe'; end if;
  if v.estado = 'anulada' then raise exception 'La factura ya está anulada'; end if;
  if exists (select 1 from devoluciones where cobro_id = p_cobro_id) then
    raise exception 'La factura tiene devoluciones; no se puede anular';
  end if;
  select estado into v_turno_estado from cierres_caja where id = v.cierre_id;
  if v_rol = 'cajera' and (v.cajera_id <> auth.uid() or v_turno_estado is distinct from 'abierto') then
    raise exception 'Solo puedes anular facturas de tu caja abierta. Para otras, habla con la administradora.';
  end if;
  update cobros set estado = 'anulada', motivo_anulacion = trim(p_motivo), anulado_por = auth.uid(), anulado_en = now()
   where id = p_cobro_id;
  update pedidos set estado = 'anulado' where id = v.pedido_id;
  insert into movimientos_inventario (producto_id, tipo, cantidad, pedido_id, nota, registrado_por)
  select producto_id, 'anulacion_venta', cantidad - cantidad_devuelta, v.pedido_id, 'Anulación factura ' || v.factura, auth.uid()
    from pedido_detalle where pedido_id = v.pedido_id and cantidad > cantidad_devuelta;
end $$;

-- Devolución total o parcial de una factura.
create or replace function registrar_devolucion(p_cobro_id bigint, p_lineas jsonb, p_motivo text, p_reingresa boolean default true)
returns bigint
language plpgsql security definer set search_path = public as $$
declare v cobros%rowtype; d pedido_detalle%rowtype; l record; v_id bigint; v_factor numeric; v_monto numeric; v_total numeric := 0;
begin
  perform privado.exigir_rol('cajera', 'administradora');
  if coalesce(length(trim(p_motivo)), 0) < 5 then raise exception 'Escribe el motivo de la devolución'; end if;
  if p_lineas is null or jsonb_typeof(p_lineas) <> 'array' or jsonb_array_length(p_lineas) = 0 then
    raise exception 'Elige al menos un producto a devolver';
  end if;
  select * into v from cobros where id = p_cobro_id for update;
  if not found or v.estado <> 'vigente' then raise exception 'La factura no existe o está anulada'; end if;
  if v.forma_pago = 'efectivo' and privado.turno_abierto() is null then
    raise exception 'Abre tu caja para devolver el efectivo';
  end if;
  -- Proporción pagada (si la factura fue exonerada, el cliente pagó sin ISV)
  select v.total / nullif(sum(cantidad * precio_unitario), 0) into v_factor from pedido_detalle where pedido_id = v.pedido_id;

  insert into devoluciones (cobro_id, cierre_id, forma_pago, total, motivo, reingresa, registrado_por)
  values (p_cobro_id, privado.turno_abierto(), v.forma_pago, 0.01, trim(p_motivo), coalesce(p_reingresa, true), auth.uid())
  returning id into v_id;

  for l in select (x->>'detalle_id')::bigint detalle_id, sum((x->>'cantidad')::int) cantidad
             from jsonb_array_elements(p_lineas) x group by 1 loop
    select * into d from pedido_detalle where id = l.detalle_id and pedido_id = v.pedido_id for update;
    if not found then raise exception 'Un producto no pertenece a esta factura'; end if;
    if l.cantidad is null or l.cantidad <= 0 then raise exception 'Las cantidades a devolver deben ser mayores que 0'; end if;
    if l.cantidad > d.cantidad - d.cantidad_devuelta then
      raise exception 'Solo quedan % unidades por devolver de ese producto', d.cantidad - d.cantidad_devuelta;
    end if;
    v_monto := round(l.cantidad * d.precio_unitario * coalesce(v_factor, 1), 2);
    v_total := v_total + v_monto;
    insert into devolucion_detalle (devolucion_id, pedido_detalle_id, producto_id, cantidad, monto, base, costo_unitario)
    values (v_id, d.id, d.producto_id, l.cantidad, v_monto,
            case when v.exonerado > 0 then v_monto else round(v_monto / (1 + privado.tasa_isv(d.tipo_impuesto)), 2) end,
            coalesce(d.costo_unitario, 0));
    update pedido_detalle set cantidad_devuelta = cantidad_devuelta + l.cantidad where id = d.id;
    if coalesce(p_reingresa, true) then
      insert into movimientos_inventario (producto_id, tipo, cantidad, pedido_id, nota, registrado_por)
      values (d.producto_id, 'devolucion', l.cantidad, v.pedido_id, 'Devolución factura ' || v.factura, auth.uid());
    end if;
  end loop;
  update devoluciones set total = v_total where id = v_id;
  return v_id;
end $$;

-- 5.5 Cierre de caja: conteo obligatorio de las tres formas de pago.
create or replace function cerrar_caja(
  p_efectivo_contado numeric, p_tarjeta_contado numeric, p_transferencia_contado numeric, p_observaciones text default null
) returns bigint
language plpgsql security definer set search_path = public as $$
declare v_id bigint; c cierres_caja%rowtype;
  v_ef numeric; v_ta numeric; v_tr numeric; v_dev_ef numeric; v_dev_ta numeric; v_dev_tr numeric;
  v_ret numeric; v_gas numeric; v_ing numeric; v_anul numeric; v_esperado numeric;
begin
  perform privado.exigir_rol('cajera', 'administradora');
  v_id := privado.turno_abierto();
  if v_id is null then raise exception 'No tienes una caja abierta'; end if;
  if p_efectivo_contado is null or p_tarjeta_contado is null or p_transferencia_contado is null then
    raise exception 'Escribe lo contado de efectivo, tarjeta y transferencia (aunque sea 0)';
  end if;
  if least(p_efectivo_contado, p_tarjeta_contado, p_transferencia_contado) < 0 then
    raise exception 'Los montos contados no pueden ser negativos';
  end if;
  select * into c from cierres_caja where id = v_id for update;

  select coalesce(sum(total) filter (where forma_pago = 'efectivo' and estado = 'vigente'), 0),
         coalesce(sum(total) filter (where forma_pago = 'tarjeta' and estado = 'vigente'), 0),
         coalesce(sum(total) filter (where forma_pago = 'transferencia' and estado = 'vigente'), 0),
         coalesce(sum(total) filter (where estado = 'anulada'), 0)
    into v_ef, v_ta, v_tr, v_anul from cobros where cierre_id = v_id;
  select coalesce(sum(total) filter (where forma_pago = 'efectivo'), 0),
         coalesce(sum(total) filter (where forma_pago = 'tarjeta'), 0),
         coalesce(sum(total) filter (where forma_pago = 'transferencia'), 0)
    into v_dev_ef, v_dev_ta, v_dev_tr from devoluciones where cierre_id = v_id;
  select coalesce(sum(monto) filter (where tipo = 'retiro'), 0), coalesce(sum(monto) filter (where tipo = 'gasto'), 0),
         coalesce(sum(monto) filter (where tipo = 'ingreso'), 0)
    into v_ret, v_gas, v_ing from movimientos_caja where cierre_id = v_id;

  v_esperado := c.fondo_inicial + v_ef - v_dev_ef - v_ret - v_gas + v_ing;
  update cierres_caja set
    fecha = current_date, cerrado_en = now(), estado = 'pendiente_revision',
    total_efectivo = v_ef, total_tarjeta = v_ta - v_dev_ta, total_transferencia = v_tr - v_dev_tr,
    total = v_ef + v_ta + v_tr - v_dev_ef - v_dev_ta - v_dev_tr,
    total_devoluciones = v_dev_ef + v_dev_ta + v_dev_tr, total_anulado = v_anul,
    total_retiros = v_ret, total_gastos = v_gas, total_ingresos = v_ing,
    efectivo_esperado = v_esperado,
    efectivo_contado = round(p_efectivo_contado, 2), tarjeta_contado = round(p_tarjeta_contado, 2),
    transferencia_contado = round(p_transferencia_contado, 2),
    diferencia = round(p_efectivo_contado - v_esperado + p_tarjeta_contado - (v_ta - v_dev_ta)
                       + p_transferencia_contado - (v_tr - v_dev_tr), 2),
    observaciones = nullif(trim(coalesce(p_observaciones, '')), '')
  where id = v_id;
  return v_id;
end $$;

create or replace function revisar_cierre(p_cierre_id bigint, p_estado estado_cierre, p_observaciones text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform privado.exigir_rol('administradora');
  if p_estado not in ('revisado', 'con_observaciones') then raise exception 'Estado de revisión no válido'; end if;
  if p_estado = 'con_observaciones' and coalesce(trim(p_observaciones), '') = '' then raise exception 'Escribe las observaciones'; end if;
  update cierres_caja set estado = p_estado, revisado_por = auth.uid(), revisado_en = now(),
         observaciones = coalesce(nullif(trim(coalesce(p_observaciones, '')), ''), observaciones)
   where id = p_cierre_id and estado = 'pendiente_revision';
  if not found then raise exception 'Ese cierre no está pendiente de revisión'; end if;
end $$;

-- 2.4 Compra: factura del proveedor + líneas con su impuesto.
create or replace function registrar_compra(
  p_proveedor_id bigint, p_numero_factura text, p_fecha date, p_lineas jsonb
) returns bigint
language plpgsql security definer set search_path = public as $$
declare v_id bigint; l jsonb;
begin
  perform privado.exigir_rol('administradora');
  if coalesce(trim(p_numero_factura), '') = '' then raise exception 'Falta el número de factura'; end if;
  if not exists (select 1 from proveedores where id = p_proveedor_id) then raise exception 'El proveedor no existe'; end if;
  if p_fecha > current_date then raise exception 'La fecha de la compra no puede ser futura'; end if;
  if p_lineas is null or jsonb_typeof(p_lineas) <> 'array' or jsonb_array_length(p_lineas) = 0 then
    raise exception 'La compra debe tener al menos un producto';
  end if;
  if exists (select 1 from compras where proveedor_id = p_proveedor_id and numero_factura = trim(p_numero_factura) and estado = 'vigente') then
    raise exception 'Esa factura de ese proveedor ya fue registrada';
  end if;
  insert into compras (proveedor_id, numero_factura, fecha, registrado_por)
  values (p_proveedor_id, trim(p_numero_factura), coalesce(p_fecha, current_date), auth.uid())
  returning id into v_id;
  for l in select * from jsonb_array_elements(p_lineas) loop
    if coalesce((l->>'cantidad')::int, 0) <= 0 then raise exception 'Las cantidades deben ser mayores que 0'; end if;
    if coalesce((l->>'costo_unitario')::numeric, -1) < 0 then raise exception 'El costo no puede ser negativo'; end if;
    insert into compra_detalle (compra_id, producto_id, cantidad, costo_unitario, tipo_impuesto)
    values (v_id, (l->>'producto_id')::bigint, (l->>'cantidad')::int, (l->>'costo_unitario')::numeric,
            coalesce((l->>'tipo_impuesto')::tipo_impuesto,
                     (select tipo_impuesto from productos where id = (l->>'producto_id')::bigint), 'gravado_15'));
  end loop;
  return v_id;
end $$;

create or replace function anular_compra(p_compra_id bigint, p_motivo text) returns void
language plpgsql security definer set search_path = public as $$
declare v compras%rowtype; l record; v_exist int; v_costo numeric;
begin
  perform privado.exigir_rol('administradora');
  if coalesce(length(trim(p_motivo)), 0) < 5 then raise exception 'Escribe el motivo de la anulación'; end if;
  select * into v from compras where id = p_compra_id for update;
  if not found or v.estado <> 'vigente' then raise exception 'La compra no existe o ya está anulada'; end if;
  for l in select d.producto_id, p.nombre, sum(d.cantidad) cantidad, sum(d.cantidad * d.costo_unitario) costo
             from compra_detalle d join productos p on p.id = d.producto_id
            where d.compra_id = p_compra_id group by d.producto_id, p.nombre order by d.producto_id loop
    select cantidad into v_exist from existencias where producto_id = l.producto_id for update;
    if v_exist < l.cantidad then
      raise exception 'No se puede anular: de "%" ya se vendieron unidades de esta compra (hay %, la compra trajo %)',
        l.nombre, v_exist, l.cantidad;
    end if;
    select costo_promedio into v_costo from productos where id = l.producto_id;
    if v_exist - l.cantidad > 0 then
      update productos set costo_promedio = greatest(round((v_exist * v_costo - l.costo) / (v_exist - l.cantidad), 4), 0)
       where id = l.producto_id;
    end if;
    insert into movimientos_inventario (producto_id, tipo, cantidad, compra_id, nota, registrado_por)
    values (l.producto_id, 'anulacion_compra', -l.cantidad, p_compra_id, trim(p_motivo), auth.uid());
  end loop;
  update compras set estado = 'anulada', motivo_anulacion = trim(p_motivo), anulado_por = auth.uid(), anulado_en = now()
   where id = p_compra_id;
end $$;

-- 3.1 a 3.5 Conteo físico
create or replace function registrar_conteo(p_lineas jsonb, p_nota text default null)
returns table (producto_id bigint, nombre text, registrado int, contado int, diferencia int)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare l jsonb; v_reg int; v_cont int; v_pid bigint;
begin
  perform privado.exigir_rol('administradora');
  for l in select * from jsonb_array_elements(p_lineas) loop
    v_pid  := (l->>'producto_id')::bigint;
    v_cont := (l->>'cantidad')::int;
    if v_cont is null or v_cont < 0 then raise exception 'La cantidad contada no puede ser negativa'; end if;
    select e.cantidad into v_reg from existencias e where e.producto_id = v_pid for update;
    if not found then raise exception 'Un producto del conteo no existe'; end if;
    if v_cont <> v_reg then
      insert into movimientos_inventario (producto_id, tipo, cantidad, nota, registrado_por)
      values (v_pid, 'ajuste_conteo', v_cont - v_reg, coalesce(nullif(trim(p_nota), ''), 'Conteo físico'), auth.uid());
    end if;
    producto_id := v_pid;
    select p.nombre into nombre from productos p where p.id = v_pid;
    registrado := v_reg; contado := v_cont; diferencia := v_cont - v_reg;
    return next;
  end loop;
end $$;

create or replace function anular_pago_planilla(p_id bigint, p_motivo text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform privado.exigir_rol('administradora');
  if coalesce(length(trim(p_motivo)), 0) < 5 then raise exception 'Escribe el motivo de la anulación'; end if;
  update pagos_planilla set anulado = true, motivo_anulacion = trim(p_motivo), anulado_en = now() where id = p_id and not anulado;
  if not found then raise exception 'El pago no existe o ya está anulado'; end if;
end $$;

create or replace function anular_gasto(p_id bigint, p_motivo text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform privado.exigir_rol('administradora');
  if coalesce(length(trim(p_motivo)), 0) < 5 then raise exception 'Escribe el motivo de la anulación'; end if;
  update gastos set anulado = true, motivo_anulacion = trim(p_motivo) where id = p_id and not anulado;
  if not found then raise exception 'El gasto no existe o ya está anulado'; end if;
end $$;

-- ---------------------------------------------------------------------
-- 13. Reportes (7.1 a 7.5) con la ganancia correcta
--   Ventas sin ISV = lo facturado (vigente) sin ISV − devoluciones sin ISV
--   Ganancia bruta = ventas sin ISV − costo de lo vendido
--   Ganancia neta  = ganancia bruta − planilla − gastos − gastos de caja
-- ---------------------------------------------------------------------
create or replace view reporte_existencias_bajas with (security_invoker = true) as
  select p.id, p.nombre, e.cantidad, p.stock_minimo
    from productos p join existencias e on e.producto_id = p.id
   where p.activo and e.cantidad <= p.stock_minimo;

create or replace function reporte_periodo(p_desde date, p_hasta date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r jsonb; v_ventas_sin_isv numeric; v_costo numeric; v_planilla numeric; v_gastos numeric; v_gastos_caja numeric;
begin
  perform privado.exigir_rol('administradora');
  if p_desde > p_hasta then raise exception 'La fecha inicial es mayor que la final'; end if;
  select coalesce(sum(c.subtotal), 0)
         - coalesce((select sum(dd.base) from devoluciones dv join devolucion_detalle dd on dd.devolucion_id = dv.id
                      where dv.creado_en::date between p_desde and p_hasta), 0)
    into v_ventas_sin_isv from cobros c where c.estado = 'vigente' and c.cobrado_en::date between p_desde and p_hasta;
  select coalesce((select sum(d.cantidad * coalesce(d.costo_unitario, 0)) from cobros c join pedido_detalle d on d.pedido_id = c.pedido_id
                    where c.estado = 'vigente' and c.cobrado_en::date between p_desde and p_hasta), 0)
       - coalesce((select sum(dd.cantidad * dd.costo_unitario) from devoluciones dv join devolucion_detalle dd on dd.devolucion_id = dv.id
                    where dv.reingresa and dv.creado_en::date between p_desde and p_hasta), 0)
    into v_costo;
  select coalesce(sum(monto), 0) into v_planilla from pagos_planilla where not anulado and fecha_pago between p_desde and p_hasta;
  select coalesce(sum(monto), 0) into v_gastos from gastos where not anulado and fecha between p_desde and p_hasta;
  select coalesce(sum(monto), 0) into v_gastos_caja from movimientos_caja where tipo = 'gasto' and creado_en::date between p_desde and p_hasta;

  with
  todos as (select * from cobros where cobrado_en::date between p_desde and p_hasta),
  co as (select * from todos where estado = 'vigente'),
  cp as (select * from compras where estado = 'vigente' and fecha between p_desde and p_hasta),
  dv as (select * from devoluciones where creado_en::date between p_desde and p_hasta),
  dias as (select generate_series(p_desde, p_hasta, interval '1 day')::date dia)
  select jsonb_build_object(
    'ventas',          coalesce((select sum(total) from co), 0),
    'num_ventas',      (select count(*) from co),
    'anuladas',        (select count(*) from todos where estado = 'anulada'),
    'total_anulado',   coalesce((select sum(total) from todos where estado = 'anulada'), 0),
    'devoluciones',    coalesce((select sum(total) from dv), 0),
    'num_devoluciones', (select count(*) from dv),
    'isv',             coalesce((select sum(isv_15 + isv_18) from co), 0),
    'ventas_sin_isv',  v_ventas_sin_isv,
    'costo_vendido',   v_costo,
    'ganancia_bruta',  v_ventas_sin_isv - v_costo,
    'planilla',        v_planilla,
    'gastos',          v_gastos,
    'gastos_caja',     v_gastos_caja,
    'ganancia',        v_ventas_sin_isv - v_costo - v_planilla - v_gastos - v_gastos_caja,
    'compras',         coalesce((select sum(total) from cp), 0),
    'num_compras',     (select count(*) from cp),
    'por_dia', (select coalesce(jsonb_agg(jsonb_build_object(
        'dia', dias.dia,
        'ventas', coalesce((select sum(total) from co where co.cobrado_en::date = dias.dia), 0),
        'compras', coalesce((select sum(total) from cp where cp.fecha = dias.dia), 0)) order by dias.dia), '[]')
        from dias),
    'por_forma_pago', (select coalesce(jsonb_agg(x), '[]') from (
        select forma_pago, count(*) cantidad, sum(total) total from co group by forma_pago order by 3 desc) x),
    'por_cajera', (select coalesce(jsonb_agg(x), '[]') from (
        select pe.nombre, count(*) cantidad, sum(co.total) total from co join personal pe on pe.id = co.cajera_id
         group by pe.nombre order by 3 desc) x),
    'por_categoria', (select coalesce(jsonb_agg(x), '[]') from (
        select coalesce(ca.nombre, 'Sin categoría') nombre, sum(d.cantidad - d.cantidad_devuelta) cantidad,
               sum(d.subtotal) total
          from co join pedido_detalle d on d.pedido_id = co.pedido_id join productos p on p.id = d.producto_id
          left join categorias ca on ca.id = p.categoria_id group by 1 order by 3 desc) x),
    'top_productos', (select coalesce(jsonb_agg(x), '[]') from (
        select p.nombre, sum(d.cantidad) cantidad, sum(d.subtotal) total,
               sum(d.subtotal - d.isv - d.cantidad * coalesce(d.costo_unitario, 0)) ganancia
          from co join pedido_detalle d on d.pedido_id = co.pedido_id join productos p on p.id = d.producto_id
         group by p.nombre order by 3 desc limit 10) x),
    'sin_movimiento', (select coalesce(jsonb_agg(x), '[]') from (
        select p.nombre, e.cantidad from productos p join existencias e on e.producto_id = p.id
         where p.activo and e.cantidad > 0
           and not exists (select 1 from co join pedido_detalle d on d.pedido_id = co.pedido_id where d.producto_id = p.id)
         order by e.cantidad desc limit 15) x),
    'compras_proveedor', (select coalesce(jsonb_agg(x), '[]') from (
        select pr.nombre, count(*) facturas, sum(cp.total) total
          from cp join proveedores pr on pr.id = cp.proveedor_id group by pr.nombre order by 3 desc) x),
    'cierres', (select coalesce(jsonb_agg(x order by x.fecha desc), '[]') from (
        select c.id, c.fecha, pe.nombre cajera, c.total, c.estado, c.diferencia
          from cierres_caja c join personal pe on pe.id = c.cajera_id
         where c.estado <> 'abierto' and c.fecha between p_desde and p_hasta) x),
    'existencias_bajas', (select coalesce(jsonb_agg(x), '[]') from (
        select nombre, cantidad, stock_minimo from reporte_existencias_bajas order by cantidad) x),
    'valor_inventario', coalesce((
        select sum(e.cantidad * p.precio_individual) from existencias e join productos p on p.id = e.producto_id
         where p.activo and e.cantidad > 0), 0),
    'valor_inventario_costo', coalesce((
        select sum(e.cantidad * p.costo_promedio) from existencias e join productos p on p.id = e.producto_id
         where p.activo and e.cantidad > 0), 0)
  ) into r;
  return r;
end $$;

-- Libro de ventas para el contador (todas las facturas del período, también las anuladas).
create or replace function libro_ventas(p_desde date, p_hasta date) returns table (
  fecha timestamptz, factura text, cliente text, rtn text, estado text, exento numeric, exonerado numeric,
  gravado_15 numeric, isv_15 numeric, gravado_18 numeric, isv_18 numeric, total numeric, forma_pago forma_pago
)
language sql stable security definer set search_path = public as $$
  select c.cobrado_en, c.factura, c.cliente_nombre, c.cliente_rtn, c.estado, c.exento, c.exonerado,
         c.gravado_15, c.isv_15, c.gravado_18, c.isv_18, c.total, c.forma_pago
    from cobros c
   where privado.exigir_rol('administradora') is not null
     and c.cobrado_en::date between p_desde and p_hasta
   order by c.factura
$$;

create view reporte_ganancia_mensual with (security_invoker = true) as
  with v as (select date_trunc('month', c.cobrado_en)::date mes, sum(c.subtotal) ventas_sin_isv, sum(c.total) ventas,
                    sum((select sum(d.cantidad * coalesce(d.costo_unitario, 0)) from pedido_detalle d where d.pedido_id = c.pedido_id)) costo
               from cobros c where c.estado = 'vigente' group by 1),
       dv as (select date_trunc('month', dv.creado_en)::date mes, sum(dd.base) base,
                     sum(dd.cantidad * dd.costo_unitario) filter (where dv.reingresa) costo
                from devoluciones dv join devolucion_detalle dd on dd.devolucion_id = dv.id group by 1),
       p as (select date_trunc('month', fecha_pago)::date mes, sum(monto) t from pagos_planilla where not anulado group by 1),
       g as (select date_trunc('month', fecha)::date mes, sum(monto) t from gastos where not anulado group by 1),
       gc as (select date_trunc('month', creado_en)::date mes, sum(monto) t from movimientos_caja where tipo = 'gasto' group by 1),
       m as (select mes from v union select mes from p union select mes from g union select mes from gc union select mes from dv)
  select m.mes,
         coalesce(v.ventas, 0) as ventas,
         coalesce(v.ventas_sin_isv, 0) - coalesce(dv.base, 0) as ventas_sin_isv,
         coalesce(v.costo, 0) - coalesce(dv.costo, 0) as costo_vendido,
         coalesce(p.t, 0) as planilla,
         coalesce(g.t, 0) + coalesce(gc.t, 0) as gastos,
         coalesce(v.ventas_sin_isv, 0) - coalesce(dv.base, 0) - (coalesce(v.costo, 0) - coalesce(dv.costo, 0))
           - coalesce(p.t, 0) - coalesce(g.t, 0) - coalesce(gc.t, 0) as ganancia
    from m left join v using (mes) left join dv using (mes) left join p using (mes) left join g using (mes) left join gc using (mes);

-- ---------------------------------------------------------------------
-- 14. Permisos de la API (GRANT): las tablas de dinero e inventario son de solo lectura;
--     se modifican únicamente con las funciones de arriba.
-- ---------------------------------------------------------------------
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
revoke insert, update, delete, truncate on
  cobros, pedidos, pedido_detalle, movimientos_inventario, existencias, cierres_caja, compras, compra_detalle,
  historial_precios, devoluciones, devolucion_detalle, movimientos_caja, rangos_cai, bitacora
  from authenticated;
revoke delete, truncate on
  productos, categorias, proveedores, clientes, personal, pagos_planilla, documentos, configuracion_fiscal, gastos, impuestos
  from authenticated;
revoke update on pagos_planilla, gastos from authenticated;
revoke insert on configuracion_fiscal from authenticated;
grant select on all tables in schema public to authenticated;

-- Funciones: solo usuarios con sesión; cada una revisa el rol por dentro.
do $$
declare f record;
begin
  for f in select p.oid::regprocedure sig from pg_proc p where p.pronamespace = 'public'::regnamespace
             and p.proname in ('registrar_rango_cai','estado_facturacion','crear_pedido','cancelar_pedido','abrir_caja',
               'registrar_movimiento_caja','cobrar','anular_factura','registrar_devolucion','cerrar_caja','revisar_cierre',
               'registrar_compra','anular_compra','registrar_conteo','anular_pago_planilla','anular_gasto','reporte_periodo','libro_ventas') loop
    execute format('revoke execute on function %s from public, anon', f.sig);
    execute format('grant execute on function %s to authenticated', f.sig);
  end loop;
end $$;
revoke execute on function privado.registrar_bitacora(), privado.turno_abierto(), privado.formato_factura(rangos_cai, bigint)
  from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 15. Row Level Security: una política por tabla y acción, con (select ...)
--     para que se calcule una sola vez por consulta.
-- ---------------------------------------------------------------------
alter table configuracion_fiscal enable row level security;
alter table rangos_cai           enable row level security;
alter table devoluciones         enable row level security;
alter table devolucion_detalle   enable row level security;
alter table movimientos_caja     enable row level security;
alter table gastos               enable row level security;
alter table bitacora             enable row level security;

-- Lectura
create policy leer on personal for select to authenticated
  using ((select privado.rol_actual()) = 'administradora' or id = (select auth.uid()));
create policy leer on clientes for select to authenticated using ((select privado.rol_actual()) is not null);
create policy leer on categorias for select to authenticated using ((select privado.rol_actual()) is not null);
create policy leer on productos for select to authenticated using ((select privado.rol_actual()) is not null);
create policy leer on existencias for select to authenticated using ((select privado.rol_actual()) is not null);
create policy leer on pedidos for select to authenticated using ((select privado.rol_actual()) is not null);
create policy leer on pedido_detalle for select to authenticated using ((select privado.rol_actual()) is not null);
create policy leer on configuracion_fiscal for select to authenticated using ((select privado.rol_actual()) is not null);
create policy leer on cobros for select to authenticated
  using ((select privado.rol_actual()) in ('administradora', 'cajera'));
create policy leer on devoluciones for select to authenticated
  using ((select privado.rol_actual()) in ('administradora', 'cajera'));
create policy leer on devolucion_detalle for select to authenticated
  using ((select privado.rol_actual()) in ('administradora', 'cajera'));
create policy leer on cierres_caja for select to authenticated
  using ((select privado.rol_actual()) = 'administradora' or cajera_id = (select auth.uid()));
create policy leer on movimientos_caja for select to authenticated
  using ((select privado.rol_actual()) = 'administradora' or registrado_por = (select auth.uid()));
do $$
declare t text;
begin
  foreach t in array array['pagos_planilla','historial_precios','proveedores','impuestos','compras','compra_detalle',
    'movimientos_inventario','documentos','rangos_cai','gastos','bitacora'] loop
    execute format('create policy leer on %I for select to authenticated using ((select privado.rol_actual()) = ''administradora'')', t);
  end loop;
end $$;

-- Escritura directa (solo catálogos y datos que no son de dinero)
create policy crear on clientes for insert to authenticated with check ((select privado.rol_actual()) is not null);
create policy editar on clientes for update to authenticated
  using ((select privado.rol_actual()) is not null) with check ((select privado.rol_actual()) is not null);
do $$
declare t text;
begin
  foreach t in array array['personal','categorias','productos','proveedores','impuestos','documentos'] loop
    execute format('create policy crear on %I for insert to authenticated with check ((select privado.rol_actual()) = ''administradora'')', t);
    execute format('create policy editar on %I for update to authenticated using ((select privado.rol_actual()) = ''administradora'') with check ((select privado.rol_actual()) = ''administradora'')', t);
  end loop;
  foreach t in array array['pagos_planilla','gastos'] loop
    execute format('create policy crear on %I for insert to authenticated with check ((select privado.rol_actual()) = ''administradora'')', t);
  end loop;
end $$;
create policy editar on configuracion_fiscal for update to authenticated
  using ((select privado.rol_actual()) = 'administradora') with check ((select privado.rol_actual()) = 'administradora');

-- Archivos de documentos (Storage)
create policy documentos_admin_todo on storage.objects for all to authenticated
  using (bucket_id = 'documentos' and (select privado.rol_actual()) = 'administradora')
  with check (bucket_id = 'documentos' and (select privado.rol_actual()) = 'administradora');

drop function if exists public.rol_actual();

-- ---------------------------------------------------------------------
-- 16. Índices para las llaves foráneas (asesor de rendimiento)
-- ---------------------------------------------------------------------
create index if not exists cierres_caja_cajera_idx      on cierres_caja (cajera_id);
create index if not exists cierres_caja_revisado_idx    on cierres_caja (revisado_por);
create index if not exists cobros_cierre_idx            on cobros (cierre_id);
create index if not exists cobros_rango_idx             on cobros (rango_id);
create index if not exists cobros_anulado_por_idx       on cobros (anulado_por);
create index if not exists compra_detalle_compra_idx    on compra_detalle (compra_id);
create index if not exists compra_detalle_producto_idx  on compra_detalle (producto_id);
create index if not exists compras_registrado_idx       on compras (registrado_por);
create index if not exists compras_impuesto_idx         on compras (impuesto_id);
create index if not exists compras_anulado_por_idx      on compras (anulado_por);
create index if not exists documentos_subido_idx        on documentos (subido_por);
create index if not exists historial_producto_idx       on historial_precios (producto_id);
create index if not exists historial_cambiado_idx       on historial_precios (cambiado_por);
create index if not exists movimientos_compra_idx       on movimientos_inventario (compra_id);
create index if not exists movimientos_registrado_idx   on movimientos_inventario (registrado_por);
create index if not exists movimientos_pedido_idx       on movimientos_inventario (pedido_id);
create index if not exists pagos_registrado_idx         on pagos_planilla (registrado_por);
create index if not exists pedido_detalle_pedido_idx    on pedido_detalle (pedido_id);
create index if not exists pedido_detalle_producto_idx  on pedido_detalle (producto_id);
create index if not exists pedidos_atendido_idx         on pedidos (atendido_por);
create index if not exists pedidos_cliente_idx          on pedidos (cliente_id);
create index if not exists productos_categoria_idx      on productos (categoria_id);
create index if not exists productos_equivalente_idx    on productos (equivalente_id);
create index if not exists devoluciones_cobro_idx       on devoluciones (cobro_id);
create index if not exists devoluciones_cierre_idx      on devoluciones (cierre_id);
create index if not exists devoluciones_registrado_idx  on devoluciones (registrado_por);
create index if not exists devolucion_det_dev_idx       on devolucion_detalle (devolucion_id);
create index if not exists devolucion_det_detalle_idx   on devolucion_detalle (pedido_detalle_id);
create index if not exists devolucion_det_producto_idx  on devolucion_detalle (producto_id);
create index if not exists movimientos_caja_cierre_idx  on movimientos_caja (cierre_id);
create index if not exists movimientos_caja_reg_idx     on movimientos_caja (registrado_por);
create index if not exists gastos_registrado_idx        on gastos (registrado_por);
create index if not exists gastos_fecha_idx             on gastos (fecha);
create index if not exists rangos_cai_registrado_idx    on rangos_cai (registrado_por);
