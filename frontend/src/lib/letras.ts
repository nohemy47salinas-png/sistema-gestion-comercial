/** Convierte un monto a letras para la factura: 227 → "doscientos veintisiete lempiras con 00/100". */

const UNIDADES = ["", "uno", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve", "diez",
  "once", "doce", "trece", "catorce", "quince", "dieciséis", "diecisiete", "dieciocho", "diecinueve", "veinte",
  "veintiuno", "veintidós", "veintitrés", "veinticuatro", "veinticinco", "veintiséis", "veintisiete", "veintiocho", "veintinueve"];
const DECENAS = ["", "", "", "treinta", "cuarenta", "cincuenta", "sesenta", "setenta", "ochenta", "noventa"];
const CENTENAS = ["", "ciento", "doscientos", "trescientos", "cuatrocientos", "quinientos", "seiscientos", "setecientos", "ochocientos", "novecientos"];

function hasta999(n: number): string {
  if (n === 0) return "";
  if (n === 100) return "cien";
  const c = Math.floor(n / 100), r = n % 100;
  let t = CENTENAS[c];
  if (r > 0) {
    const d = r < 30 ? UNIDADES[r] : DECENAS[Math.floor(r / 10)] + (r % 10 ? ` y ${UNIDADES[r % 10]}` : "");
    t = t ? `${t} ${d}` : d;
  }
  return t;
}

/** "uno" se apocopa a "un" delante de "mil", "millón" y "lempiras". */
const apocopar = (t: string) => t.replace(/veintiuno$/, "veintiún").replace(/uno$/, "un");

export function enteroALetras(n: number): string {
  if (n === 0) return "cero";
  const millones = Math.floor(n / 1_000_000), miles = Math.floor((n % 1_000_000) / 1000), resto = n % 1000;
  const partes: string[] = [];
  if (millones) partes.push(millones === 1 ? "un millón" : `${apocopar(enteroALetras(millones))} millones`);
  if (miles) partes.push(miles === 1 ? "mil" : `${apocopar(hasta999(miles))} mil`);
  if (resto) partes.push(hasta999(resto));
  return partes.join(" ");
}

export function montoEnLetras(monto: number | string): string {
  const centavos = Math.round(Number(monto) * 100);
  const entero = Math.floor(centavos / 100);
  const cent = String(centavos % 100).padStart(2, "0");
  const letras = apocopar(enteroALetras(entero));
  return `${letras} ${entero === 1 ? "lempira" : "lempiras"} con ${cent}/100`;
}
