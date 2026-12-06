-- =====================================================================
-- Migración 007: auditoría de seguridad (diciembre 2026)
--   1. El costo de los productos solo lo ve la administradora, también si
--      alguien consulta la base directamente con su sesión (sin pasar por el
--      sistema). Antes la cajera y atención al cliente podían leer
--      productos.costo_promedio y el costo de cada venta.
--   2. La ganancia mensual se consulta con una función que exige el rol.
--   3. Archivos de documentos: máximo 10 MB y solo PDF, imágenes, Word y Excel.
--   4. Las tablas y funciones que se creen en el futuro no quedan abiertas
--      para visitantes sin sesión (anon).
--
-- IMPORTANTE para migraciones futuras: no usar
--   "grant select on all tables in schema public to authenticated"
-- porque volvería a mostrar las columnas de costo. Dar permisos tabla por tabla.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Columnas de costo ocultas (permiso por columna)
-- ---------------------------------------------------------------------
do $$
declare t text; cols text;
begin
  foreach t in array array['productos', 'pedido_detalle', 'devolucion_detalle'] loop
    execute format('revoke select on public.%I from authenticated, anon', t);
    select string_agg(quote_ident(column_name), ', ' order by ordinal_position) into cols
      from information_schema.columns
     where table_schema = 'public' and table_name = t
       and column_name not in ('costo_promedio', 'costo_unitario');
    execute format('grant select (%s) on public.%I to authenticated', cols, t);
  end loop;
end $$;

-- La administradora lee los costos con esta función.
create or replace function costos_productos() returns table (id bigint, costo_promedio numeric)
language sql stable security definer set search_path = public as $$
  select p.id, p.costo_promedio from productos p
   where privado.exigir_rol('administradora') is not null
$$;
revoke execute on function costos_productos() from public, anon;
grant execute on function costos_productos() to authenticated;

-- ---------------------------------------------------------------------
-- 2. Ganancia mensual (la vista lee costos: se consulta solo con esta función)
-- ---------------------------------------------------------------------
revoke all on reporte_ganancia_mensual from authenticated, anon;

create or replace function ganancia_mensual(p_meses int default 12) returns setof reporte_ganancia_mensual
language sql stable security definer set search_path = public as $$
  select g.* from reporte_ganancia_mensual g
   where privado.exigir_rol('administradora') is not null
   order by g.mes desc
   limit least(greatest(coalesce(p_meses, 12), 1), 60)
$$;
revoke execute on function ganancia_mensual(int) from public, anon;
grant execute on function ganancia_mensual(int) to authenticated;

-- ---------------------------------------------------------------------
-- 3. Límites de los archivos de documentos (Supabase Storage)
-- ---------------------------------------------------------------------
do $$
begin
  if exists (select 1 from information_schema.columns
              where table_schema = 'storage' and table_name = 'buckets' and column_name = 'allowed_mime_types') then
    update storage.buckets
       set public = false,
           file_size_limit = 10485760,
           allowed_mime_types = array[
             'application/pdf', 'image/jpeg', 'image/png', 'image/webp',
             'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
             'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet']
     where id = 'documentos';
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 4. Lo que se cree en el futuro no queda abierto para "anon"
-- ---------------------------------------------------------------------
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke all on sequences from anon;
alter default privileges in schema public revoke execute on functions from anon, public;
