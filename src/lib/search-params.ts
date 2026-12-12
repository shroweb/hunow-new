// Tiny URL ?query checkers for route validateSearch. Kept out of zod so every page
// doesn't download the whole zod library. Anything invalid is simply dropped.

export const str = (v: unknown): string | undefined =>
  typeof v === "string" && v !== "" ? v : typeof v === "number" ? String(v) : undefined;

export const oneOf = <T extends string>(v: unknown, options: readonly T[]): T | undefined =>
  options.includes(v as T) ? (v as T) : undefined;

export const posInt = (v: unknown): number | undefined => {
  const n = typeof v === "string" ? Number(v) : v;
  return typeof n === "number" && Number.isSafeInteger(n) && n > 0 ? n : undefined;
};

/** true for `true` or "true"; anything else is undefined */
export const flag = (v: unknown): true | undefined => (v === true || v === "true" ? true : undefined);

/** Marks every search param optional (links needn't pass them) and drops empty ones. */
export function optional<T extends Record<string, unknown>>(o: T): Partial<T> {
  const out: Partial<T> = {};
  for (const k in o) if (o[k] !== undefined) out[k] = o[k];
  return out;
}
