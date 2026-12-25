import { describe, expect, it } from "vitest";
import { toCsv } from "@/lib/csv";

const line = (...cells: (string | number | Date | null)[]) => toCsv(["h"], [cells]).split("\r\n")[1];

describe("toCsv", () => {
  it("writes a BOM, the header and CRLF line ends", () => expect(toCsv(["a", "b"], [["1", "2"]])).toBe("\uFEFFa;b\r\n1;2\r\n"));
  it("quotes separators, quotes and line breaks", () => expect(line('a;b', 'say "hi"')).toBe('"a;b";"say ""hi"""'));
  it.each(["=1+1", "+90555", "-1", "@SUM(A1)", "\tx"])("defuses the formula %j", (v) => expect(line(v)).toBe(`'${v}`));
  it("keeps numbers, dates and empty cells", () => expect(line(5, new Date(0), null)).toBe("5;1970-01-01T00:00:00.000Z;"));
});
