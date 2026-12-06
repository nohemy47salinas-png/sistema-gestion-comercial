import { BadRequestException, Body, Controller, Get, Param, ParseIntPipe, ParseUUIDPipe, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { AuthGuard, Roles, type RequestConUsuario } from '../auth/auth.guard.js';
import { SupabaseService } from '../supabase/supabase.service.js';
import { documentos, fechaValida, numeroPositivo, ok, requerido, solo, texto, traducir } from '../comun/util.js';

const ROLES_VALIDOS = ['administradora', 'cajera', 'atencion_cliente'];
const CAMPOS = ['nombre', 'identidad', 'telefono', 'rol', 'salario', 'activo', 'fecha_ingreso'];

function validarClave(clave: string) {
  if (typeof clave !== 'string' || clave.length < 10) throw new BadRequestException('La contraseña debe tener al menos 10 caracteres');
  if (clave.length > 72) throw new BadRequestException('La contraseña es demasiado larga');
  if (!/[A-Za-z]/.test(clave) || !/\d/.test(clave)) throw new BadRequestException('La contraseña debe tener letras y números');
}

function limpiar(body: Record<string, unknown>, parcial = false) {
  const p = solo(body, CAMPOS) as Record<string, unknown>;
  if (!parcial || 'nombre' in p) requerido(p.nombre, 'el nombre');
  if (!parcial || 'rol' in p)
    if (!ROLES_VALIDOS.includes(String(p.rol))) throw new BadRequestException('Elige un rol válido');
  for (const k of ['identidad', 'telefono']) if (p[k] === '') p[k] = null;
  Object.assign(p, documentos(p, { identidad: true, telefono: true }));
  if (p.fecha_ingreso) p.fecha_ingreso = fechaValida(p.fecha_ingreso, 'La fecha de ingreso');
  if (p.salario === '' || p.salario === null) p.salario = null;
  else if (p.salario !== undefined) p.salario = numeroPositivo(p.salario, 'El salario', true);
  return p;
}

/** Proceso 6: personal (6.3), credenciales (6.6) y planilla. Solo la administradora. */
@Controller('personal')
@UseGuards(AuthGuard)
@Roles('administradora')
export class PersonalController {
  constructor(private readonly supabase: SupabaseService) {}

  @Get()
  async listar(@Req() req: RequestConUsuario) {
    const personas = ok(await req.db.from('personal').select('*').order('nombre'));
    // Los correos viven en Supabase Auth; se leen con la clave del servidor.
    let correos = new Map<string, { email?: string; last_sign_in_at?: string }>();
    try {
      const { data } = await this.supabase.admin().auth.admin.listUsers({ perPage: 1000 });
      correos = new Map(data.users.map((u) => [u.id, { email: u.email, last_sign_in_at: u.last_sign_in_at }]));
    } catch {
      /* sin clave de servidor: se muestran sin correo */
    }
    return personas.map((p) => ({
      ...p, correo: correos.get(p.id)?.email ?? null, ultimo_acceso: correos.get(p.id)?.last_sign_in_at ?? null,
    }));
  }

  /** 6.6 Genera las credenciales (correo + contraseña) y 6.3 registra a la persona en D8. */
  @Post()
  async crear(@Req() req: RequestConUsuario, @Body() body: Record<string, unknown> & { correo: string; clave: string }) {
    const datos = limpiar(body);
    requerido(body.correo, 'el correo');
    const correo = String(body.correo).trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) throw new BadRequestException('El correo no es válido');
    validarClave(String(body.clave ?? ''));

    const admin = this.supabase.admin();
    const { data: creado, error } = await admin.auth.admin.createUser({
      email: correo, password: String(body.clave), email_confirm: true,
      user_metadata: { nombre: datos.nombre },
    });
    if (error) {
      if (/already|registered|exists/i.test(error.message)) throw new BadRequestException('Ya existe un usuario con ese correo');
      throw new BadRequestException(`No se pudo crear el usuario: ${error.message}`);
    }
    // Se registra en "personal" como la administradora (los permisos de la base lo confirman).
    const res = await req.db.from('personal').insert({ ...datos, id: creado.user.id }).select().single();
    if (res.error) {
      await admin.auth.admin.deleteUser(creado.user.id); // deshace la credencial si falla
      throw new BadRequestException(traducir(res.error));
    }
    return { ...res.data, correo };
  }

  @Patch(':id')
  async actualizar(@Req() req: RequestConUsuario, @Param('id', ParseUUIDPipe) id: string, @Body() body: Record<string, unknown>) {
    const datos = limpiar(body, true);
    if (id === req.usuarioId && (datos.activo === false || (datos.rol && datos.rol !== 'administradora')))
      throw new BadRequestException('No puedes desactivarte ni quitarte el rol de administradora a ti misma');
    const persona = ok(await req.db.from('personal').update(datos).eq('id', id).select().single());
    if (datos.activo !== undefined) {
      // Bloquea o desbloquea el inicio de sesión.
      try {
        await this.supabase.admin().auth.admin.updateUserById(id, { ban_duration: datos.activo ? 'none' : '876000h' });
      } catch { /* si falta la clave de servidor, igual queda inactivo en el sistema */ }
    }
    return persona;
  }

  /** 6.6 Cambia la contraseña de un usuario (por ejemplo, si la olvidó). */
  @Post(':id/clave')
  async cambiarClave(@Req() req: RequestConUsuario, @Param('id', ParseUUIDPipe) id: string, @Body() body: { clave: string }) {
    validarClave(body?.clave);
    // Solo se cambian contraseñas de personas registradas en la bodega (la base confirma que es la administradora).
    const persona = ok(await req.db.from('personal').select('id').eq('id', id).maybeSingle());
    if (!persona) throw new BadRequestException('Esa persona no está registrada en el personal');
    const { error } = await this.supabase.admin().auth.admin.updateUserById(id, { password: body.clave });
    if (error) throw new BadRequestException(`No se pudo cambiar la contraseña: ${error.message}`);
    return { ok: true };
  }

  @Get('planilla/pagos')
  async planilla(@Req() req: RequestConUsuario) {
    return ok(await req.db.from('pagos_planilla').select('*, persona:personal!pagos_planilla_personal_id_fkey(nombre, rol)')
      .order('fecha_pago', { ascending: false }).limit(300));
  }

  @Post('planilla/pagos')
  async pagar(@Req() req: RequestConUsuario, @Body() body: { personal_id: string; periodo: string; monto: number; fecha_pago?: string; nota?: string }) {
    requerido(body?.personal_id, 'la persona');
    requerido(body.periodo, 'el período');
    return ok(await req.db.from('pagos_planilla').insert({
      personal_id: body.personal_id, periodo: body.periodo.trim(), monto: numeroPositivo(body.monto, 'El monto'),
      fecha_pago: body.fecha_pago ? fechaValida(body.fecha_pago, 'La fecha de pago') : undefined, nota: texto(body.nota), registrado_por: req.usuarioId,
    }).select().single());
  }

  /** Los pagos no se borran: se anulan con motivo (queda en la bitácora). */
  @Post('planilla/pagos/:id/anular')
  async anularPago(@Req() req: RequestConUsuario, @Param('id', ParseIntPipe) id: number, @Body() body: { motivo: string }) {
    ok(await req.db.rpc('anular_pago_planilla', { p_id: id, p_motivo: texto(body?.motivo) }));
    return { ok: true };
  }
}
