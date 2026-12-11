import { Injectable, Logger, OnModuleInit, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createClient, SupabaseClient } from '@supabase/supabase-js';

/**
 * Quita comillas y TODOS los espacios o saltos de línea: al pegar una clave en Render o en .env
 * a veces se cuela un espacio en medio, y entonces Supabase rechaza la solicitud.
 */
export function limpiarValor(valor: string | undefined): string {
  return (valor ?? '').replace(/\s+/g, '').replace(/^["']|["']$/g, '');
}

/**
 * Crea clientes de Supabase.
 * - forUser(): actúa como el usuario conectado, así los permisos por rol
 *   (Row Level Security) se aplican en la base de datos.
 * - admin(): usa la clave secreta (service role). Solo se usa para crear
 *   usuarios y cambiar contraseñas, nunca se envía al navegador.
 */
@Injectable()
export class SupabaseService implements OnModuleInit {
  private readonly log = new Logger('Supabase');
  private adminClient?: SupabaseClient;

  constructor(private readonly config: ConfigService) {}

  get url(): string {
    const raw = limpiarValor(this.config.get<string>('SUPABASE_URL'));
    try {
      return new URL(raw).origin; // quita /rest/v1 o barras de más si se pegaron por error
    } catch {
      return raw;
    }
  }

  private get anonKey(): string {
    return limpiarValor(this.config.get<string>('SUPABASE_ANON_KEY'));
  }

  private get serviceKey(): string {
    return limpiarValor(this.config.get<string>('SUPABASE_SERVICE_ROLE_KEY'));
  }

  /** Revisa al arrancar que backend/.env esté bien y que Supabase responda. */
  async onModuleInit() {
    if (process.env.NODE_ENV === 'test') return;
    const problemas: string[] = [];
    if (!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(this.url))
      problemas.push(`SUPABASE_URL no parece correcta ("${this.url || 'vacía'}"). Debe ser como https://xxxx.supabase.co`);
    if (!this.anonKey || this.anonKey.includes('tu-anon-key')) problemas.push('Falta SUPABASE_ANON_KEY');
    if (!this.serviceKey)
      this.log.warn('Falta SUPABASE_SERVICE_ROLE_KEY: la administradora no podrá crear usuarios desde el sistema.');
    if (problemas.length) {
      problemas.forEach((p) => this.log.error(`backend/.env: ${p}`));
      return;
    }
    try {
      const res = await fetch(`${this.url}/auth/v1/settings`, { headers: { apikey: this.anonKey } });
      if (res.ok) this.log.log('Conectado a Supabase correctamente');
      else this.log.error(`Supabase respondió ${res.status}. Revisa SUPABASE_ANON_KEY en backend/.env`);
    } catch (e) {
      this.log.error(`No se pudo conectar con Supabase (${(e as Error).message}). Revisa SUPABASE_URL e internet.`);
    }
  }

  /** Cliente que actúa como el usuario conectado. */
  forUser(accessToken: string): SupabaseClient {
    return createClient(this.url, this.anonKey, {
      global: { headers: { Authorization: `Bearer ${accessToken}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }

  /** Cliente con permisos totales. Solo para administrar usuarios (Auth). */
  admin(): SupabaseClient {
    if (!this.serviceKey) {
      throw new ServiceUnavailableException(
        'Falta SUPABASE_SERVICE_ROLE_KEY en backend/.env. Cópiala de Supabase > Project Settings > API Keys (secret / service_role) y reinicia el backend.',
      );
    }
    this.adminClient ??= createClient(this.url, this.serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    return this.adminClient;
  }
}
