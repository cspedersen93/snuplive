/**
 * Én celle til en CSV-fil (semikolon, til dansk Excel).
 * En tekst, der starter med =, +, - eller @, læser Excel som en formel. Skriver en bruger en formel som sit navn,
 * ville den blive kørt, når filen åbnes. Derfor får sådan en tekst en apostrof foran, så Excel viser den som tekst.
 * Rigtige tal (fx beløb og negative beløb) bliver ikke rørt.
 */
export function csvCell(v: unknown): string {
  let s = v == null ? "" : String(v);
  const isNumber = typeof v === "number" || /^[+-]?\d+([.,]\d+)?$/.test(s);
  if (!isNumber && /^[\s]*[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
