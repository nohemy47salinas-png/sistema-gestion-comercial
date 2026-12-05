import { BadRequestException, Controller, Get, Query, Req, UseGuards } from '@nestjs/common';
import { AuthGuard, Roles, type RequestConUsuario } from '../auth/auth.guard.js';
import { fechaValida, hoy, ok } from '../comun/util.js';

/** Proceso 7: Generar reportes administrativos (solo consulta). */
@Controller()
@UseGuards(AuthGuard)
export class ReportesController {
  /** 7.1 valida la solicitud; 7.2 a 7.5 consultan y calculan ganancias. */
  @Get('reportes')
  @Roles('administradora')
  async periodo(@Req() req: RequestConUsuario, @Query('desde') desde?: string, @Query('hasta') hasta?: string) {
    const fecha = /^\d{4}-\d{2}-\d{2}$/;
    const h = hasta || hoy();
    const d = desde || `${h.slice(0, 8)}01`;
    if (!fecha.test(d) || !fecha.test(h)) throw new BadRequestException('Fechas no válidas');
    const dias = (Date.parse(h) - Date.parse(d)) / 86400000;
    if (dias < 0) throw new BadRequestException('La fecha inicial es mayor que la final');
    if (dias > 400) throw new BadRequestException('Elige un período de máximo un año');
    return { desde: d, hasta: h, ...ok(await req.db.rpc('reporte_periodo', { p_desde: d, p_hasta: h })) };
  }

  /** Libro de ventas para el contador: todas las facturas del período (también las anuladas). */
  @Get('reportes/libro-ventas')
  @Roles('administradora')
  async libroVentas(@Req() req: RequestConUsuario, @Query('desde') desde?: string, @Query('hasta') hasta?: string) {
    const h = hasta ? fechaValida(hasta, 'La fecha final') : hoy();
    const d = desde ? fechaValida(desde, 'La fecha inicial') : `${h.slice(0, 8)}01`;
    return ok(await req.db.rpc('libro_ventas', { p_desde: d, p_hasta: h }));
  }

  /** Bitácora: quién cambió qué y cuándo. */
  @Get('reportes/bitacora')
  @Roles('administradora')
  async bitacora(@Req() req: RequestConUsuario, @Query('tabla') tabla?: string) {
    let q = req.db.from('bitacora').select('*').order('creado_en', { ascending: false }).limit(300);
    if (tabla) q = q.eq('tabla', tabla);
    const filas = ok(await q);
    const personas = ok(await req.db.from('personal').select('id, nombre'));
    const nombre = new Map(personas.map((p) => [p.id, p.nombre]));
    return filas.map((f) => ({ ...f, usuario: f.usuario_id ? nombre.get(f.usuario_id) ?? 'Sistema' : 'Sistema' }));
  }

  @Get('reportes/ganancia-mensual')
  @Roles('administradora')
  async gananciaMensual(@Req() req: RequestConUsuario) {
    return ok(await req.db.from('reporte_ganancia_mensual').select('*').order('mes', { ascending: false }).limit(12));
  }

  /** Datos de la pantalla de Inicio, según el rol. */
  @Get('inicio')
  async inicio(@Req() req: RequestConUsuario) {
    const dia = hoy();
    const desdeHoy = `${dia}T00:00:00-06:00`;
    const rol = req.perfil.rol;
    const pendientes = ok(await req.db.from('pedidos').select('id, numero, total, cliente_nombre, creado_en, clientes(nombre)')
      .eq('estado', 'pendiente').order('creado_en').limit(10));
    const bajas = ok(await req.db.from('productos').select('id, nombre, stock_minimo, existencias(cantidad)').eq('activo', true));
    const existenciasBajas = bajas
      .map((p) => ({ id: p.id, nombre: p.nombre, stock_minimo: p.stock_minimo, cantidad: (p.existencias as unknown as { cantidad: number } | null)?.cantidad ?? 0 }))
      .filter((p) => p.cantidad <= p.stock_minimo)
      .sort((a, b) => a.cantidad - b.cantidad);
    const cobrosHoy = rol === 'atencion_cliente' ? [] : ok(await req.db.from('cobros')
      .select('total, forma_pago, cobrado_en').eq('estado', 'vigente').gte('cobrado_en', desdeHoy));
    const facturacion = ok(await req.db.rpc('estado_facturacion'));
    const pedidosHoy = ok(await req.db.from('pedidos').select('estado').gte('creado_en', desdeHoy));
    const base = {
      rol, nombre: req.perfil.nombre, dia,
      pedidos_pendientes: pendientes,
      pedidos_hoy: pedidosHoy.length,
      ventas_hoy: cobrosHoy.reduce((s, c) => s + Number(c.total), 0),
      num_ventas_hoy: cobrosHoy.length,
      existencias_bajas: existenciasBajas.slice(0, 8),
      num_existencias_bajas: existenciasBajas.length,
      num_productos: bajas.length,
      facturacion,
    };
    if (rol !== 'administradora') return base;
    const desde7 = new Date(Date.parse(dia) - 6 * 86400000).toISOString().slice(0, 10);
    const rep = ok(await req.db.rpc('reporte_periodo', { p_desde: desde7, p_hasta: dia })) as Record<string, unknown>;
    const mes = ok(await req.db.rpc('reporte_periodo', { p_desde: `${dia.slice(0, 8)}01`, p_hasta: dia })) as Record<string, unknown>;
    const cierresPendientes = ok(await req.db.from('cierres_caja').select('id', { count: 'exact', head: false }).eq('estado', 'pendiente_revision'));
    const docs = ok(await req.db.from('documentos').select('id, titulo, fecha_vencimiento')
      .not('fecha_vencimiento', 'is', null).lte('fecha_vencimiento', new Date(Date.parse(dia) + 30 * 86400000).toISOString().slice(0, 10))
      .order('fecha_vencimiento'));
    return {
      ...base,
      ventas_7_dias: rep.por_dia,
      top_productos: rep.top_productos,
      mes: {
        ventas: mes.ventas, ventas_sin_isv: mes.ventas_sin_isv, costo_vendido: mes.costo_vendido,
        ganancia_bruta: mes.ganancia_bruta, planilla: mes.planilla,
        gastos: Number(mes.gastos) + Number(mes.gastos_caja), ganancia: mes.ganancia,
      },
      cierres_con_faltante: ok(await req.db.from('cierres_caja').select('id').lt('diferencia', 0)
        .eq('estado', 'pendiente_revision')).length,
      cierres_pendientes: cierresPendientes.length,
      documentos_por_vencer: docs,
    };
  }
}
