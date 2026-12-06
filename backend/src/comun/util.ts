import { BadRequestException, Logger } from '@nestjs/common';

const registro = new Logger('BaseDeDatos');
import type { PostgrestError } from '@supabase/supabase-js';

/** Convierte errores de la base de datos en mensajes claros. */
export function traducir(error: PostgrestError | { message: string; code?: string }): string {
  const m = error.message ?? 'Error desconocido';
  if (error.code === '23505') {
    if (m.includes('productos_nombre_unico')) return 'Ya existe un producto con ese nombre';
    if (m.includes('codigo')) return 'Ya existe un producto con ese código';
    if (m.includes('rtn')) return 'Ya existe un registro con ese RTN';
    if (m.includes('identidad')) return 'Ya existe una persona con ese número de identidad';
    if (m.includes('turno_abierto')) return 'Ya tienes una caja abierta';
    if (m.includes('periodo')) return 'Ya se registró el pago de esa persona para ese período';
    if (m.includes('numero_factura')) return 'Esa factura de ese proveedor ya fue registrada';
    return 'Ese registro ya existe';
  }
  if (error.code === '23514') {
    if (m.includes('rtn')) return 'El RTN debe tener 14 números';
    if (m.includes('identidad')) return 'El número de identidad debe tener 13 números';
    if (m.includes('telefono')) return 'El teléfono debe tener al menos 8 números';
    if (m.includes('precio_mayor')) return 'El precio por mayor no puede ser mayor que el precio individual';
    if (m.includes('existencias_no_negativas')) return 'No hay suficientes existencias para hacer esto';
    if (m.includes('cai')) return 'El CAI no tiene el formato correcto (6-6-6-6-6-2 letras y números)';
    return 'Hay un dato con un valor no permitido (revisa montos y cantidades)';
  }
  if (error.code === '42501' || m.includes('permission denied') || m.includes('row-level security'))
    return 'Tu rol no tiene permiso para hacer esto';
  return m;
}

/** Devuelve los datos o lanza un error 400 con mensaje en español. */
export function ok<T>(res: { data: T; error: PostgrestError | null }): NonNullable<T> {
  if (res.error) {
    // Queda en la ventana del backend para poder revisar qué falló (sin datos de clientes).
    registro.error(`${res.error.code ?? ''} ${res.error.message}${res.error.hint ? ` · ${res.error.hint}` : ''}`);
    throw new BadRequestException(traducir(res.error));
  }
  return res.data as NonNullable<T>;
}

/** Fecha de hoy en Honduras (AAAA-MM-DD). */
export function hoy(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Tegucigalpa' });
}

export function requerido(valor: unknown, campo: string) {
  if (valor === undefined || valor === null || (typeof valor === 'string' && valor.trim() === ''))
    throw new BadRequestException(`Falta ${campo}`);
}

export function numeroPositivo(valor: unknown, campo: string, permitirCero = false): number {
  const n = Number(valor);
  if (!Number.isFinite(n) || n < 0 || (!permitirCero && n === 0))
    throw new BadRequestException(`${campo} debe ser un número ${permitirCero ? 'mayor o igual a 0' : 'mayor que 0'}`);
  return n;
}

/** Deja solo los campos permitidos de un objeto. */
export function solo<T extends object>(obj: T, campos: string[]): Partial<T> {
  return Object.fromEntries(
    Object.entries(obj ?? {}).filter(([k, v]) => campos.includes(k) && v !== undefined),
  ) as Partial<T>;
}

/** Texto limpio o null si viene vacío. */
export function texto(valor: unknown): string | null {
  if (valor === undefined || valor === null) return null;
  const t = String(valor).trim();
  return t === '' ? null : t;
}

/** Deja solo los números (para RTN, identidad y teléfono). Devuelve null si queda vacío. */
export function soloDigitos(valor: unknown): string | null {
  if (valor === undefined || valor === null) return null;
  const d = String(valor).replace(/\D/g, '');
  return d === '' ? null : d;
}

/** Monto en lempiras (0 o más, máximo 2 decimales). Devuelve null si viene vacío. */
export function dineroOpcional(valor: unknown, campo: string): number | null {
  if (valor === undefined || valor === null || valor === '') return null;
  const n = Number(valor);
  if (!Number.isFinite(n) || n < 0) throw new BadRequestException(`${campo} debe ser un número mayor o igual a 0`);
  if (n > 10_000_000) throw new BadRequestException(`${campo} es demasiado grande`);
  return Math.round(n * 100) / 100;
}

/** Valida una fecha AAAA-MM-DD. */
export function fechaValida(valor: unknown, campo: string): string {
  const t = String(valor ?? '');
  const d = /^\d{4}-\d{2}-\d{2}$/.test(t) ? new Date(`${t}T00:00:00Z`) : null;
  if (!d || Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== t) throw new BadRequestException(`${campo} no es una fecha válida`);
  return t;
}

/** Valida RTN (14), identidad (13) y teléfono (8 a 15 números). Devuelve los valores limpios. */
export function documentos(body: Record<string, unknown>, campos: { rtn?: boolean; identidad?: boolean; telefono?: boolean }) {
  const out: Record<string, string | null> = {};
  if (campos.rtn && 'rtn' in body) {
    out.rtn = soloDigitos(body.rtn);
    if (out.rtn && out.rtn.length !== 14) throw new BadRequestException('El RTN debe tener 14 números');
  }
  if (campos.identidad && 'identidad' in body) {
    out.identidad = soloDigitos(body.identidad);
    if (out.identidad && out.identidad.length !== 13) throw new BadRequestException('El número de identidad debe tener 13 números');
  }
  if (campos.telefono && 'telefono' in body) {
    out.telefono = texto(body.telefono);
    const n = soloDigitos(out.telefono)?.length ?? 0;
    if (out.telefono && (n < 8 || n > 15)) throw new BadRequestException('El teléfono debe tener al menos 8 números');
  }
  return out;
}
