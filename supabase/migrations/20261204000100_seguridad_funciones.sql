-- Migración 002: ajustes de seguridad recomendados por Supabase (advisors).

-- Fija search_path en funciones de triggers.
alter function crear_existencia()          set search_path = public;
alter function guardar_historial_precio()  set search_path = public;
alter function aplicar_movimiento()        set search_path = public;
alter function preparar_linea_pedido()     set search_path = public;

-- Las funciones de triggers no deben llamarse desde la API.
revoke execute on function despues_de_cobro()   from public, anon, authenticated;
revoke execute on function entrada_por_compra() from public, anon, authenticated;
revoke execute on function registrar_cobro()    from public, anon, authenticated;
revoke execute on function total_pedido()       from public, anon, authenticated;

-- rol_actual() solo para usuarios con sesión (lo usan los permisos).
revoke execute on function rol_actual() from public, anon;
grant  execute on function rol_actual() to authenticated;
