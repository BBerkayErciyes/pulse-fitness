type Cell = string | number | Date | null | undefined;

/**
 * Builds a CSV file for spreadsheet programs: UTF-8 with a BOM, and semicolons
 * because Excel with Turkish settings splits columns on them.
 *
 * Values starting with = + - @ (or tab / CR) are prefixed with an apostrophe:
 * members choose their own names, and a spreadsheet would run them as formulas.
 */
export function toCsv(header: string[], rows: Cell[][]): string {
  const cell = (value: Cell) => {
    if (value === null || value === undefined) return "";
    if (typeof value === "number") return String(value);
    const text = value instanceof Date ? value.toISOString() : value;
    const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
    return /[";\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
  };
  return `\uFEFF${[header, ...rows].map((r) => r.map(cell).join(";")).join("\r\n")}\r\n`;
}

export const csvResponse = (filename: string, body: string) =>
  new Response(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
