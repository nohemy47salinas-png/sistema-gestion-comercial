import { BadRequestException, Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { AuthGuard, Roles, type RequestConUsuario } from '../auth/auth.guard.js';
import { COLUMNAS_LINEA_PEDIDO } from '../comun/columnas.js';
import { dineroOpcional, fechaValida, ok, soloDigitos, texto } from '../comun/util.js';

const FORMAS = ['efectivo', 'transferencia', 'tarjeta'];

/** Todo lo que la factura necesita para imprimirse igual que la original. */
export const FACTURA =
  '*, personal!cobros_cajera_id_fkey(nombre), anulador:personal!cobros_anulado_por_fkey(nombre), ' +
  'pedidos(numero, cliente_nombre, creado_en, clientes(nombre, rtn, telefono), personal(nombre), ' +
  `pedido_detalle(${COLUMNAS_LINEA_PEDIDO}, productos(codigo, nombre, unidad))), devoluciones(id, total, motivo, creado_en, reingresa)`;

const CIERRE =
  '*, cajera:personal!cierres_caja_cajera_id_fkey(nombre), revisor:personal!cierres_caja_revisado_por_fkey(nombre)';

/** Proceso 5: Gestionar cobros y cierre de caja. */
@Controller('caja')
@UseGuards(AuthGuard)
@Roles('cajera')
export class CajaController {
  /** Estado para la pantalla de Caja: turno abierto y si se puede facturar (CAI vigente). */
  @Get('estado')
  async estado(@Req() req: RequestConUsuario) {
    const [turno, facturacion] = await Promise.all([
      req.db.from('cierres_caja').select('id, fondo_inicial, abierto_en')
        .eq('cajera_id', req.usuarioId).eq('estado', 'abierto').maybeSingle(),
      req.db.rpc('estado_facturacion'),
    ]);
    return { turno: ok(turno) ?? null, facturacion: ok(facturacion) };
  }

  /** Abrir caja con el fondo inicial. */
  @Post('apertura')
  async abrir(@Req() req: RequestConUsuario, @Body() body: { fondo_inicial: number }) {
    const fondo = dineroOpcional(body?.fondo_inicial, 'El fondo inicial');
    if (fondo === null) throw new BadRequestException('Escribe el fondo inicial (puede ser 0)');
    const id = ok(await req.db.rpc('abrir_caja', { p_fondo_inicial: fondo }));
    return { id };
  }

  /** Retiros (depósitos), gastos menores e ingresos de efectivo del turno. */
  @Post('movimientos')
  async movimiento(@Req() req: RequestConUsuario, @Body() body: { tipo: string; monto: number; motivo: string }) {
    if (!['retiro', 'gasto', 'ingreso'].includes(body?.tipo)) throw new BadRequestException('Elige el tipo de movimiento');
    const id = ok(await req.db.rpc('registrar_movimiento_caja', {
      p_tipo: body.tipo, p_monto: dineroOpcional(body.monto, 'El monto'), p_motivo: texto(body.motivo),
    }));
    return { id };
  }

  /** 5.3 Valida el pago y confirma el cobro. La base de datos emite la factura con su número del rango del CAI. */
  @Post('cobros')
  async cobrar(@Req() req: RequestConUsuario, @Body() body: {
    pedido_id: number; monto_recibido: number; forma_pago: string; referencia?: string;
    cliente_rtn?: string; cliente_nombre?: string; orden_compra_exenta?: string; registro_exonerado?: string; registro_sag?: string;
  }) {
    if (!FORMAS.includes(body?.forma_pago)) throw new BadRequestException('Elige la forma de pago');
    if (!Number.isInteger(Number(body.pedido_id))) throw new BadRequestException('Elige el pedido');
    const rtn = soloDigitos(body.cliente_rtn);
    if (rtn && rtn.length !== 14) throw new BadRequestException('El RTN del cliente debe tener 14 números');
    const id = ok(await req.db.rpc('cobrar', {
      p_pedido_id: Number(body.pedido_id),
      p_forma_pago: body.forma_pago,
      p_monto_recibido: dineroOpcional(body.monto_recibido, 'El monto recibido') ?? 0,
      p_referencia: texto(body.referencia),
      p_cliente_rtn: rtn,
      p_cliente_nombre: texto(body.cliente_nombre),
      p_orden_compra_exenta: texto(body.orden_compra_exenta),
      p_registro_exonerado: texto(body.registro_exonerado),
      p_registro_sag: texto(body.registro_sag),
    }));
    return this.factura(req, Number(id));
  }

  /** Buscar facturas (para reimprimir, anular o devolver). */
  @Get('cobros')
  async facturas(@Req() req: RequestConUsuario, @Query('q') q?: string, @Query('dia') dia?: string) {
    let consulta = req.db.from('cobros')
      .select('id, factura, total, forma_pago, estado, cobrado_en, cliente_nombre, cliente_rtn, personal!cobros_cajera_id_fkey(nombre), pedidos(numero), devoluciones(total)')
      .order('cobrado_en', { ascending: false }).limit(100);
    const buscar = q?.trim().replace(/[,()%*]/g, '');
    if (buscar) consulta = consulta.or(`factura.ilike.%${buscar}%,cliente_nombre.ilike.%${buscar}%,cliente_rtn.ilike.%${buscar}%`);
    if (dia) {
      fechaValida(dia, 'La fecha');
      consulta = consulta.gte('cobrado_en', `${dia}T00:00:00-06:00`).lte('cobrado_en', `${dia}T23:59:59.999-06:00`);
    }
    return ok(await consulta);
  }

  /** 5.4 Factura de venta. */
  @Get('cobros/:id')
  async factura(@Req() req: RequestConUsuario, @Param('id', ParseIntPipe) id: number) {
    return ok(await req.db.from('cobros').select(FACTURA).eq('id', id).single());
  }

  /** Anular una factura (queda registrada como anulada; el inventario regresa). */
  @Post('cobros/:id/anular')
  async anular(@Req() req: RequestConUsuario, @Param('id', ParseIntPipe) id: number, @Body() body: { motivo: string }) {
    ok(await req.db.rpc('anular_factura', { p_cobro_id: id, p_motivo: texto(body?.motivo) }));
    return this.factura(req, id);
  }

  /** Devolución total o parcial. */
  @Post('cobros/:id/devolucion')
  async devolucion(@Req() req: RequestConUsuario, @Param('id', ParseIntPipe) id: number, @Body() body: {
    lineas: { detalle_id: number; cantidad: number }[]; motivo: string; reingresa?: boolean;
  }) {
    const lineas = (Array.isArray(body?.lineas) ? body.lineas : [])
      .map((l) => ({ detalle_id: Number(l.detalle_id), cantidad: Number(l.cantidad) }))
      .filter((l) => l.cantidad > 0);
    if (lineas.some((l) => !Number.isInteger(l.cantidad))) throw new BadRequestException('Las cantidades deben ser enteras');
    ok(await req.db.rpc('registrar_devolucion', {
      p_cobro_id: id, p_lineas: lineas, p_motivo: texto(body?.motivo), p_reingresa: body?.reingresa !== false,
    }));
    return this.factura(req, id);
  }

  /** Resumen del turno abierto de la persona conectada. */
  @Get('turno')
  async turno(@Req() req: RequestConUsuario) {
    const abierto = ok(await req.db.from('cierres_caja').select('id, fondo_inicial, abierto_en')
      .eq('cajera_id', req.usuarioId).eq('estado', 'abierto').maybeSingle());
    if (!abierto) return { abierto: null, cobros: [], movimientos: [], devoluciones: [], efectivo: 0, tarjeta: 0, transferencia: 0, total: 0 };
    const [cobros, movimientos, devoluciones] = await Promise.all([
      req.db.from('cobros').select('id, factura, total, forma_pago, referencia, estado, cobrado_en, pedidos(numero, cliente_nombre)')
        .eq('cierre_id', abierto.id).order('cobrado_en', { ascending: false }),
      req.db.from('movimientos_caja').select('*').eq('cierre_id', abierto.id).order('creado_en', { ascending: false }),
      req.db.from('devoluciones').select('id, total, forma_pago, motivo, creado_en, cobros(factura)').eq('cierre_id', abierto.id),
    ]);
    const c = ok(cobros).filter((x) => x.estado === 'vigente');
    const m = ok(movimientos);
    const d = ok(devoluciones);
    const suma = (f: string) =>
      c.filter((x) => x.forma_pago === f).reduce((s, x) => s + Number(x.total), 0) -
      d.filter((x) => x.forma_pago === f).reduce((s, x) => s + Number(x.total), 0);
    const mov = (t: string) => m.filter((x) => x.tipo === t).reduce((s, x) => s + Number(x.monto), 0);
    const efectivo = suma('efectivo');
    return {
      abierto, cobros: ok(cobros), movimientos: m, devoluciones: d,
      efectivo, tarjeta: suma('tarjeta'), transferencia: suma('transferencia'),
      total: efectivo + suma('tarjeta') + suma('transferencia'),
      retiros: mov('retiro'), gastos: mov('gasto'), ingresos: mov('ingreso'),
      efectivo_esperado: Number(abierto.fondo_inicial) + efectivo - mov('retiro') - mov('gasto') + mov('ingreso'),
    };
  }

  /** 5.5 Cierre: lo contado es obligatorio en las tres formas de pago. */
  @Post('cierres')
  async cerrar(@Req() req: RequestConUsuario, @Body() body: {
    efectivo_contado?: number; transferencia_contado?: number; tarjeta_contado?: number; observaciones?: string;
  }) {
    const ef = dineroOpcional(body?.efectivo_contado, 'El efectivo contado');
    const ta = dineroOpcional(body?.tarjeta_contado, 'Lo contado en tarjeta');
    const tr = dineroOpcional(body?.transferencia_contado, 'Lo contado en transferencias');
    if (ef === null || ta === null || tr === null)
      throw new BadRequestException('Escribe lo contado de efectivo, tarjeta y transferencia (aunque sea 0)');
    const id = ok(await req.db.rpc('cerrar_caja', {
      p_efectivo_contado: ef, p_tarjeta_contado: ta, p_transferencia_contado: tr, p_observaciones: texto(body?.observaciones),
    }));
    return this.cierre(req, Number(id));
  }

  @Get('cierres')
  async cierres(@Req() req: RequestConUsuario, @Query('estado') estado?: string) {
    let q = req.db.from('cierres_caja').select(CIERRE).neq('estado', 'abierto')
      .order('cerrado_en', { ascending: false, nullsFirst: false }).limit(200);
    if (estado) q = q.eq('estado', estado);
    return ok(await q);
  }

  @Get('cierres/:id')
  async cierre(@Req() req: RequestConUsuario, @Param('id', ParseIntPipe) id: number) {
    const [cierre, cobros, movimientos, devoluciones] = await Promise.all([
      req.db.from('cierres_caja').select(CIERRE).eq('id', id).single(),
      req.db.from('cobros').select('id, factura, total, forma_pago, referencia, estado, cobrado_en, pedidos(numero)')
        .eq('cierre_id', id).order('cobrado_en'),
      req.db.from('movimientos_caja').select('*').eq('cierre_id', id).order('creado_en'),
      req.db.from('devoluciones').select('id, total, forma_pago, motivo, creado_en, cobros(factura)').eq('cierre_id', id),
    ]);
    return { ...ok(cierre), cobros: ok(cobros), movimientos: ok(movimientos), devoluciones: ok(devoluciones) };
  }

  /** 5.5 La administradora revisa el cierre. */
  @Patch('cierres/:id/revision')
  @Roles('administradora')
  async revisar(@Req() req: RequestConUsuario, @Param('id', ParseIntPipe) id: number, @Body() body: { estado: string; observaciones?: string }) {
    if (!['revisado', 'con_observaciones'].includes(body?.estado)) throw new BadRequestException('Estado de revisión no válido');
    ok(await req.db.rpc('revisar_cierre', { p_cierre_id: id, p_estado: body.estado, p_observaciones: texto(body.observaciones) }));
    return this.cierre(req, id);
  }
}
