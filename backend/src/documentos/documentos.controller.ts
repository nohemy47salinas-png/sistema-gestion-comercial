import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { AuthGuard, Roles, type RequestConUsuario } from '../auth/auth.guard.js';
import { fechaValida, ok, requerido, solo } from '../comun/util.js';

const CAMPOS = ['titulo', 'tipo', 'descripcion', 'archivo_ruta', 'fecha_documento', 'fecha_vencimiento'];

function limpiar(body: Record<string, unknown>, parcial = false) {
  const d = solo(body, CAMPOS) as Record<string, unknown>;
  if (!parcial || 'titulo' in d) requerido(d.titulo, 'el título');
  if (!parcial || 'tipo' in d) requerido(d.tipo, 'el tipo de documento');
  for (const k of ['descripcion', 'archivo_ruta', 'fecha_documento', 'fecha_vencimiento']) if (d[k] === '') d[k] = null;
  for (const k of ['fecha_documento', 'fecha_vencimiento']) if (d[k]) d[k] = fechaValida(d[k], 'La fecha');
  return d;
}

/** Proceso 6.4: documentos administrativos. El archivo se sube a Supabase Storage desde la pantalla. */
@Controller('documentos')
@UseGuards(AuthGuard)
@Roles('administradora')
export class DocumentosController {
  @Get()
  async listar(@Req() req: RequestConUsuario, @Query('archivados') archivados?: string) {
    return ok(await req.db.from('documentos').select('*, personal(nombre)')
      .eq('archivado', archivados === '1').order('creado_en', { ascending: false }));
  }

  @Post()
  async crear(@Req() req: RequestConUsuario, @Body() body: Record<string, unknown>) {
    return ok(await req.db.from('documentos').insert({ ...limpiar(body), subido_por: req.usuarioId }).select().single());
  }

  @Patch(':id')
  async editar(@Req() req: RequestConUsuario, @Param('id', ParseIntPipe) id: number, @Body() body: Record<string, unknown>) {
    return ok(await req.db.from('documentos').update(limpiar(body, true)).eq('id', id).select().single());
  }

  /** Los documentos no se borran: se archivan (y se pueden recuperar). */
  @Post(':id/archivar')
  async archivar(@Req() req: RequestConUsuario, @Param('id', ParseIntPipe) id: number, @Body() body: { archivado?: boolean }) {
    return ok(await req.db.from('documentos').update({ archivado: body?.archivado !== false }).eq('id', id).select().single());
  }
}
