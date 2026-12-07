/** Helpers that stop data from the server being run as code in a page, a spreadsheet or a map label. */

export const escapeHtml = (v: unknown): string =>
  String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

/**
 * A spreadsheet runs a text cell that starts with = + - @ as a formula. Prefix it with an
 * apostrophe so it stays text. Real numbers (including negative ones) are left alone.
 */
export const spreadsheetSafe = (v: unknown): string => {
  const s = v === null || v === undefined ? "" : String(v);
  if (typeof v === "number" || /^-?\d+(\.\d+)?$/.test(s)) return s;
  return /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
};

export const csvCell = (v: unknown): string => `"${spreadsheetSafe(v).replace(/"/g, '""')}"`;
