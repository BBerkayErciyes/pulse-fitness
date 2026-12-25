export const fullName = (firstName: string | null, lastName: string | null, fallback: string) =>
  `${firstName ?? ""} ${lastName ?? ""}`.trim() || fallback;

/** First value of a search param, trimmed; null when empty. */
export function firstParam(value: string | string[] | undefined): string | null {
  const v = (Array.isArray(value) ? value[0] : value)?.trim();
  return v ? v : null;
}
