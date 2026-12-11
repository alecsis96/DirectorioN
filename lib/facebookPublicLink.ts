const FACEBOOK_HOSTS = new Set(['facebook.com', 'www.facebook.com', 'm.facebook.com', 'fb.com', 'www.fb.com']);

/** Validates URL syntax and origin only. Public availability requires manual admin review. */
export function normalizeFacebookPageUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const raw = value.trim();
  if (!raw || raw.length > 300 || /[\s<>"'`]/.test(raw)) return null;
  const candidate = /^https:\/\//i.test(raw) ? raw : `https://${raw}`;
  let parsed: URL;
  try { parsed = new URL(candidate); } catch { return null; }
  if (parsed.protocol !== 'https:' || !FACEBOOK_HOSTS.has(parsed.hostname.toLowerCase())) return null;
  if (parsed.username || parsed.password || parsed.port || parsed.pathname === '/' || parsed.pathname.length < 2) return null;
  if (/\/(?:login|recover|help|share\.php)(?:\/|$)/i.test(parsed.pathname)) return null;
  return `${parsed.origin}${parsed.pathname}${parsed.search}`;
}

export function getVerifiedFacebookPageUrl(value: unknown, verified: unknown): string | null {
  return verified === true ? normalizeFacebookPageUrl(value) : null;
}
