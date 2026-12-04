import { describe, it, expect } from 'vitest';
import { NextRequest } from 'next/server';
import { afterEach } from 'vitest';
import { hostGuard, rejectCrossSite, sanitizeForLog } from '../src/lib/guard';
import { config, proxy } from '../src/proxy';

function req(headers: Record<string, string>) {
  return new Request('http://localhost:8420/api/holdings', { method: 'POST', headers });
}

const json = { host: 'localhost:8420', 'content-type': 'application/json' };

describe('rejectCrossSite', () => {
  it('allows same-origin requests from the app and from dev', () => {
    expect(rejectCrossSite(req({ ...json, origin: 'http://localhost:8420' }), 'application/json')).toBeNull();
    expect(rejectCrossSite(req({ ...json, host: 'localhost:3000', origin: 'http://localhost:3000' }), 'application/json')).toBeNull();
    expect(rejectCrossSite(req({ ...json, host: '127.0.0.1:8420' }), 'application/json')).toBeNull();
  });

  it('allows a charset parameter on the content type', () => {
    expect(rejectCrossSite(req({ ...json, 'content-type': 'application/json; charset=utf-8' }), 'application/json')).toBeNull();
  });

  it('rejects a foreign origin with 403', async () => {
    const res = rejectCrossSite(req({ ...json, origin: 'https://evil.example' }), 'application/json');
    expect(res?.status).toBe(403);
    expect(await res?.json()).toEqual({ error: 'Forbidden' });
  });

  it('rejects an opaque null origin and a lookalike origin', () => {
    expect(rejectCrossSite(req({ ...json, origin: 'null' }), 'application/json')?.status).toBe(403);
    expect(rejectCrossSite(req({ ...json, origin: 'http://localhost.evil.example' }), 'application/json')?.status).toBe(403);
  });

  it('rejects a non-localhost host (DNS rebinding) with 403', () => {
    expect(rejectCrossSite(req({ ...json, host: 'evil.example:8420' }), 'application/json')?.status).toBe(403);
    expect(rejectCrossSite(req({ 'content-type': 'application/json' }), 'application/json')?.status).toBe(403);
  });

  it('rejects a simple-request content type with 415', async () => {
    const res = rejectCrossSite(req({ ...json, 'content-type': 'text/plain' }), 'application/json');
    expect(res?.status).toBe(415);
    expect(await res?.json()).toEqual({ error: 'Content-Type must be application/json' });
    expect(rejectCrossSite(req({ host: 'localhost:8420' }), 'text/csv')?.status).toBe(415);
  });

  it('accepts text/csv for import and skips the type check when none is required', () => {
    expect(rejectCrossSite(req({ host: 'localhost:8420', 'content-type': 'text/csv' }), 'text/csv')).toBeNull();
    expect(rejectCrossSite(req({ host: 'localhost:8420' }))).toBeNull();
  });
});

const allowedHosts = [
  'localhost:8420',
  '127.0.0.1:8420',
  '[::1]:8420',
  'host.docker.internal:8430',
  'folioprism-app:3000',
  'folioprism-personal-app:3000',
  'app:3000',
  'LocalHost:8420',
  'shared-net-name:3000',
];
const rejectedHosts = ['example.com', 'localhost.evil.example', '127.0.0.1.nip.io', 'evil@localhost', ''];
const routes = ['/', '/api/analysis'];

function call(path: string, headers: Record<string, string>) {
  return proxy(new NextRequest(`http://localhost:8420${path}`, { headers }));
}

describe('proxy', () => {
  afterEach(() => {
    delete process.env.FOLIOPRISM_ALLOWED_HOSTS;
  });

  it.each(allowedHosts)('allows Host %s on pages and API routes', (host) => {
    process.env.FOLIOPRISM_ALLOWED_HOSTS = 'Shared-Net-Name, other';
    for (const path of routes) expect(call(path, { host }).status).toBe(200);
  });

  it.each(rejectedHosts)('rejects Host %j on pages and API routes', async (host) => {
    for (const path of routes) {
      const res = call(path, { host });
      expect(res.status).toBe(403);
      expect(await res.text()).toBe(path === '/' ? 'forbidden' : '{"error":"forbidden"}');
    }
  });

  it('rejects a missing Host', () => {
    expect(hostGuard(new Headers())).not.toBeNull();
  });

  it('rejects an allowed Host with a foreign Origin, including GET, without echoing it', async () => {
    for (const path of routes) {
      const res = call(path, { host: 'localhost:8420', origin: 'https://evil.example' });
      expect(res.status).toBe(403);
      expect(await res.text()).not.toContain('evil');
    }
  });

  it('allows a local Origin and no Origin', () => {
    expect(call('/api/analysis', { host: 'localhost:8420', origin: 'http://127.0.0.1:8420' }).status).toBe(200);
    expect(call('/api/analysis', { host: 'localhost:8420' }).status).toBe(200);
  });

  it('ignores X-Forwarded-Host', () => {
    expect(call('/', { host: 'example.com', 'x-forwarded-host': 'localhost' }).status).toBe(403);
  });

  it('sanitizes the logged hostname', () => {
    expect(sanitizeForLog('evil.example\r\nFAKE: log line\u0000')).toBe('evil.exampleFAKE: log line');
    expect(sanitizeForLog('a'.repeat(300))).toHaveLength(100);
    expect(hostGuard(new Headers({ host: 'example.com' }))).toBe('example.com');
  });

  it('rejects a Host with CRLF and logs it sanitized', () => {
    const raw = 'localhost\r\nX-Injected: 1';
    const headers = { get: (name: string) => (name === 'host' ? raw : null) };
    expect(hostGuard(headers)).toBe('localhostX-Injected: 1');
  });

  it('does not run on static assets but runs on pages and API routes', () => {
    const re = new RegExp(`^${config.matcher[0]}$`);
    for (const p of ['/_next/static/chunks/a.js', '/_next/image', '/favicon.ico']) expect(re.test(p)).toBe(false);
    for (const p of ['/', '/api/health', '/api/holdings']) expect(re.test(p)).toBe(true);
  });
});
