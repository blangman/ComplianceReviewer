// CSV for Excel: quoted where needed, UTF-8 with a byte-order mark so Excel reads accents and
// dashes correctly, and CRLF line ends.

/**
 * Cells starting with = + - @ (or a tab or carriage return) are run as formulas by spreadsheet
 * apps. Ad titles and names are user input, so prefix those with an apostrophe (CSV injection).
 */
function cell(v: string | number | null | undefined): string {
  if (v === null || v === undefined) return "";
  let s = String(v);
  if (typeof v === "string" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(header: string[], rows: (string | number | null | undefined)[][]): string {
  return "﻿" + [header, ...rows].map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}
