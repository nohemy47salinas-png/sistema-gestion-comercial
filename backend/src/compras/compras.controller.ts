import { BadRequestException, Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { AuthGuard, Roles, type RequestConUsuario } from '../auth/auth.guard.js';
import { documentos, fechaValida, numeroPositivo, ok, requerido, solo, texto } from '../comun/util.js';

const CAMPOS_PROV = ['nombre', 'tipo', 'rtn', 'contacto', 'telefono', 'correo', 'direccion', 'activo'];

function limpiarProveedor(body: Record<string, unknown>, parcial = false) {
  const p = solo(body, CAMPOS_PROV) as Record<string, unknown>;
  if (!parcial || 'nombre' in p) requerido(p.nombre, 'el nombre del proveedor');
  for (const k of ['rtn', 'contacto', 'telefono', 'correo', 'direccion']) if (p[k] === '') p[k] = null;
  Object.assign(p, documentos(p, { rtn: true, telefono: true }));
  if (p.correo && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(p.correo))) throw new BadRequestException('El correo no es válido');
  if (p.tipo && !['proveedor', 'impulsador'].includes(p.tipo as string))
    throw new BadRequestException('El tipo debe ser proveedor o impulsador');
  return p;
}

/** Proceso 2: Gestionar compras y proveedores (solo la administradora). */
@Controller()
@UseGuards(AuthGuard)
@Roles('administradora')
export class ComprasController {
  @Get('proveedores')
  async proveedores(@Req() req: RequestConUsuario) {
    return ok(await req.db.from('proveedores').select('*, compras(total, fecha)').order('nombre'));
  }

  @Post('proveedores')
  async crearProveedor(@Req() req: RequestConUsuario, @Body() body: Record<string, unknown>) {
    return ok(await req.db.from('proveedores').insert(limpiarProveedor(body)).select().single());
  }

  @Patch('proveedores/:id')
  async editarProveedor(@Req() req: RequestConUsuario, @Param('id', ParseIntPipe) id: number, @Body() body: Record<string, unknown>) {
    return ok(await req.db.from('proveedores').update(limpiarProveedor(body, true)).eq('id', id).select().single());
  }

  @Get('impuestos')
  async impuestos(@Req() req: RequestConUsuario) {
    return ok(await req.db.from('impuestos').select('*').order('nombre'));
  }

  @Post('impuestos')
  async crearImpuesto(@Req() req: RequestConUsuario, @Body() body: { nombre: string; porcentaje: number }) {
    requerido(body?.nombre, 'el nombre del impuesto');
    const porcentaje = numeroPositivo(body.porcentaje, 'El porcentaje', true);
    return ok(await req.db.from('impuestos').insert({ nombre: body.nombre.trim(), porcentaje }).select().single());
  }

  @Get('compras')
  async compras(@Req() req: RequestConUsuario) {
    return ok(await req.db.from('compras')
      .select('*, proveedores(nombre, tipo), compra_detalle(count)')
      .order('fecha', { ascending: false }).order('id', { ascending: false }).limit(300));
  }

  @Get('compras/:id')
  async compra(@Req() req: RequestConUsuario, @Param('id', ParseIntPipe) id: number) {
    return ok(await req.db.from('compras')
      .select('*, proveedores(*), personal!compras_registrado_por_fkey(nombre), anulador:personal!compras_anulado_por_fkey(nombre), compra_detalle(*, productos(nombre, unidad))')
      .eq('id', id).single());
  }

  /** 2.1 valida, 2.2 evita duplicados, 2.4 registra; el trigger envía las entradas al inventario (proceso 3). */
  @Post('compras')
  async registrar(@Req() req: RequestConUsuario, @Body() body: {
    proveedor_id: number; numero_factura: string; fecha?: string;
    lineas: { producto_id: number; cantidad: number; costo_unitario: number; tipo_impuesto?: string }[];
  }) {
    requerido(body?.proveedor_id, 'el proveedor');
    requerido(body.numero_factura, 'el número de factura');
    if (!Array.isArray(body.lineas) || body.lineas.length === 0)
      throw new BadRequestException('Agrega al menos un producto a la compra');
    const lineas = body.lineas.map((l, i) => ({
      producto_id: Number(l.producto_id),
      cantidad: numeroPositivo(l.cantidad, `La cantidad de la línea ${i + 1}`),
      costo_unitario: numeroPositivo(l.costo_unitario, `El costo de la línea ${i + 1}`, true),
      tipo_impuesto: ['exento', 'gravado_15', 'gravado_18'].includes(String(l.tipo_impuesto)) ? l.tipo_impuesto : undefined,
    }));
    if (lineas.some((l) => !Number.isInteger(l.cantidad))) throw new BadRequestException('Las cantidades deben ser enteras');
    const id = ok(await req.db.rpc('registrar_compra', {
      p_proveedor_id: body.proveedor_id,
      p_numero_factura: body.numero_factura,
      p_fecha: body.fecha ? fechaValida(body.fecha, 'La fecha') : null,
      p_lineas: lineas,
    }));
    return this.compra(req, Number(id));
  }

  /** Anular una compra mal registrada: saca del inventario lo que entró (si no se ha vendido). */
  @Post('compras/:id/anular')
  async anular(@Req() req: RequestConUsuario, @Param('id', ParseIntPipe) id: number, @Body() body: { motivo: string }) {
    ok(await req.db.rpc('anular_compra', { p_compra_id: id, p_motivo: texto(body?.motivo) }));
    return this.compra(req, id);
  }

  /** Gastos de operación (luz, agua, alquiler...) que se restan de la ganancia. */
  @Get('gastos')
  async gastos(@Req() req: RequestConUsuario) {
    return ok(await req.db.from('gastos').select('*, personal(nombre)').order('fecha', { ascending: false }).limit(300));
  }

  @Post('gastos')
  async crearGasto(@Req() req: RequestConUsuario, @Body() body: { fecha?: string; categoria: string; descripcion?: string; monto: number }) {
    requerido(body?.categoria, 'la categoría del gasto');
    return ok(await req.db.from('gastos').insert({
      fecha: body.fecha ? fechaValida(body.fecha, 'La fecha') : undefined,
      categoria: String(body.categoria).trim(), descripcion: texto(body.descripcion),
      monto: numeroPositivo(body.monto, 'El monto'), registrado_por: req.usuarioId,
    }).select().single());
  }

  @Post('gastos/:id/anular')
  async anularGasto(@Req() req: RequestConUsuario, @Param('id', ParseIntPipe) id: number, @Body() body: { motivo: string }) {
    ok(await req.db.rpc('anular_gasto', { p_id: id, p_motivo: texto(body?.motivo) }));
    return { ok: true };
  }
}
