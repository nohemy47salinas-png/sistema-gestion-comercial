import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createClient, SupabaseClient } from '@supabase/supabase-js';

/**
 * Crea clientes de Supabase.
 * Usamos el token del usuario en cada petición para que los permisos
 * por rol (Row Level Security) se apliquen en la base de datos.
 */
@Injectable()
export class SupabaseService {
  constructor(private readonly config: ConfigService) {}

  private get url(): string {
    return this.config.getOrThrow<string>('SUPABASE_URL');
  }

  private get anonKey(): string {
    return this.config.getOrThrow<string>('SUPABASE_ANON_KEY');
  }

  /** Cliente que actúa como el usuario conectado. */
  forUser(accessToken: string): SupabaseClient {
    return createClient(this.url, this.anonKey, {
      global: { headers: { Authorization: `Bearer ${accessToken}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
}
