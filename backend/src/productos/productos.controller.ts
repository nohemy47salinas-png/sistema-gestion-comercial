import { BadRequestException, Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { AuthGuard, Roles, type RequestConUsuario } from '../auth/auth.guard.js';
import { COLUMNAS_PRODUCTO } from '../comun/columnas.js';
import { dineroOpcional, fechaValida, numeroPositivo, ok, requerido, solo } from '../comun/util.js';

const CAMPOS = [
  'codigo', 'nombre', 'categoria_id', 'unidad', 'precio_individual', 'precio_mayor',
  'cantidad_minima_mayor', 'stock_minimo', 'activo', 'tipo_impuesto', 'costo_promedio', 'precio_oferta',
  'oferta_hasta', 'equivalente_id', 'proxima_llegada',
];
const IMPUESTOS = ['exento', 'gravado_15', 'gravado_18'];

/** 1.1 Valida nombre y precios (individual y por mayor). */
function validarProducto(body: Record<string, unknown>, parcial = false) {
  const p = solo(body, CAMPOS) as Record<string, unknown>;
  if (!parcial || 'nombre' in p) requerido(p.nombre, 'el nombre del producto');
  if (typeof p.nombre === 'string') p.nombre = p.nombre.trim();
  if (p.codigo === '') p.codigo = null;
  if (p.categoria_id === '' || p.categoria_id === 0) p.categoria_id = null;
  if (!parcial || 'precio_individual' in p) p.precio_individual = numeroPositivo(p.precio_individual, 'El precio individual');
  if (!parcial || 'precio_mayor' in p) p.precio_mayor = numeroPositivo(p.precio_mayor, 'El precio por mayor');
  if (p.precio_individual !== undefined && p.precio_mayor !== undefined && Number(p.precio_mayor) > Number(p.precio_individual))
    throw new BadRequestException('El precio por mayor no puede ser mayor que el precio individual');
  if (p.cantidad_minima_mayor !== undefined) p.cantidad_minima_mayor = numeroPositivo(p.cantidad_minima_mayor, 'La cantidad mínima por mayor');
  if (p.stock_minimo !== undefined) p.stock_minimo = numeroPositivo(p.stock_minimo, 'El stock mínimo', true);
  if (p.tipo_impuesto !== undefined && !IMPUESTOS.includes(String(p.tipo_impuesto)))
    throw new BadRequestException('Elige el impuesto del producto: exento, 15 % o 18 %');
  if (p.costo_promedio !== undefined) p.costo_promedio = dineroOpcional(p.costo_promedio, 'El costo') ?? 0;
  if ('precio_oferta' in p) p.precio_oferta = dineroOpcional(p.precio_oferta, 'El precio de oferta') || null;
  if (p.precio_oferta && p.precio_individual !== undefined && Number(p.precio_oferta) >= Number(p.precio_individual))
    throw new BadRequestException('El precio de oferta debe ser menor que el precio individual');
  for (const k of ['oferta_hasta', 'proxima_llegada'])
    if (k in p) p[k] = p[k] ? fechaValida(p[k], 'La fecha') : null;
  if ('equivalente_id' in p) p.equivalente_id = p.equivalente_id ? Number(p.equivalente_id) : null;
  return p;
}

/** Agrega el costo promedio a cada producto (solo funciona con la sesión de la administradora). */
async function conCosto<T extends { id: number }>(req: RequestConUsuario, productos: T[]) {
  const costos = ok(await req.db.rpc('costos_productos')) as { id: number; costo_promedio: number }[];
  const mapa = new Map(costos.map((c) => [Number(c.id), Number(c.costo_promedio)]));
  return productos.map((p) => ({ ...p, costo_promedio: mapa.get(Number(p.id)) ?? 0 }));
}

/** Proceso 1: Gestionar productos y precios. */
@Controller('productos')
@UseGuards(AuthGuard)
export class ProductosController {
  /** 1.2 Consultar catálogo (todos los roles lo consultan). */
  @Get()
  async listar(@Req() req: RequestConUsuario) {
    const lista = ok(await req.db.from('productos')
      .select(`${COLUMNAS_PRODUCTO}, existencias(cantidad), categorias(nombre)`)
      .order('nombre'));
    // El producto equivalente se arma aquí con la misma lista (Supabase no resuelve la relación de la tabla consigo misma).
    const nombres = new Map(lista.map((p) => [Number(p.id), String(p.nombre)]));
    const productos = lista.map((p) => ({
      ...p,
      equivalente: p.equivalente_id && nombres.has(Number(p.equivalente_id))
        ? { id: Number(p.equivalente_id), nombre: nombres.get(Number(p.equivalente_id))! } : null,
    }));
    // El costo solo lo ve la administradora (la base lo oculta a los demás roles).
    return req.perfil.rol === 'administradora' ? conCosto(req, productos) : productos;
  }

  /** 1.3 Registrar producto. 1.2 detecta duplicados (índice único por nombre). */
  @Post()
  @Roles('administradora')
  async crear(@Req() req: RequestConUsuario, @Body() body: Record<string, unknown>) {
    const p = validarProducto(body);
    const { data: existe } = await req.db.from('productos').select('id, nombre')
      .ilike('nombre', String(p.nombre)).maybeSingle();
    if (existe) throw new BadRequestException(`"${existe.nombre}" ya existe. Edítalo para actualizar su precio.`);
    const creado = ok(await req.db.from('productos').insert(p).select(COLUMNAS_PRODUCTO).single());
    return (await conCosto(req, [creado]))[0];
  }

  /** 1.3 Actualizar producto o precio vigente (el anterior queda en el historial). */
  @Patch(':id')
  @Roles('administradora')
  async actualizar(@Req() req: RequestConUsuario, @Param('id', ParseIntPipe) id: number, @Body() body: Record<string, unknown>) {
    const p = validarProducto(body, true);
    const actualizado = ok(await req.db.from('productos').update(p).eq('id', id).select(COLUMNAS_PRODUCTO).single());
    return (await conCosto(req, [actualizado]))[0];
  }

  @Get(':id/historial')
  @Roles('administradora')
  async historial(@Req() req: RequestConUsuario, @Param('id', ParseIntPipe) id: number) {
    return ok(await req.db.from('historial_precios')
      .select('*, personal(nombre)').eq('producto_id', id).order('cambiado_en', { ascending: false }));
  }
}

@Controller('categorias')
@UseGuards(AuthGuard)
export class CategoriasController {
  @Get()
  async listar(@Req() req: RequestConUsuario) {
    return ok(await req.db.from('categorias').select('*').order('nombre'));
  }

  @Post()
  @Roles('administradora')
  async crear(@Req() req: RequestConUsuario, @Body() body: { nombre: string }) {
    requerido(body?.nombre, 'el nombre de la categoría');
    return ok(await req.db.from('categorias').insert({ nombre: body.nombre.trim() }).select().single());
  }
}
