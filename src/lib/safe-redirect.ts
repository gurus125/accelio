/**
 * Where to send someone after sign-in. Only a path on this site is allowed:
 * "/counter" yes; "//evil.com", "/\evil.com", "https://evil.com" or anything
 * with hidden control characters falls back to the default. Pure.
 */
export function safeNextPath(next: string | null | undefined, fallback: string): string {
  if (!next) return fallback;
  if (!/^\/(?![/\\])/.test(next)) return fallback;
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f\\]/.test(next)) return fallback;
  return next;
}
