import { BadRequestException, Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { AuthGuard, Roles, type RequestConUsuario } from '../auth/auth.guard.js';
import { COLUMNAS_LINEA_PEDIDO } from '../comun/columnas.js';
import { documentos, fechaValida, hoy, ok, requerido, texto } from '../comun/util.js';

const DETALLE = `*, clientes(nombre, telefono, rtn), personal(nombre), pedido_detalle(${COLUMNAS_LINEA_PEDIDO}, productos(codigo, nombre, unidad)), cobros(id, factura, forma_pago, cobrado_en, estado)`;
const ESTADOS = ['pendiente', 'cobrado', 'cancelado', 'anulado'];

/** Proceso 4: Gestionar pedidos y ventas. */
@Controller()
@UseGuards(AuthGuard)
export class PedidosController {
  @Get('pedidos')
  @Roles('atencion_cliente', 'cajera')
  async listar(@Req() req: RequestConUsuario, @Query('estado') estado?: string, @Query('desde') desde?: string) {
    let q = req.db.from('pedidos').select(DETALLE).order('creado_en', { ascending: false }).limit(200);
    if (estado) {
      if (!ESTADOS.includes(estado)) throw new BadRequestException('Estado no válido');
      q = q.eq('estado', estado);
    }
    if (desde) q = q.gte('creado_en', `${fechaValida(desde, 'La fecha')}T00:00:00-06:00`);
    return ok(await q);
  }

  @Get('pedidos/:id')
  @Roles('atencion_cliente', 'cajera')
  async uno(@Req() req: RequestConUsuario, @Param('id', ParseIntPipe) id: number) {
    return ok(await req.db.from('pedidos').select(DETALLE).eq('id', id).single());
  }

  /** 4.1 a 4.5: valida precios y disponibilidad, registra pendiente de cobro y devuelve el número. */
  @Post('pedidos')
  @Roles('atencion_cliente')
  async crear(@Req() req: RequestConUsuario, @Body() body: {
    cliente_id?: number | null; cliente_nombre?: string; lineas: { producto_id: number; cantidad: number }[];
  }) {
    if (!Array.isArray(body?.lineas) || body.lineas.length === 0)
      throw new BadRequestException('Agrega al menos un producto al pedido');
    if (body.lineas.length > 200) throw new BadRequestException('El pedido tiene demasiadas líneas');
    for (const l of body.lineas)
      if (!Number.isInteger(Number(l.cantidad)) || Number(l.cantidad) <= 0 || Number(l.cantidad) > 100000)
        throw new BadRequestException('Las cantidades deben ser números enteros mayores que 0');
    const id = ok(await req.db.rpc('crear_pedido', {
      p_cliente_id: body.cliente_id || null,
      p_cliente_nombre: texto(body.cliente_nombre)?.slice(0, 120) ?? null,
      p_lineas: body.lineas.map((l) => ({ producto_id: Number(l.producto_id), cantidad: Number(l.cantidad) })),
    }));
    return this.uno(req, Number(id));
  }

  @Patch('pedidos/:id/cancelar')
  @Roles('atencion_cliente', 'cajera')
  async cancelar(@Req() req: RequestConUsuario, @Param('id', ParseIntPipe) id: number) {
    ok(await req.db.rpc('cancelar_pedido', { p_pedido_id: id }));
    return { ok: true };
  }

  /** Resumen del día para la pantalla de Atención al cliente. */
  @Get('pedidos-resumen')
  @Roles('atencion_cliente', 'cajera')
  async resumen(@Req() req: RequestConUsuario) {
    const lista = ok(await req.db.from('pedidos').select('estado, total').gte('creado_en', `${hoy()}T00:00:00-06:00`));
    const c = (e: string) => lista.filter((p) => p.estado === e);
    return {
      pendientes: c('pendiente').length,
      cobrados: c('cobrado').length,
      cancelados: c('cancelado').length,
      total_cobrado: c('cobrado').reduce((s, p) => s + Number(p.total), 0),
    };
  }

  @Get('clientes')
  @Roles('atencion_cliente', 'cajera')
  async clientes(@Req() req: RequestConUsuario, @Query('q') q?: string) {
    let consulta = req.db.from('clientes').select('*, pedidos(count)').order('nombre').limit(500);
    const b = q?.trim().replace(/[,()%*\\]/g, '');
    if (b) consulta = consulta.or(`nombre.ilike.%${b}%,telefono.ilike.%${b}%,rtn.ilike.%${b}%`);
    return ok(await consulta);
  }

  @Post('clientes')
  @Roles('atencion_cliente', 'cajera')
  async crearCliente(@Req() req: RequestConUsuario, @Body() body: { nombre: string; telefono?: string; rtn?: string }) {
    requerido(body?.nombre, 'el nombre del cliente');
    const d = documentos(body, { rtn: true, telefono: true });
    return ok(await req.db.from('clientes').insert({
      nombre: String(body.nombre).trim(), telefono: d.telefono ?? null, rtn: d.rtn ?? null,
    }).select().single());
  }

  @Patch('clientes/:id')
  @Roles('atencion_cliente', 'cajera')
  async editarCliente(@Req() req: RequestConUsuario, @Param('id', ParseIntPipe) id: number, @Body() body: { nombre?: string; telefono?: string; rtn?: string }) {
    const cambios: Record<string, unknown> = documentos(body ?? {}, { rtn: true, telefono: true });
    if (body && 'nombre' in body) {
      requerido(body.nombre, 'el nombre del cliente');
      cambios.nombre = String(body.nombre).trim();
    }
    return ok(await req.db.from('clientes').update(cambios).eq('id', id).select().single());
  }
}
