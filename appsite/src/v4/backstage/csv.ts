/**
 * One cell of a CSV that Backstage hands to a spreadsheet: quoted, its
 * quotes doubled, and text that starts as a formula would (= + - @, a tab
 * or a return) led by an apostrophe, so a buyer whose sign-in name is a
 * formula is read as that name and not run. Numbers are left as they are.
 */
export function csvCell(v: unknown): string {
  const s = String(v ?? "");
  return `"${(typeof v === "string" && /^[=+\-@\t\r]/.test(s) ? `'${s}` : s).replaceAll('"', '""')}"`;
}
