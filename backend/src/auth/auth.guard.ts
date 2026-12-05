import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  ServiceUnavailableException,
  SetMetadata,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import type { SupabaseClient } from '@supabase/supabase-js';
import { SupabaseService } from '../supabase/supabase.service.js';

export type Rol = 'administradora' | 'cajera' | 'atencion_cliente';

export interface Perfil {
  id: string;
  nombre: string;
  rol: Rol;
  activo: boolean;
  correo?: string;
}

export interface RequestConUsuario extends Request {
  usuarioId: string;
  token: string;
  perfil: Perfil;
  db: SupabaseClient;
}

export const ROLES = 'roles';
/** Limita una ruta a ciertos roles. La administradora siempre puede entrar. */
export const Roles = (...roles: Rol[]) => SetMetadata(ROLES, roles);

/** Exige un token válido de Supabase Auth y un usuario activo en "personal". */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly supabase: SupabaseService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<RequestConUsuario>();
    const [tipo, token] = (req.headers.authorization ?? '').split(' ');
    if (tipo !== 'Bearer' || !token) {
      throw new UnauthorizedException('Falta iniciar sesión');
    }
    const db = this.supabase.forUser(token);
    const { data, error } = await db.auth.getUser(token);
    if (error && (!error.status || error.status >= 500 || error.name === 'AuthRetryableFetchError')) {
      // No es un problema de la sesión, sino de conexión entre el backend y Supabase.
      throw new ServiceUnavailableException(
        `El backend no logra conectarse con Supabase. Revisa SUPABASE_URL y SUPABASE_ANON_KEY en backend/.env y reinicia el backend. (${error.message})`,
      );
    }
    if (error && /api key/i.test(error.message)) {
      throw new ServiceUnavailableException(
        'La clave SUPABASE_ANON_KEY de backend/.env no es válida para este proyecto de Supabase.',
      );
    }
    if (error || !data.user) {
      throw new UnauthorizedException('Tu sesión venció. Vuelve a iniciar sesión.');
    }

    const { data: perfil, error: errPerfil } = await db
      .from('personal')
      .select('id, nombre, rol, activo')
      .eq('id', data.user.id)
      .maybeSingle();
    if (errPerfil) throw new ServiceUnavailableException(errPerfil.message);
    if (!perfil) throw new ForbiddenException('Tu usuario no está registrado en el personal de la bodega');
    if (!perfil.activo) throw new ForbiddenException('Tu usuario está desactivado. Habla con la administradora.');

    const permitidos = this.reflector.getAllAndOverride<Rol[] | undefined>(ROLES, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (permitidos && perfil.rol !== 'administradora' && !permitidos.includes(perfil.rol)) {
      throw new ForbiddenException('Tu rol no tiene permiso para esta sección');
    }

    req.usuarioId = data.user.id;
    req.token = token;
    req.perfil = { ...(perfil as Perfil), correo: data.user.email };
    req.db = db;
    return true;
  }
}
