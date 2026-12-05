-- =====================================================================
-- Migración 003: funciones para completar todos los módulos
-- (compras, pedidos, conteo físico, cierre de caja con conteo, reportes,
--  documentos en Storage). La administradora también puede usar las
--  pantallas de Atención al cliente y de Caja.
-- =====================================================================

-- ---------- Cierre de caja: lo contado contra lo esperado (5.5) ----------
alter table cierres_caja
  add column if not exists efectivo_contado      numeric(12,2),
  add column if not exists transferencia_contado numeric(12,2),
  add column if not exists tarjeta_contado       numeric(12,2),
  add column if not exists fondo_inicial         numeric(12,2) not null default 0;
-- Se permite más de un cierre por día (por ejemplo, cambio de turno).
alter table cierres_caja drop constraint if exists cierres_caja_fecha_cajera_id_key;

drop function if exists cerrar_caja();
create or replace function cerrar_caja(
  p_efectivo_contado numeric default null,
  p_transferencia_contado numeric default null,
  p_tarjeta_contado numeric default null,
  p_fondo_inicial numeric default 0,
  p_observaciones text default null
) returns bigint
language plpgsql security definer set search_path = public as $$
declare v_id bigint;
begin
  if rol_actual() is null or rol_actual() not in ('cajera', 'administradora') then
    raise exception 'Solo caja o la administradora pueden cerrar caja';
  end if;
  if not exists (select 1 from cobros where cajera_id = auth.uid() and cierre_id is null) then
    raise exception 'No hay cobros pendientes de cierre';
  end if;
  insert into cierres_caja (cajera_id, fondo_inicial, observaciones)
  values (auth.uid(), coalesce(p_fondo_inicial, 0), p_observaciones) returning id into v_id;
  update cobros set cierre_id = v_id where cajera_id = auth.uid() and cierre_id is null;
  update cierres_caja c set
    total_efectivo      = coalesce((select sum(total) from cobros where cierre_id = v_id and forma_pago = 'efectivo'), 0),
    total_transferencia = coalesce((select sum(total) from cobros where cierre_id = v_id and forma_pago = 'transferencia'), 0),
    total_tarjeta       = coalesce((select sum(total) from cobros where cierre_id = v_id and forma_pago = 'tarjeta'), 0),
    total               = coalesce((select sum(total) from cobros where cierre_id = v_id), 0)
  where c.id = v_id;
  update cierres_caja set
    efectivo_contado      = coalesce(p_efectivo_contado, total_efectivo),
    transferencia_contado = coalesce(p_transferencia_contado, total_transferencia),
    tarjeta_contado       = coalesce(p_tarjeta_contado, total_tarjeta)
  where id = v_id;
  return v_id;
end $$;
revoke execute on function cerrar_caja(numeric, numeric, numeric, numeric, text) from public, anon;
grant execute on function cerrar_caja(numeric, numeric, numeric, numeric, text) to authenticated;

-- ---------- Compras (2.4): factura + líneas en un solo paso ----------
create or replace function registrar_compra(
  p_proveedor_id bigint, p_numero_factura text, p_fecha date, p_impuesto_id bigint, p_lineas jsonb
) returns bigint
language plpgsql security invoker set search_path = public as $$
declare v_id bigint; l jsonb;
begin
  if rol_actual() is distinct from 'administradora' then
    raise exception 'Solo la administradora registra compras';
  end if;
  if coalesce(trim(p_numero_factura), '') = '' then raise exception 'Falta el número de factura'; end if;
  if p_lineas is null or jsonb_array_length(p_lineas) = 0 then
    raise exception 'La compra debe tener al menos un producto';
  end if;
  if exists (select 1 from compras where proveedor_id = p_proveedor_id and numero_factura = trim(p_numero_factura)) then
    raise exception 'Esa factura de ese proveedor ya fue registrada';
  end if;
  insert into compras (proveedor_id, numero_factura, fecha, impuesto_id, registrado_por)
  values (p_proveedor_id, trim(p_numero_factura), coalesce(p_fecha, current_date), p_impuesto_id, auth.uid())
  returning id into v_id;
  for l in select * from jsonb_array_elements(p_lineas) loop
    insert into compra_detalle (compra_id, producto_id, cantidad, costo_unitario)
    values (v_id, (l->>'producto_id')::bigint, (l->>'cantidad')::int, (l->>'costo_unitario')::numeric);
  end loop;
  return v_id;
end $$;
revoke execute on function registrar_compra(bigint, text, date, bigint, jsonb) from public, anon;
grant execute on function registrar_compra(bigint, text, date, bigint, jsonb) to authenticated;

-- ---------- Pedidos (4.1 a 4.5): valida disponibilidad y registra ----------
create or replace function crear_pedido(
  p_cliente_id bigint, p_cliente_nombre text, p_lineas jsonb
) returns bigint
language plpgsql security invoker set search_path = public as $$
declare v_id bigint; l jsonb; v_nombre text; v_hay int;
begin
  if rol_actual() is null or rol_actual() not in ('atencion_cliente', 'administradora') then
    raise exception 'Solo atención al cliente o la administradora registran pedidos';
  end if;
  if p_lineas is null or jsonb_array_length(p_lineas) = 0 then
    raise exception 'El pedido no tiene productos';
  end if;
  for l in select * from jsonb_array_elements(p_lineas) loop
    v_nombre := null; v_hay := 0;
    select p.nombre, coalesce(e.cantidad, 0) into v_nombre, v_hay
      from productos p left join existencias e on e.producto_id = p.id
     where p.id = (l->>'producto_id')::bigint and p.activo;
    if v_nombre is null then raise exception 'Un producto del pedido no existe o está inactivo'; end if;
    if (l->>'cantidad')::int > v_hay then
      raise exception 'No hay suficiente "%": pidió %, hay %', v_nombre, (l->>'cantidad')::int, v_hay;
    end if;
  end loop;
  insert into pedidos (cliente_id, cliente_nombre, atendido_por, estado)
  values (p_cliente_id, nullif(trim(coalesce(p_cliente_nombre, '')), ''), auth.uid(), 'pendiente')
  returning id into v_id;
  for l in select * from jsonb_array_elements(p_lineas) loop
    -- el precio (individual o por mayor) lo pone el trigger preparar_linea_pedido
    insert into pedido_detalle (pedido_id, producto_id, cantidad, tipo_precio, precio_unitario)
    values (v_id, (l->>'producto_id')::bigint, (l->>'cantidad')::int, 'individual', 0);
  end loop;
  return v_id;
end $$;
revoke execute on function crear_pedido(bigint, text, jsonb) from public, anon;
grant execute on function crear_pedido(bigint, text, jsonb) to authenticated;

-- Atención al cliente y caja pueden cancelar un pedido pendiente.
drop policy if exists ac_c_cancelar_pedido on pedidos;
create policy ac_c_cancelar_pedido on pedidos for update to authenticated
  using (rol_actual() in ('atencion_cliente', 'cajera') and estado = 'pendiente')
  with check (estado = 'cancelado');

-- ---------- Inventario (3.1 a 3.5): conteo físico ----------
create or replace function registrar_conteo(p_lineas jsonb, p_nota text default null)
returns table (producto_id bigint, nombre text, registrado int, contado int, diferencia int)
language plpgsql security invoker set search_path = public as $$
#variable_conflict use_column
declare l jsonb; v_reg int; v_cont int; v_pid bigint;
begin
  if rol_actual() is distinct from 'administradora' then
    raise exception 'Solo la administradora registra el conteo físico';
  end if;
  for l in select * from jsonb_array_elements(p_lineas) loop
    v_pid  := (l->>'producto_id')::bigint;
    v_cont := (l->>'cantidad')::int;
    if v_cont < 0 then raise exception 'La cantidad contada no puede ser negativa'; end if;
    select e.cantidad into v_reg from existencias e where e.producto_id = v_pid;
    if v_cont <> coalesce(v_reg, 0) then
      insert into movimientos_inventario (producto_id, tipo, cantidad, nota, registrado_por)
      values (v_pid, 'ajuste_conteo', v_cont - coalesce(v_reg, 0), coalesce(p_nota, 'Conteo físico'), auth.uid());
    end if;
    producto_id := v_pid;
    select p.nombre into nombre from productos p where p.id = v_pid;
    registrado := coalesce(v_reg, 0); contado := v_cont; diferencia := v_cont - coalesce(v_reg, 0);
    return next;
  end loop;
end $$;
revoke execute on function registrar_conteo(jsonb, text) from public, anon;
grant execute on function registrar_conteo(jsonb, text) to authenticated;

-- ---------- Reportes (7.1 a 7.5): todo el período en una consulta ----------
create or replace function reporte_periodo(p_desde date, p_hasta date) returns jsonb
language plpgsql security invoker stable set search_path = public as $$
declare r jsonb;
begin
  if rol_actual() is distinct from 'administradora' then
    raise exception 'Solo la administradora ve los reportes';
  end if;
  if p_desde > p_hasta then raise exception 'La fecha inicial es mayor que la final'; end if;
  with
  co as (select * from cobros where cobrado_en::date between p_desde and p_hasta),
  cp as (select * from compras where fecha between p_desde and p_hasta),
  pl as (select * from pagos_planilla where fecha_pago between p_desde and p_hasta),
  dias as (select generate_series(p_desde, p_hasta, interval '1 day')::date dia)
  select jsonb_build_object(
    'ventas',    coalesce((select sum(total) from co), 0),
    'num_ventas', (select count(*) from co),
    'compras',   coalesce((select sum(total) from cp), 0),
    'num_compras', (select count(*) from cp),
    'planilla',  coalesce((select sum(monto) from pl), 0),
    'costo_vendido', coalesce((
        select sum(d.cantidad * coalesce((
          select cd.costo_unitario from compra_detalle cd join compras c on c.id = cd.compra_id
           where cd.producto_id = d.producto_id order by c.fecha desc, cd.id desc limit 1), 0))
          from co join pedido_detalle d on d.pedido_id = co.pedido_id), 0),
    'por_dia', (select coalesce(jsonb_agg(jsonb_build_object(
        'dia', dias.dia,
        'ventas', coalesce((select sum(total) from co where co.cobrado_en::date = dias.dia), 0),
        'compras', coalesce((select sum(total) from cp where cp.fecha = dias.dia), 0)) order by dias.dia), '[]')
        from dias),
    'por_forma_pago', (select coalesce(jsonb_agg(x), '[]') from (
        select forma_pago, count(*) cantidad, sum(total) total from co group by forma_pago order by 3 desc) x),
    'top_productos', (select coalesce(jsonb_agg(x), '[]') from (
        select p.nombre, sum(d.cantidad) cantidad, sum(d.subtotal) total
          from co join pedido_detalle d on d.pedido_id = co.pedido_id join productos p on p.id = d.producto_id
         group by p.nombre order by 3 desc limit 10) x),
    'compras_proveedor', (select coalesce(jsonb_agg(x), '[]') from (
        select pr.nombre, count(*) facturas, sum(cp.total) total
          from cp join proveedores pr on pr.id = cp.proveedor_id group by pr.nombre order by 3 desc) x),
    'cierres', (select coalesce(jsonb_agg(x order by x.fecha desc), '[]') from (
        select c.id, c.fecha, pe.nombre cajera, c.total, c.estado,
               coalesce(c.efectivo_contado, c.total_efectivo) + coalesce(c.transferencia_contado, c.total_transferencia)
               + coalesce(c.tarjeta_contado, c.total_tarjeta) - c.total diferencia
          from cierres_caja c join personal pe on pe.id = c.cajera_id
         where c.fecha between p_desde and p_hasta) x),
    'existencias_bajas', (select coalesce(jsonb_agg(x), '[]') from (
        select nombre, cantidad, stock_minimo from reporte_existencias_bajas order by cantidad) x),
    'valor_inventario', coalesce((
        select sum(e.cantidad * p.precio_individual) from existencias e join productos p on p.id = e.producto_id
         where p.activo and e.cantidad > 0), 0)
  ) into r;
  return r || jsonb_build_object(
    'ganancia', (r->>'ventas')::numeric - (r->>'compras')::numeric - (r->>'planilla')::numeric);
end $$;
revoke execute on function reporte_periodo(date, date) from public, anon;
grant execute on function reporte_periodo(date, date) to authenticated;

-- ---------- Documentos (6.4): archivos en Supabase Storage ----------
insert into storage.buckets (id, name, public)
values ('documentos', 'documentos', false)
on conflict (id) do nothing;

drop policy if exists documentos_admin_todo on storage.objects;
create policy documentos_admin_todo on storage.objects for all to authenticated
  using (bucket_id = 'documentos' and public.rol_actual() = 'administradora')
  with check (bucket_id = 'documentos' and public.rol_actual() = 'administradora');

-- Índices para las consultas más frecuentes.
create index if not exists cobros_cobrado_en_idx on cobros (cobrado_en);
create index if not exists cobros_cajera_cierre_idx on cobros (cajera_id, cierre_id);
create index if not exists pedidos_estado_idx on pedidos (estado, creado_en);
create index if not exists movimientos_producto_idx on movimientos_inventario (producto_id, creado_en);
create index if not exists compras_fecha_idx on compras (fecha);

-- Fechas y "hoy" en la hora de Honduras (cierres, reportes, ventas del día).
alter database postgres set timezone to 'America/Tegucigalpa';
