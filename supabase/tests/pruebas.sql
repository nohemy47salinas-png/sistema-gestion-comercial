-- =====================================================================
-- Pruebas de la base de datos: un día de trabajo completo con los 3 roles.
-- Se ejecutan con:  supabase/tests/correr.sh   (necesita PostgreSQL)
-- Si algo falla, el script se detiene y muestra qué regla no se cumplió.
-- =====================================================================
\set ON_ERROR_STOP 1
\set QUIET 1
\pset tuples_only on
\pset format unaligned

create schema pruebas;
grant usage on schema pruebas to authenticated;
create function pruebas.ok(cond boolean, msg text) returns void language plpgsql as $$
begin
  if cond is distinct from true then raise exception 'FALLÓ: %', msg; end if;
  raise notice 'ok - %', msg;
end $$;
-- Ejecuta SQL y exige que falle con un mensaje que contenga el texto esperado.
create function pruebas.falla(sql text, esperado text, msg text) returns void language plpgsql as $$
begin
  execute sql;
  raise exception 'FALLÓ: % (se esperaba un error)', msg;
exception when others then
  if sqlerrm like 'FALLÓ:%' then raise; end if;
  if position(lower(esperado) in lower(sqlerrm)) = 0 then
    raise exception 'FALLÓ: % (error distinto: %)', msg, sqlerrm;
  end if;
  raise notice 'ok - % (%)', msg, sqlerrm;
end $$;
grant execute on all functions in schema pruebas to authenticated;
create table pruebas.ids (clave text primary key, valor bigint);
grant all on pruebas.ids to authenticated;

-- Usuarios
insert into auth.users values
  ('00000000-0000-0000-0000-00000000000a', 'admin@x.hn'),
  ('00000000-0000-0000-0000-00000000000c', 'caja@x.hn'),
  ('00000000-0000-0000-0000-0000000000ac', 'atencion@x.hn'),
  ('00000000-0000-0000-0000-0000000000c2', 'caja2@x.hn');
insert into personal (id, nombre, rol) values
  ('00000000-0000-0000-0000-00000000000a', 'Admin', 'administradora'),
  ('00000000-0000-0000-0000-00000000000c', 'Cajera', 'cajera'),
  ('00000000-0000-0000-0000-0000000000ac', 'Atención', 'atencion_cliente'),
  ('00000000-0000-0000-0000-0000000000c2', 'Cajera 2', 'cajera');

-- ===================== Administradora =====================
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);

select pruebas.ok(current_setting('TimeZone') = 'America/Tegucigalpa', 'la base usa la hora de Honduras');
select pruebas.falla($$select registrar_rango_cai('MAL', '000', '002', '01', 1, 10, current_date + 30)$$, 'check', 'CAI con formato inválido se rechaza');
select pruebas.falla($$update configuracion_fiscal set rtn = '123' where id = 1$$, 'check', 'RTN de la bodega debe tener 14 dígitos');
update configuracion_fiscal set rtn = '12011972000951', direccion = 'Bo. La Merced, La Paz', telefonos = '2774-1192 / 9567-7320' where id = 1;
select registrar_rango_cai('50BBF0-952C74-9D34E0-6D8E03-0909A3-D1', '000', '002', '01', 4001, 4003, current_date + 30);
select pruebas.ok((estado_facturacion()->>'siguiente') = '000-002-01-00004001', 'siguiente factura 000-002-01-00004001');
select pruebas.falla($$select registrar_rango_cai('50BBF0-952C74-9D34E0-6D8E03-0909A3-D2', '000', '002', '01', 4002, 5000, current_date + 30)$$, 'cruza', 'rangos que se cruzan se rechazan');

insert into categorias (nombre) values ('Abarrotes');
insert into productos (nombre, precio_individual, precio_mayor, cantidad_minima_mayor, stock_minimo, tipo_impuesto)
values ('Arroz 1 lb', 23.00, 20.00, 12, 5, 'exento'),
       ('Gaseosa 600 ml', 25.00, 23.00, 12, 5, 'gravado_15'),
       ('Cerveza', 46.00, 40.00, 12, 5, 'gravado_18');
select pruebas.falla($$insert into productos (nombre, precio_individual, precio_mayor) values ('Malo', 10, 12)$$, 'check', 'precio por mayor no puede ser mayor que el individual');
insert into pruebas.ids select 'arroz', id from productos where nombre = 'Arroz 1 lb';
insert into pruebas.ids select 'gaseosa', id from productos where nombre = 'Gaseosa 600 ml';
insert into pruebas.ids select 'cerveza', id from productos where nombre = 'Cerveza';

insert into proveedores (nombre, rtn) values ('Distribuidora', '08019999999999');
select pruebas.falla($$insert into proveedores (nombre, rtn) values ('X', '0801')$$, 'check', 'RTN del proveedor debe tener 14 dígitos');
select registrar_compra((select id from proveedores limit 1), 'F-001', current_date, jsonb_build_array(
  jsonb_build_object('producto_id', (select valor from pruebas.ids where clave='arroz'), 'cantidad', 10, 'costo_unitario', 15, 'tipo_impuesto', 'exento'),
  jsonb_build_object('producto_id', (select valor from pruebas.ids where clave='gaseosa'), 'cantidad', 10, 'costo_unitario', 16),
  jsonb_build_object('producto_id', (select valor from pruebas.ids where clave='cerveza'), 'cantidad', 5, 'costo_unitario', 30)));
select registrar_compra((select id from proveedores limit 1), 'F-002', current_date, jsonb_build_array(
  jsonb_build_object('producto_id', (select valor from pruebas.ids where clave='arroz'), 'cantidad', 10, 'costo_unitario', 17)));
select pruebas.ok((select c.costo_promedio from costos_productos() c join productos p using (id) where p.nombre = 'Arroz 1 lb') = 16, 'costo promedio del arroz = (10×15 + 10×17)/20 = 16');
select pruebas.ok((select cantidad from existencias e join productos p on p.id = e.producto_id where p.nombre = 'Arroz 1 lb') = 20, 'existencia del arroz = 20');
select pruebas.ok((select impuesto from compras where numero_factura = 'F-001') = round(10*16*0.15 + 5*30*0.18, 2), 'ISV de compra calculado por línea (15% y 18%)');
select pruebas.falla($$select registrar_compra((select id from proveedores limit 1), 'F-001', current_date, '[{"producto_id":1,"cantidad":1,"costo_unitario":1}]')$$, 'ya fue registrada', 'factura de compra duplicada se rechaza');
select pruebas.falla($$delete from compras$$, 'permission denied', 'nadie puede borrar compras');

-- ===================== Atención al cliente =====================
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000ac', false);
select pruebas.falla($$insert into pedidos (atendido_por) values (auth.uid())$$, 'permission denied', 'no se pueden crear pedidos saltándose las validaciones');
select pruebas.falla($$select registrar_compra(1, 'X', current_date, '[]')$$, 'permiso', 'atención al cliente no registra compras');
insert into pruebas.ids select 'p1', crear_pedido(null, 'Juan', jsonb_build_array(
  jsonb_build_object('producto_id', (select valor from pruebas.ids where clave='arroz'), 'cantidad', 12),
  jsonb_build_object('producto_id', (select valor from pruebas.ids where clave='gaseosa'), 'cantidad', 2),
  jsonb_build_object('producto_id', (select valor from pruebas.ids where clave='cerveza'), 'cantidad', 1)));
-- Segundo pedido con el mismo arroz: se puede registrar (hay 20), pero al cobrar los dos no alcanza.
insert into pruebas.ids select 'p2', crear_pedido(null, null, jsonb_build_array(
  jsonb_build_object('producto_id', (select valor from pruebas.ids where clave='arroz'), 'cantidad', 10)));
select pruebas.falla($$select crear_pedido(null, null, '[{"producto_id":1,"cantidad":999}]')$$, 'no hay suficiente', 'pedido con más de lo que hay se rechaza');
select pruebas.ok((select total from pedidos where id = (select valor from pruebas.ids where clave='p1')) = 12*20 + 2*25 + 46,
  'total del pedido con precio por mayor en el arroz (12×20 + 2×25 + 46 = 336)');
select pruebas.ok((select descuento from pedido_detalle where pedido_id = (select valor from pruebas.ids where clave='p1') and cantidad = 12) = 36,
  'descuento por mayor del arroz = 12×(23−20) = 36');

-- ===================== Caja =====================
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', false);
select pruebas.falla($$select cobrar((select valor from pruebas.ids where clave='p1'), 'efectivo', 400)$$, 'abre la caja', 'no se cobra sin abrir caja');
select abrir_caja(500);
select pruebas.falla($$select abrir_caja(100)$$, 'ya tienes', 'no se abren dos cajas a la vez');
select pruebas.falla($$select cobrar((select valor from pruebas.ids where clave='p1'), 'efectivo', 300)$$, 'menor al total', 'efectivo insuficiente se rechaza');
select pruebas.falla($$select cobrar((select valor from pruebas.ids where clave='p1'), 'tarjeta', 0)$$, 'referencia', 'tarjeta sin voucher se rechaza');
select pruebas.falla($$select cobrar((select valor from pruebas.ids where clave='p1'), 'efectivo', 400, null, '123')$$, '14 números', 'RTN de cliente inválido se rechaza');
insert into pruebas.ids select 'c1', cobrar((select valor from pruebas.ids where clave='p1'), 'efectivo', 400, null, '0801-1990-12345 6');
select pruebas.ok((select factura from cobros where id = (select valor from pruebas.ids where clave='c1')) = '000-002-01-00004001', 'primera factura 000-002-01-00004001');
select pruebas.ok((select cliente_rtn from cobros where id = (select valor from pruebas.ids where clave='c1')) = '08011990123456', 'RTN del cliente se guarda solo con números');
select pruebas.ok((select exento = 240 and gravado_15 = round(50/1.15, 2) and isv_15 = 50 - round(50/1.15, 2)
                      and gravado_18 = round(46/1.18, 2) and isv_18 = 46 - round(46/1.18, 2) and total = 336 and cambio = 64
                      and descuentos = 36 and subtotal = exento + gravado_15 + gravado_18
                    from cobros where id = (select valor from pruebas.ids where clave='c1')), 'desglose SAR: exento, gravado 15/18, ISV 15/18, total y cambio');
select pruebas.ok((select emisor->>'rango_final' from cobros where id = (select valor from pruebas.ids where clave='c1')) = '000-002-01-00004003', 'la factura guarda el rango autorizado');
select pruebas.falla($$select cobrar((select valor from pruebas.ids where clave='p1'), 'efectivo', 400)$$, 'ya fue cobrado', 'un pedido no se cobra dos veces');
select pruebas.falla($$select cobrar((select valor from pruebas.ids where clave='p2'), 'efectivo', 400)$$, 'ya no hay suficiente', 'al cobrar se revisan existencias otra vez (no quedan negativas)');
select pruebas.ok((select cantidad from existencias e join productos p on p.id = e.producto_id where p.nombre = 'Arroz 1 lb') = 8, 'existencias bajan solo al cobrar (20 − 12 = 8)');
select pruebas.falla($$delete from cobros$$, 'permission denied', 'nadie puede borrar cobros');
select pruebas.falla($$update cobros set total = 1$$, 'permission denied', 'nadie puede cambiar un cobro');
select pruebas.falla($$update pedidos set estado = 'cancelado', total = 1$$, 'permission denied', 'caja no puede cambiar pedidos directamente');

-- Devolución parcial de 2 arroces y anulación de otra factura
select pruebas.falla($$select registrar_devolucion((select valor from pruebas.ids where clave='c1'), '[]', 'cliente devolvió')$$, 'al menos un producto', 'devolución vacía se rechaza');
select registrar_devolucion((select valor from pruebas.ids where clave='c1'),
  jsonb_build_array(jsonb_build_object('detalle_id', (select id from pedido_detalle where pedido_id = (select valor from pruebas.ids where clave='p1') and cantidad = 12), 'cantidad', 2)),
  'Bolsa rota', true);
select pruebas.ok((select total from devoluciones limit 1) = 40, 'devolución de 2 arroces a 20 = L 40');
select pruebas.ok((select cantidad from existencias e join productos p on p.id = e.producto_id where p.nombre = 'Arroz 1 lb') = 10, 'la devolución regresa el arroz al inventario');
select pruebas.falla($$select anular_factura((select valor from pruebas.ids where clave='c1'), 'error de caja')$$, 'devoluciones', 'factura con devolución no se anula');

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000ac', false);
insert into pruebas.ids select 'p3', crear_pedido(null, null, jsonb_build_array(
  jsonb_build_object('producto_id', (select valor from pruebas.ids where clave='gaseosa'), 'cantidad', 3)));
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', false);
insert into pruebas.ids select 'c3', cobrar((select valor from pruebas.ids where clave='p3'), 'tarjeta', 0, 'VOUCHER-1');
select pruebas.ok((select factura from cobros where id = (select valor from pruebas.ids where clave='c3')) = '000-002-01-00004002', 'correlativo sin saltos: 00004002');
select pruebas.falla($$select anular_factura((select valor from pruebas.ids where clave='c3'), 'x')$$, 'motivo', 'anular exige motivo');
select anular_factura((select valor from pruebas.ids where clave='c3'), 'Cliente se arrepintió');
select pruebas.ok((select estado from cobros where id = (select valor from pruebas.ids where clave='c3')) = 'anulada', 'la factura anulada se conserva (no se borra)');
select pruebas.ok((select cantidad from existencias e join productos p on p.id = e.producto_id where p.nombre = 'Gaseosa 600 ml') = 8, 'anular regresa las gaseosas (10 − 2 − 3 + 3 = 8)');

-- Exonerado: paga sin ISV
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000ac', false);
insert into pruebas.ids select 'p4', crear_pedido(null, null, jsonb_build_array(
  jsonb_build_object('producto_id', (select valor from pruebas.ids where clave='gaseosa'), 'cantidad', 1)));
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', false);
insert into pruebas.ids select 'c4', cobrar((select valor from pruebas.ids where clave='p4'), 'efectivo', 25, null, null, 'Escuela', null, 'REG-EXO-1');
select pruebas.ok((select total = round(25/1.15, 2) and exonerado = round(25/1.15, 2) and isv_15 = 0 from cobros where id = (select valor from pruebas.ids where clave='c4')), 'cliente exonerado paga sin ISV');
select pruebas.falla($$select cobrar((select valor from pruebas.ids where clave='p2'), 'efectivo', 999)$$, 'se terminaron', 'al terminarse el rango del CAI no se factura');

-- Retiro y cierre
select registrar_movimiento_caja('retiro', 100, 'Depósito al banco');
select pruebas.falla($$select cerrar_caja(null, 0, 0)$$, 'aunque sea 0', 'el cierre exige contar el efectivo');
-- esperado = fondo 500 + efectivo (336 + 21.74) − devolución 40 − retiro 100 = 717.74; contó 710 → faltan 7.74
select cerrar_caja(710, 0, 0, 'Faltó cambio');
select pruebas.ok((select efectivo_esperado = 500 + 336 + round(25/1.15, 2) - 40 - 100 and diferencia = 710 - (500 + 336 + round(25/1.15, 2) - 40 - 100)
                     and total_anulado = 75 and estado = 'pendiente_revision' from cierres_caja limit 1), 'cierre: esperado incluye fondo, devoluciones y retiros; marca el faltante');

-- Otra cajera no ve el cierre de la primera
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c2', false);
select pruebas.ok((select count(*) from cierres_caja) = 0, 'cada cajera ve solo sus cierres');
select pruebas.falla($$select anular_factura((select valor from pruebas.ids where clave='c4'), 'no es mía la factura')$$, 'tu caja abierta', 'una cajera no anula facturas de otra');

-- ===================== Administradora: reportes =====================
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
select pruebas.falla($$delete from cierres_caja$$, 'permission denied', 'ni la administradora borra cierres');
select revisar_cierre((select id from cierres_caja limit 1), 'con_observaciones', 'Revisar el faltante');
insert into gastos (categoria, monto, registrado_por) values ('Energía', 50, auth.uid());
do $$
declare r jsonb := reporte_periodo(current_date, current_date);
  v_ventas numeric := 336 + round(25/1.15, 2);
  v_sin_isv numeric := (240 + round(50/1.15, 2) + round(46/1.18, 2)) + round(25/1.15, 2) - 40;   -- menos devolución (exenta)
  v_costo numeric := (12*16 + 2*16 + 1*30) + 1*16 - 2*16;
begin
  perform pruebas.ok((r->>'ventas')::numeric = v_ventas, 'reporte: ventas vigentes (sin la anulada)');
  perform pruebas.ok((r->>'ventas_sin_isv')::numeric = v_sin_isv, 'reporte: ventas sin ISV y sin devoluciones');
  perform pruebas.ok((r->>'costo_vendido')::numeric = v_costo, 'reporte: costo de lo vendido con costo promedio');
  perform pruebas.ok((r->>'ganancia_bruta')::numeric = v_sin_isv - v_costo, 'reporte: ganancia bruta = ventas sin ISV − costo');
  perform pruebas.ok((r->>'ganancia')::numeric = v_sin_isv - v_costo - 50, 'reporte: ganancia neta resta gastos, NO las compras');
  perform pruebas.ok((r->>'anuladas')::int = 1, 'reporte: cuenta las facturas anuladas');
end $$;
select pruebas.ok((select count(*) from ganancia_mensual()) >= 1, 'la administradora ve la ganancia mensual');
select pruebas.falla($$select costo_promedio from productos$$, 'permission denied', 'ni con sesión de administradora se lee el costo directo de la tabla (usa costos_productos)');

-- ===================== Costos ocultos para los otros roles =====================
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', false);
select pruebas.falla($$select costo_promedio from productos$$, 'permission denied', 'la cajera no lee el costo de los productos');
select pruebas.falla($$select * from pedido_detalle$$, 'permission denied', 'la cajera no lee el costo de las ventas');
select pruebas.falla($$select costo_unitario from devolucion_detalle$$, 'permission denied', 'la cajera no lee el costo de las devoluciones');
select pruebas.falla($$select * from costos_productos()$$, 'permiso', 'la cajera no usa costos_productos');
select pruebas.falla($$select * from ganancia_mensual()$$, 'permiso', 'la cajera no ve la ganancia mensual');
select pruebas.falla($$select * from reporte_ganancia_mensual$$, 'permission denied', 'la vista de ganancia no se lee directo');
select pruebas.ok((select count(*) from productos where nombre = 'Arroz 1 lb') = 1, 'la cajera sí ve el catálogo (sin costo)');
select pruebas.ok((select count(*) from pedido_detalle where precio_unitario > 0) > 0, 'la cajera sí ve las líneas de pedido (sin costo)');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000ac', false);
select pruebas.falla($$select costo_promedio from productos$$, 'permission denied', 'atención al cliente no lee el costo de los productos');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);

select pruebas.ok((select count(*) from libro_ventas(current_date, current_date)) = 3, 'libro de ventas incluye las 3 facturas (también la anulada)');
select pruebas.ok((select count(*) from bitacora where tabla = 'cobros' and accion = 'update') >= 1, 'la bitácora registra la anulación');
select pruebas.ok((select count(*) from bitacora where tabla = 'configuracion_fiscal') >= 1, 'la bitácora registra cambios de datos fiscales');

-- Anular compra: no se puede si ya se vendió de ella
select pruebas.falla($$select anular_compra((select id from compras where numero_factura = 'F-001'), 'error de digitación')$$, 'ya se vendieron', 'no se anula una compra cuya mercadería ya se vendió');
select anular_compra((select id from compras where numero_factura = 'F-002'), 'Factura duplicada');
select pruebas.ok((select cantidad from existencias e join productos p on p.id = e.producto_id where p.nombre = 'Arroz 1 lb') = 0, 'anular compra saca el arroz del inventario');

reset role;
\echo 'TODAS LAS PRUEBAS PASARON'
