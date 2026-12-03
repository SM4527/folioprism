import { beforeEach, describe, expect, it, vi } from 'vitest';

const prisma = vi.hoisted(() => ({
  driftRule: { findMany: vi.fn(), findUnique: vi.fn(), update: vi.fn(), create: vi.fn(), deleteMany: vi.fn() },
  driftSettings: { findUnique: vi.fn(), upsert: vi.fn() },
}));
vi.mock('../src/lib/db', () => ({ prisma }));
vi.mock('next/server', () => ({ connection: async () => {} }));
const analysis = vi.hoisted(() => ({ current: null as unknown }));
vi.mock('../src/lib/load-analysis', () => ({ loadAnalysis: async () => analysis.current }));

const drift = await import('../src/app/api/drift/route');
const rules = await import('../src/app/api/drift/rules/route');
const rule = await import('../src/app/api/drift/rules/[id]/route');
const settings = await import('../src/app/api/drift/settings/route');
const { sampleAnalysis } = await import('./drift-sample');

const HOST = { host: 'localhost:8420' };
const json = { ...HOST, 'content-type': 'application/json' };
const req = (method: string, body?: unknown, headers: Record<string, string> = json) =>
  new Request('http://localhost:8420/api/drift', { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
const ctx = (id: string) => ({ params: Promise.resolve({ id }) }) as Parameters<typeof rule.PATCH>[1];

const stored = { id: 1, type: 'single_stock', label: 'Cap', assetClass: null, sector: null, value: '10', width: '0', previousStatus: null };
const valid = { type: 'single_stock', label: 'Cap', value: 10, width: 0 };

beforeEach(() => {
  vi.clearAllMocks();
  prisma.driftSettings.findUnique.mockResolvedValue({ bandMode: 'absolute', recoveryMargin: '0.5', coverageThreshold: '80' });
});

describe('GET /api/drift', () => {
  it('returns asOf, priceTime, coveragePct, bandMode and percentage-only rules', async () => {
    analysis.current = sampleAnalysis();
    prisma.driftRule.findMany.mockResolvedValue([stored]);
    const body = await (await drift.GET(req('GET', undefined, HOST))).json();
    expect(Object.keys(body).sort()).toEqual(['asOf', 'bandMode', 'coveragePct', 'priceTime', 'rules']);
    expect(body.priceTime).toBe('2026-11-18T21:00:00.000Z');
    expect(body.bandMode).toBe('absolute');
    expect(Object.keys(body.rules[0]).sort()).toEqual(
      ['base', 'id', 'label', 'lower', 'marginClamped', 'reason', 'recovering', 'recoveryMargin', 'status', 'subjects', 'target', 'type', 'actual', 'upper'].sort(),
    );
    expect(JSON.stringify(body)).not.toMatch(/cents|dollar|valueCents|totalCents/i);
  });

  it('refuses a non-loopback host', async () => {
    const res = await drift.GET(req('GET', undefined, { host: 'evil.example' }));
    expect(res.status).toBe(403);
    expect(prisma.driftRule.findMany).not.toHaveBeenCalled();
  });
});

describe('rule routes', () => {
  it('POST creates a rule and rejects a bad body', async () => {
    prisma.driftRule.create.mockResolvedValue(stored);
    const ok = await rules.POST(req('POST', valid));
    expect(ok.status).toBe(201);
    expect(await ok.json()).toMatchObject({ id: 1, value: 10 });
    const bad = await rules.POST(req('POST', { type: 'sector', label: 'x', value: 10 }));
    expect(bad.status).toBe(400);
    expect((await rules.POST(req('POST', valid, HOST))).status).toBe(415);
  });

  it('PATCH 404s on a missing rule and 400s on a bad body', async () => {
    prisma.driftRule.findUnique.mockResolvedValue(null);
    expect((await rule.PATCH(req('PATCH', valid), ctx('9'))).status).toBe(404);
    prisma.driftRule.findUnique.mockResolvedValue(stored);
    expect((await rule.PATCH(req('PATCH', { ...valid, value: 120 }), ctx('1'))).status).toBe(400);
    expect((await rule.PATCH(req('PATCH', valid), ctx('x'))).status).toBe(400);
  });

  it('PATCH with a new label keeps the stored status; with a new cap it clears it', async () => {
    prisma.driftRule.findUnique.mockResolvedValue({ ...stored, previousStatus: 'breached' });
    prisma.driftRule.update.mockResolvedValue(stored);
    await rule.PATCH(req('PATCH', { ...valid, label: 'Renamed' }), ctx('1'));
    expect(prisma.driftRule.update.mock.calls[0][0].data).not.toHaveProperty('previousStatus');
    await rule.PATCH(req('PATCH', { ...valid, value: 8 }), ctx('1'));
    expect(prisma.driftRule.update.mock.calls[1][0].data).toMatchObject({ previousStatus: null });
  });

  it('DELETE returns 204, or 404 when nothing was deleted', async () => {
    prisma.driftRule.deleteMany.mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 });
    expect((await rule.DELETE(req('DELETE', undefined, HOST), ctx('1'))).status).toBe(204);
    expect((await rule.DELETE(req('DELETE', undefined, HOST), ctx('1'))).status).toBe(404);
  });
});

describe('PATCH /api/drift/settings', () => {
  it('saves valid fields and rejects an unknown band mode', async () => {
    const ok = await settings.PATCH(req('PATCH', { bandMode: 'relative' }));
    expect(ok.status).toBe(200);
    expect(prisma.driftSettings.upsert).toHaveBeenCalledWith({
      where: { id: 1 },
      create: { id: 1, bandMode: 'relative' },
      update: { bandMode: 'relative' },
    });
    expect((await settings.PATCH(req('PATCH', { bandMode: 'wide' }))).status).toBe(400);
  });
});
