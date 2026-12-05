import { BadRequestException, Body, Controller, Get, Post, Query, Req, UseGuards } from '@nestjs/common';
import { AuthGuard, Roles, type RequestConUsuario } from '../auth/auth.guard.js';
import { ok } from '../comun/util.js';

/** Proceso 3: Controlar inventario. */
@Controller('inventario')
@UseGuards(AuthGuard)
export class InventarioController {
  /** 3.5 Existencias (todos los roles las consultan). */
  @Get()
  async existencias(@Req() req: RequestConUsuario) {
    return ok(await req.db.from('productos')
      .select('id, codigo, nombre, unidad, stock_minimo, precio_individual, activo, categorias(nombre), existencias(cantidad, actualizado_en)')
      .order('nombre'));
  }

  /** 3.2 Entradas (compras), salidas (ventas cobradas) y ajustes por conteo. */
  @Get('movimientos')
  @Roles('administradora')
  async movimientos(@Req() req: RequestConUsuario, @Query('producto_id') productoId?: string) {
    let q = req.db.from('movimientos_inventario')
      .select('*, productos(nombre), personal(nombre), compras(numero_factura), pedidos(numero)')
      .order('creado_en', { ascending: false }).limit(300);
    if (productoId) q = q.eq('producto_id', Number(productoId));
    return ok(await q);
  }

  /** 3.1 valida el conteo, 3.3 compara, 3.4 actualiza, 3.5 devuelve las diferencias. */
  @Post('conteo')
  @Roles('administradora')
  async conteo(@Req() req: RequestConUsuario, @Body() body: { lineas: { producto_id: number; cantidad: number }[]; nota?: string }) {
    const lineas = (body?.lineas ?? []).filter((l) => l.cantidad !== null && l.cantidad !== undefined && String(l.cantidad) !== '');
    if (lineas.length === 0) throw new BadRequestException('Escribe la cantidad contada de al menos un producto');
    for (const l of lineas)
      if (!Number.isInteger(Number(l.cantidad)) || Number(l.cantidad) < 0)
        throw new BadRequestException('Las cantidades contadas deben ser números enteros, 0 o más');
    return ok(await req.db.rpc('registrar_conteo', {
      p_lineas: lineas.map((l) => ({ producto_id: Number(l.producto_id), cantidad: Number(l.cantidad) })),
      p_nota: body.nota || null,
    }));
  }
}
