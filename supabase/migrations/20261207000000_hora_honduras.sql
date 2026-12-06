-- =====================================================================
-- Migración 006: la base trabaja con la hora de Honduras.
-- Sin esto, Supabase usa la hora UTC (6 horas adelante) y una venta de las
-- 7 de la noche quedaba en el reporte del día siguiente; también afecta la
-- fecha de los cierres, el vencimiento de ofertas y del CAI.
-- =====================================================================
do $$
begin
  execute format('alter database %I set timezone to %L', current_database(), 'America/Tegucigalpa');
end $$;
-- Aplica también a esta sesión (el resto de conexiones lo toman al reconectarse).
set timezone to 'America/Tegucigalpa';
