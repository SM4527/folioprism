/** Names of this app on the Docker networks (container and Compose service names in docker/*.yml). */
const OWN_NAMES = ['folioprism-app', 'folioprism-personal-app', 'app'];
const BASE_HOSTS = ['localhost', '127.0.0.1', '::1', 'host.docker.internal', ...OWN_NAMES];

const HOST_RE = /^(\[[0-9a-f:]+\]|[a-z0-9.-]+)(:\d+)?$/i;

/** Lowercase hostname of a Host header value or an origin URL; null if malformed. */
function hostnameOf(value: string, isOrigin: boolean): string | null {
  if (!isOrigin) {
    const match = HOST_RE.exec(value);
    return match ? match[1].replace(/^\[(.*)\]$/, '$1').toLowerCase() : null;
  }
  try {
    const url = new URL(value);
    if (url.username || url.password) return null;
    return url.hostname.replace(/^\[(.*)\]$/, '$1').toLowerCase() || null;
  } catch {
    return null;
  }
}

function isAllowedHost(hostname: string | null): boolean {
  if (!hostname) return false;
  const extra = (process.env.FOLIOPRISM_ALLOWED_HOSTS ?? '').split(',').map((h) => h.trim().toLowerCase());
  return BASE_HOSTS.includes(hostname) || extra.includes(hostname);
}

/** Printable ASCII only, capped at 100 characters, safe to log. */
export function sanitizeForLog(value: string): string {
  return value.replace(/[^\x20-\x7e]/g, '').slice(0, 100);
}

/**
 * DNS-rebinding and cross-site check on the Host and Origin headers (X-Forwarded-* is never read).
 * Returns null when allowed, otherwise the rejected hostname (sanitized) for logging.
 */
export function hostGuard(headers: Pick<Headers, 'get'>): string | null {
  const host = headers.get('host');
  if (host === null || !isAllowedHost(hostnameOf(host, false))) return sanitizeForLog(host ?? '(none)');
  const origin = headers.get('origin');
  if (origin !== null && !isAllowedHost(hostnameOf(origin, true))) {
    return sanitizeForLog(hostnameOf(origin, true) ?? '(invalid origin)');
  }
  return null;
}

/**
 * Per-route defense in depth, same rules as the proxy (CR-01).
 * Returns a 403/415 response to send back, or null when the request may proceed.
 * Pass the required media type for routes that read a body.
 */
export function rejectCrossSite(request: Request, contentType?: string): Response | null {
  if (hostGuard(request.headers) !== null) return Response.json({ error: 'Forbidden' }, { status: 403 });
  const type = request.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
  if (contentType && type !== contentType) {
    return Response.json({ error: `Content-Type must be ${contentType}` }, { status: 415 });
  }
  return null;
}
