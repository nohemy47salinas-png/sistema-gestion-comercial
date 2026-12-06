/**
 * Columnas que se pueden leer directamente de la base.
 * Los costos (productos.costo_promedio y pedido_detalle.costo_unitario) están
 * ocultos con permisos por columna: solo la administradora los obtiene, con la
 * función costos_productos(). Por eso aquí no se usa "*" en esas tablas.
 */
export const COLUMNAS_PRODUCTO =
  'id, codigo, nombre, categoria_id, unidad, precio_individual, precio_mayor, cantidad_minima_mayor, stock_minimo, activo, creado_en, actualizado_en, tipo_impuesto, precio_oferta, oferta_hasta, equivalente_id, proxima_llegada';

export const COLUMNAS_LINEA_PEDIDO =
  'id, pedido_id, producto_id, cantidad, tipo_precio, precio_unitario, subtotal, precio_lista, tipo_impuesto, descuento, base, isv, cantidad_devuelta';
