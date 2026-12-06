import { origenesPermitidos } from './cors.js';

describe('origenesPermitidos', () => {
  it('acepta varias direcciones y quita la barra final', () => {
    expect(origenesPermitidos('https://bodega.vercel.app/, https://rivera.hn', false))
      .toEqual(['https://bodega.vercel.app', 'https://rivera.hn']);
  });
  it('en producción no deja entrar a la red local salvo que se pida', () => {
    expect(origenesPermitidos('https://rivera.hn', false).some((o) => o instanceof RegExp)).toBe(false);
    const conRed = origenesPermitidos('https://rivera.hn', true);
    const re = conRed.find((o) => o instanceof RegExp) as RegExp;
    expect(re.test('http://192.168.1.20:3000')).toBe(true);
    expect(re.test('http://ejemplo.com:3000')).toBe(false);
  });
});
