import { Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { AuthGuard, Roles, type RequestConUsuario } from '../auth/auth.guard.js';
import { ok, requerido, solo } from '../comun/util.js';

const CAMPOS = ['titulo', 'tipo', 'descripcion', 'archivo_ruta', 'fecha_documento', 'fecha_vencimiento'];

function limpiar(body: Record<string, unknown>, parcial = false) {
  const d = solo(body, CAMPOS) as Record<string, unknown>;
  if (!parcial || 'titulo' in d) requerido(d.titulo, 'el título');
  if (!parcial || 'tipo' in d) requerido(d.tipo, 'el tipo de documento');
  for (const k of ['descripcion', 'archivo_ruta', 'fecha_documento', 'fecha_vencimiento']) if (d[k] === '') d[k] = null;
  return d;
}

/** Proceso 6.4: documentos administrativos. El archivo se sube a Supabase Storage desde la pantalla. */
@Controller('documentos')
@UseGuards(AuthGuard)
@Roles('administradora')
export class DocumentosController {
  @Get()
  async listar(@Req() req: RequestConUsuario) {
    return ok(await req.db.from('documentos').select('*, personal(nombre)').order('creado_en', { ascending: false }));
  }

  @Post()
  async crear(@Req() req: RequestConUsuario, @Body() body: Record<string, unknown>) {
    return ok(await req.db.from('documentos').insert({ ...limpiar(body), subido_por: req.usuarioId }).select().single());
  }

  @Patch(':id')
  async editar(@Req() req: RequestConUsuario, @Param('id', ParseIntPipe) id: number, @Body() body: Record<string, unknown>) {
    return ok(await req.db.from('documentos').update(limpiar(body, true)).eq('id', id).select().single());
  }

  @Delete(':id')
  async eliminar(@Req() req: RequestConUsuario, @Param('id', ParseIntPipe) id: number) {
    const doc = ok(await req.db.from('documentos').select('archivo_ruta').eq('id', id).single());
    if (doc.archivo_ruta) await req.db.storage.from('documentos').remove([doc.archivo_ruta]);
    ok(await req.db.from('documentos').delete().eq('id', id));
    return { ok: true };
  }
}
