import { BadRequestException, Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { AuthGuard, Roles, type RequestConUsuario } from '../auth/auth.guard.js';
import { numeroPositivo, ok } from '../comun/util.js';

const FORMAS = ['efectivo', 'transferencia', 'tarjeta'];
const FACTURA = '*, personal(nombre), pedidos(numero, cliente_nombre, creado_en, clientes(nombre, rtn, telefono), personal(nombre), pedido_detalle(*, productos(nombre, unidad)))';

/** Proceso 5: Gestionar cobros y cierre de caja. */
@Controller('caja')
@UseGuards(AuthGuard)
@Roles('cajera')
export class CajaController {
  /** 5.3 Valida el pago y confirma el cobro. Los triggers marcan el pedido cobrado y descuentan inventario. */
  @Post('cobros')
  async cobrar(@Req() req: RequestConUsuario, @Body() body: {
    pedido_id: number; monto_recibido: number; forma_pago: string; referencia?: string;
  }) {
    if (!FORMAS.includes(body?.forma_pago)) throw new BadRequestException('Elige la forma de pago');
    const monto = numeroPositivo(body.monto_recibido, 'El monto recibido');
    const referencia = body.referencia?.trim() || null;
    if (body.forma_pago !== 'efectivo' && !referencia)
      throw new BadRequestException('Escribe la referencia de la transferencia o del voucher de tarjeta');
    const pedido = ok(await req.db.from('pedidos').select('id, total, estado, numero').eq('id', body.pedido_id).single());
    if (pedido.estado !== 'pendiente') throw new BadRequestException(`El pedido #${pedido.numero} ya fue cobrado o está cancelado`);
    if (monto < Number(pedido.total)) throw new BadRequestException(`El monto recibido es menor al total (L ${Number(pedido.total).toFixed(2)})`);
    const cobro = ok(await req.db.from('cobros').insert({
      pedido_id: pedido.id, total: pedido.total, monto_recibido: monto,
      forma_pago: body.forma_pago, referencia, cajera_id: req.usuarioId,
    }).select('id').single());
    return this.factura(req, cobro.id);
  }

  /** 5.4 Factura de venta. */
  @Get('cobros/:id')
  async factura(@Req() req: RequestConUsuario, @Param('id', ParseIntPipe) id: number) {
    return ok(await req.db.from('cobros').select(FACTURA).eq('id', id).single());
  }

  /** Cobros que aún no entran en un cierre (los de la cajera conectada). */
  @Get('turno')
  async turno(@Req() req: RequestConUsuario) {
    const cobros = ok(await req.db.from('cobros').select('id, numero_factura, total, forma_pago, referencia, cobrado_en, pedidos(numero, cliente_nombre)')
      .eq('cajera_id', req.usuarioId).is('cierre_id', null).order('cobrado_en', { ascending: false }));
    const suma = (f: string) => cobros.filter((c) => c.forma_pago === f).reduce((s, c) => s + Number(c.total), 0);
    return {
      cobros,
      efectivo: suma('efectivo'), transferencia: suma('transferencia'), tarjeta: suma('tarjeta'),
      total: cobros.reduce((s, c) => s + Number(c.total), 0),
    };
  }

  /** 5.5 Cierre: consolida los cobros y guarda lo contado contra lo esperado. */
  @Post('cierres')
  async cerrar(@Req() req: RequestConUsuario, @Body() body: {
    efectivo_contado?: number; transferencia_contado?: number; tarjeta_contado?: number; fondo_inicial?: number; observaciones?: string;
  }) {
    const n = (v: unknown, c: string) => (v === undefined || v === null || v === '' ? null : numeroPositivo(v, c, true));
    const id = ok(await req.db.rpc('cerrar_caja', {
      p_efectivo_contado: n(body?.efectivo_contado, 'El efectivo contado'),
      p_transferencia_contado: n(body?.transferencia_contado, 'Las transferencias'),
      p_tarjeta_contado: n(body?.tarjeta_contado, 'Las tarjetas'),
      p_fondo_inicial: n(body?.fondo_inicial, 'El fondo inicial') ?? 0,
      p_observaciones: body?.observaciones?.trim() || null,
    }));
    return this.cierre(req, Number(id));
  }

  @Get('cierres')
  async cierres(@Req() req: RequestConUsuario, @Query('estado') estado?: string) {
    let q = req.db.from('cierres_caja').select('*, cajera:personal!cierres_caja_cajera_id_fkey(nombre), revisor:personal!cierres_caja_revisado_por_fkey(nombre), cobros(count)')
      .order('creado_en', { ascending: false }).limit(200);
    if (estado) q = q.eq('estado', estado);
    return ok(await q);
  }

  @Get('cierres/:id')
  async cierre(@Req() req: RequestConUsuario, @Param('id', ParseIntPipe) id: number) {
    return ok(await req.db.from('cierres_caja')
      .select('*, cajera:personal!cierres_caja_cajera_id_fkey(nombre), revisor:personal!cierres_caja_revisado_por_fkey(nombre), cobros(id, numero_factura, total, forma_pago, referencia, cobrado_en, pedidos(numero))')
      .eq('id', id).single());
  }

  /** 5.5 La administradora revisa el cierre. */
  @Patch('cierres/:id/revision')
  @Roles('administradora')
  async revisar(@Req() req: RequestConUsuario, @Param('id', ParseIntPipe) id: number, @Body() body: { estado: string; observaciones?: string }) {
    if (!['revisado', 'con_observaciones'].includes(body?.estado)) throw new BadRequestException('Estado de revisión no válido');
    if (body.estado === 'con_observaciones' && !body.observaciones?.trim())
      throw new BadRequestException('Escribe las observaciones');
    ok(await req.db.from('cierres_caja').update({
      estado: body.estado, observaciones: body.observaciones?.trim() || null,
      revisado_por: req.usuarioId, revisado_en: new Date().toISOString(),
    }).eq('id', id));
    return this.cierre(req, id);
  }
}
