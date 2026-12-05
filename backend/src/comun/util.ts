import { BadRequestException } from '@nestjs/common';
import type { PostgrestError } from '@supabase/supabase-js';

/** Convierte errores de la base de datos en mensajes claros. */
export function traducir(error: PostgrestError | { message: string; code?: string }): string {
  const m = error.message ?? 'Error desconocido';
  if (error.code === '23505') {
    if (m.includes('productos_nombre_unico')) return 'Ya existe un producto con ese nombre';
    if (m.includes('codigo')) return 'Ya existe un producto con ese código';
    if (m.includes('rtn')) return 'Ya existe un registro con ese RTN';
    if (m.includes('identidad')) return 'Ya existe una persona con ese número de identidad';
    if (m.includes('periodo')) return 'Ya se registró el pago de esa persona para ese período';
    if (m.includes('numero_factura')) return 'Esa factura de ese proveedor ya fue registrada';
    return 'Ese registro ya existe';
  }
  if (error.code === '23514') return 'Hay un dato con un valor no permitido (revisa montos y cantidades)';
  if (error.code === '42501' || m.includes('row-level security'))
    return 'Tu rol no tiene permiso para hacer esto';
  return m;
}

/** Devuelve los datos o lanza un error 400 con mensaje en español. */
export function ok<T>(res: { data: T; error: PostgrestError | null }): NonNullable<T> {
  if (res.error) throw new BadRequestException(traducir(res.error));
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
