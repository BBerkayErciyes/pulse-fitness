import { expect, it } from "vitest";
import { safeNextPath } from "@/lib/safe-next";

it.each(["/dashboard", "/dashboard/profile?tab=1#x", "/pricing?plan=yearly"])("keeps %s", (v) => expect(safeNextPath(v, "/fallback")).toBe(v));

it.each([
  "//evil.com",
  "/\\evil.com",
  "/\t/evil.com",
  "/\n/evil.com",
  "/.//evil.com",
  "/x/..//evil.com",
  "https://evil.com",
  "javascript:alert(1)",
  "dashboard",
  "",
  undefined,
  ["/a", "/b"],
])("replaces %j with the fallback", (v) => expect(safeNextPath(v, "/fallback")).toBe("/fallback"));
