import { Controller, Get, Req, UseGuards } from '@nestjs/common';
import { AuthGuard, type RequestConUsuario } from './auth.guard.js';

@Controller('auth')
export class AuthController {
  /** Devuelve quién está conectado y su rol (para armar el menú). */
  @Get('yo')
  @UseGuards(AuthGuard)
  yo(@Req() req: RequestConUsuario) {
    return req.perfil;
  }
}
