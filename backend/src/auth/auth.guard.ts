import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import { SupabaseService } from '../supabase/supabase.service.js';

export interface RequestConUsuario extends Request {
  usuarioId: string;
  token: string;
}

/** Exige un token válido de Supabase Auth en el encabezado Authorization. */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly supabase: SupabaseService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<RequestConUsuario>();
    const [tipo, token] = (req.headers.authorization ?? '').split(' ');
    if (tipo !== 'Bearer' || !token) {
      throw new UnauthorizedException('Falta iniciar sesión');
    }
    const { data, error } = await this.supabase.forUser(token).auth.getUser(token);
    if (error || !data.user) {
      throw new UnauthorizedException('Sesión inválida o vencida');
    }
    req.usuarioId = data.user.id;
    req.token = token;
    return true;
  }
}
