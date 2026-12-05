import { BadRequestException } from '@nestjs/common';
import { dineroOpcional, documentos, fechaValida, soloDigitos, texto, traducir } from './util.js';

describe('validaciones comunes', () => {
  it('soloDigitos quita guiones y espacios', () => {
    expect(soloDigitos('0801-1990-12345')).toBe('0801199012345');
    expect(soloDigitos('  ')).toBeNull();
  });

  it('texto recorta y convierte vacío en null', () => {
    expect(texto('  hola ')).toBe('hola');
    expect(texto('')).toBeNull();
  });

  it('acepta RTN de 14 números e identidad de 13, con guiones', () => {
    expect(documentos({ rtn: '0801-1990-123456', identidad: '0801-1990-12345' }, { rtn: true, identidad: true }))
      .toEqual({ rtn: '08011990123456', identidad: '0801199012345' });
  });

  it('rechaza RTN, identidad y teléfono incompletos', () => {
    expect(() => documentos({ rtn: '123' }, { rtn: true })).toThrow(BadRequestException);
    expect(() => documentos({ identidad: '0801' }, { identidad: true })).toThrow('13 números');
    expect(() => documentos({ telefono: '2222' }, { telefono: true })).toThrow('8 números');
    expect(documentos({ telefono: '9999-8888' }, { telefono: true })).toEqual({ telefono: '9999-8888' });
  });

  it('fechaValida exige AAAA-MM-DD real', () => {
    expect(fechaValida('2026-12-05', 'La fecha')).toBe('2026-12-05');
    expect(() => fechaValida('05/12/2026', 'La fecha')).toThrow(BadRequestException);
    expect(() => fechaValida('2026-02-30', 'La fecha')).toThrow(BadRequestException);
  });

  it('dineroOpcional no acepta negativos', () => {
    expect(dineroOpcional('', 'El costo')).toBeNull();
    expect(dineroOpcional('12.5', 'El costo')).toBe(12.5);
    expect(() => dineroOpcional(-1, 'El costo')).toThrow(BadRequestException);
  });

  it('traduce errores de la base a mensajes claros', () => {
    expect(traducir({ code: '23505', message: 'duplicate key value violates unique constraint "cierres_turno_abierto"' })).toBe('Ya tienes una caja abierta');
    expect(traducir({ code: '23514', message: 'violates check constraint "existencias_no_negativas"' })).toBe('No hay suficientes existencias para hacer esto');
    expect(traducir({ code: '42501', message: 'permission denied for table cobros' })).toBe('Tu rol no tiene permiso para hacer esto');
    expect(traducir({ message: 'No hay caja abierta' })).toBe('No hay caja abierta');
  });
});
