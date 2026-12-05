import { BadRequestException, Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { AuthGuard, Roles, type RequestConUsuario } from '../auth/auth.guard.js';
import { hoy, ok, requerido } from '../comun/util.js';

const DETALLE = '*, clientes(nombre, telefono, rtn), personal(nombre), pedido_detalle(*, productos(nombre, unidad)), cobros(numero_factura, forma_pago, cobrado_en)';

/** Proceso 4: Gestionar pedidos y ventas. */
@Controller()
@UseGuards(AuthGuard)
export class PedidosController {
  @Get('pedidos')
  @Roles('atencion_cliente', 'cajera')
  async listar(@Req() req: RequestConUsuario, @Query('estado') estado?: string, @Query('desde') desde?: string) {
    let q = req.db.from('pedidos').select(DETALLE).order('creado_en', { ascending: false }).limit(200);
    if (estado) q = q.eq('estado', estado);
    if (desde) q = q.gte('creado_en', desde);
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
    for (const l of body.lineas)
      if (!Number.isInteger(Number(l.cantidad)) || Number(l.cantidad) <= 0)
        throw new BadRequestException('Las cantidades deben ser números enteros mayores que 0');
    const id = ok(await req.db.rpc('crear_pedido', {
      p_cliente_id: body.cliente_id || null,
      p_cliente_nombre: body.cliente_nombre || null,
      p_lineas: body.lineas.map((l) => ({ producto_id: Number(l.producto_id), cantidad: Number(l.cantidad) })),
    }));
    return this.uno(req, Number(id));
  }

  @Patch('pedidos/:id/cancelar')
  @Roles('atencion_cliente', 'cajera')
  async cancelar(@Req() req: RequestConUsuario, @Param('id', ParseIntPipe) id: number) {
    const res = await req.db.from('pedidos').update({ estado: 'cancelado' })
      .eq('id', id).eq('estado', 'pendiente').select('id');
    if (ok(res).length === 0) throw new BadRequestException('Solo se puede cancelar un pedido pendiente');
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
    let consulta = req.db.from('clientes').select('*, pedidos(count)').order('nombre').limit(200);
    if (q) consulta = consulta.or(`nombre.ilike.%${q.replace(/[,()]/g, '')}%,telefono.ilike.%${q.replace(/[,()]/g, '')}%,rtn.ilike.%${q.replace(/[,()]/g, '')}%`);
    return ok(await consulta);
  }

  @Post('clientes')
  @Roles('atencion_cliente', 'cajera')
  async crearCliente(@Req() req: RequestConUsuario, @Body() body: { nombre: string; telefono?: string; rtn?: string }) {
    requerido(body?.nombre, 'el nombre del cliente');
    return ok(await req.db.from('clientes').insert({
      nombre: body.nombre.trim(), telefono: body.telefono?.trim() || null, rtn: body.rtn?.trim() || null,
    }).select().single());
  }
}
