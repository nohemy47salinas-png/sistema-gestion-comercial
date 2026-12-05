-- =====================================================================
-- Migración 004: nuevos valores de listas (deben ir en su propia migración,
-- porque PostgreSQL no deja usarlos en la misma transacción en que se crean).
-- =====================================================================
alter type estado_pedido   add value if not exists 'anulado';
alter type tipo_precio     add value if not exists 'oferta';
alter type tipo_movimiento add value if not exists 'anulacion_venta';
alter type tipo_movimiento add value if not exists 'devolucion';
alter type tipo_movimiento add value if not exists 'anulacion_compra';
alter type estado_cierre   add value if not exists 'abierto';

do $$ begin
  create type tipo_impuesto as enum ('exento', 'gravado_15', 'gravado_18');
exception when duplicate_object then null; end $$;
