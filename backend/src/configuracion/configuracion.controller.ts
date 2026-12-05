import { BadRequestException, Body, Controller, Get, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { AuthGuard, Roles, type RequestConUsuario } from '../auth/auth.guard.js';
import { fechaValida, ok, soloDigitos, texto } from '../comun/util.js';

const CAMPOS = ['nombre_comercial', 'eslogan', 'razon_social', 'rtn', 'telefonos', 'direccion', 'correo', 'mensaje_pie'];

/** Datos fiscales de la bodega y rangos de facturación autorizados por el SAR (CAI). */
@Controller('configuracion')
@UseGuards(AuthGuard)
export class ConfiguracionController {
  /** Todos los roles la leen (la factura la necesita). */
  @Get()
  async datos(@Req() req: RequestConUsuario) {
    return ok(await req.db.from('configuracion_fiscal').select('*').eq('id', 1).single());
  }

  @Get('facturacion')
  async facturacion(@Req() req: RequestConUsuario) {
    return ok(await req.db.rpc('estado_facturacion'));
  }

  @Patch()
  @Roles('administradora')
  async guardar(@Req() req: RequestConUsuario, @Body() body: Record<string, unknown>) {
    const datos: Record<string, unknown> = {};
    for (const k of CAMPOS) if (k in (body ?? {})) datos[k] = texto(body[k]);
    if ('rtn' in datos) {
      datos.rtn = soloDigitos(datos.rtn);
      if (datos.rtn && String(datos.rtn).length !== 14) throw new BadRequestException('El RTN debe tener 14 números');
    }
    if (datos.correo && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(datos.correo))) throw new BadRequestException('El correo no es válido');
    for (const k of ['nombre_comercial', 'razon_social'])
      if (k in datos && !datos[k]) throw new BadRequestException('El nombre comercial y la razón social no pueden quedar vacíos');
    return ok(await req.db.from('configuracion_fiscal').update({ ...datos, actualizado_en: new Date().toISOString() })
      .eq('id', 1).select().single());
  }

  @Get('rangos')
  @Roles('administradora')
  async rangos(@Req() req: RequestConUsuario) {
    return ok(await req.db.from('rangos_cai').select('*').order('creado_en', { ascending: false }));
  }

  /** Registra el nuevo rango autorizado. El anterior queda inactivo (y guardado). */
  @Post('rangos')
  @Roles('administradora')
  async nuevoRango(@Req() req: RequestConUsuario, @Body() body: {
    cai: string; establecimiento: string; punto_emision: string; tipo_documento?: string;
    numero_inicial: number; numero_final: number; fecha_limite: string;
  }) {
    const cai = String(body?.cai ?? '').trim().toUpperCase();
    if (!/^[0-9A-F]{6}(-[0-9A-F]{6}){4}-[0-9A-F]{2}$/.test(cai))
      throw new BadRequestException('El CAI debe tener el formato XXXXXX-XXXXXX-XXXXXX-XXXXXX-XXXXXX-XX (letras A-F y números)');
    const tres = (v: unknown, c: string) => {
      const t = String(v ?? '').trim().padStart(3, '0');
      if (!/^\d{3}$/.test(t)) throw new BadRequestException(`${c} debe tener 3 números`);
      return t;
    };
    const ini = Number(body.numero_inicial), fin = Number(body.numero_final);
    if (!Number.isInteger(ini) || !Number.isInteger(fin) || ini <= 0 || fin < ini || fin > 99999999)
      throw new BadRequestException('Revisa el número inicial y final del rango');
    const td = String(body.tipo_documento ?? '01').trim().padStart(2, '0');
    if (!/^\d{2}$/.test(td)) throw new BadRequestException('El tipo de documento debe tener 2 números');
    const id = ok(await req.db.rpc('registrar_rango_cai', {
      p_cai: cai, p_establecimiento: tres(body.establecimiento, 'El establecimiento'),
      p_punto_emision: tres(body.punto_emision, 'El punto de emisión'), p_tipo_documento: td,
      p_numero_inicial: ini, p_numero_final: fin, p_fecha_limite: fechaValida(body.fecha_limite, 'La fecha límite de emisión'),
    }));
    return { id };
  }
}
