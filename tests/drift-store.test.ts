import { beforeEach, describe, expect, it, vi } from 'vitest';

const prisma = vi.hoisted(() => ({
  driftRule: { findMany: vi.fn(), update: vi.fn() },
  driftSettings: { findUnique: vi.fn() },
}));
vi.mock('../src/lib/db', () => ({ prisma }));
const analysis = vi.hoisted(() => ({ current: null as unknown }));
vi.mock('../src/lib/load-analysis', () => ({ loadAnalysis: async () => analysis.current }));

const { editData, persistStatuses } = await import('../src/lib/drift-store');
const { runDrift } = await import('../src/lib/drift');
const { SAMPLE_NOW, sampleAnalysis } = await import('./drift-sample');

const row = { id: 1, type: 'single_stock', label: 'Cap', assetClass: null, sector: null, value: '10', width: '0', previousStatus: 'breached' };
const result = (status: string) => ({ id: 1, status }) as never;

beforeEach(() => {
  vi.clearAllMocks();
  prisma.driftSettings.findUnique.mockResolvedValue({ bandMode: 'absolute', recoveryMargin: '0.5', coverageThreshold: '80' });
});

describe('persistStatuses', () => {
  it('never overwrites a stored breached with unknown', async () => {
    await persistStatuses([result('unknown')], { 1: 'breached' });
    expect(prisma.driftRule.update).not.toHaveBeenCalled();
  });

  it('stores ok and breached when they change, and skips unchanged', async () => {
    await persistStatuses([result('ok')], { 1: 'breached' });
    expect(prisma.driftRule.update).toHaveBeenCalledWith({ where: { id: 1 }, data: { previousStatus: 'ok' } });
    prisma.driftRule.update.mockClear();
    await persistStatuses([result('ok')], { 1: 'ok' });
    expect(prisma.driftRule.update).not.toHaveBeenCalled();
  });
});

describe('runDrift', () => {
  it('keeps a stored breached when every rule goes unknown on stale prices', async () => {
    analysis.current = sampleAnalysis();
    prisma.driftRule.findMany.mockResolvedValue([row]);
    const out = await runDrift(new Date('2026-12-02T15:00:00Z'));
    expect(out.rules[0].status).toBe('unknown');
    expect(prisma.driftRule.update).not.toHaveBeenCalled();
  });

  it('stores a new breach once and not again on the next run', async () => {
    analysis.current = sampleAnalysis();
    prisma.driftRule.findMany.mockResolvedValue([{ ...row, previousStatus: null }]);
    const out = await runDrift(SAMPLE_NOW);
    expect(out.rules[0].status).toBe('breached');
    expect(prisma.driftRule.update).toHaveBeenCalledWith({ where: { id: 1 }, data: { previousStatus: 'breached' } });
    prisma.driftRule.update.mockClear();
    prisma.driftRule.findMany.mockResolvedValue([row]);
    await runDrift(SAMPLE_NOW);
    expect(prisma.driftRule.update).not.toHaveBeenCalled();
  });
});

describe('editData', () => {
  const current = { ...row, value: { toString: () => '10' }, width: { toString: () => '0' } } as never;
  const same = { type: 'single_stock', label: 'Cap', value: 10, width: 0, assetClass: null, sector: null };

  it('keeps the stored status on a label change', () => {
    expect(editData(current, { ...same, label: 'Renamed' })).not.toHaveProperty('previousStatus');
  });

  it.each([
    ['value', { value: 8 }],
    ['width', { width: 1 }],
    ['type', { type: 'top10' }],
    ['assetClass', { assetClass: 'bond' }],
    ['sector', { sector: 'energy' }],
  ])('clears the stored status when %s changes', (_k, change) => {
    expect(editData(current, { ...same, ...change })).toMatchObject({ previousStatus: null });
  });
});
