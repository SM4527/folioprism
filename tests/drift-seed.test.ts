import { describe, expect, it } from 'vitest';
import { SAMPLE_COVERAGE_THRESHOLD, SAMPLE_DRIFT_RULES } from '../prisma/sample-data';
import { DriftSettings, evaluateDrift } from '../src/lib/engine/drift';
import { ruleCreateSchema } from '../src/lib/drift-rule-input';
import { toEngineRule } from '../src/lib/drift-store';
import { SAMPLE_NOW, sampleAnalysis } from './drift-sample';

const stored = SAMPLE_DRIFT_RULES.map((r, i) => ({ ...r, id: i + 1, previousStatus: null }));
const settings = DriftSettings.parse({ coverageThreshold: Number(SAMPLE_COVERAGE_THRESHOLD) });

describe('sample drift rules', () => {
  const analysis = sampleAnalysis();
  const results = evaluateDrift(analysis, stored.map((r) => toEngineRule(r as never)), settings, {}, SAMPLE_NOW);

  it('are valid rule bodies', () => {
    for (const r of SAMPLE_DRIFT_RULES) {
      expect(ruleCreateSchema.safeParse({ ...r, value: Number(r.value), width: Number(r.width) }).success).toBe(true);
    }
  });

  it('breach exactly one rule, the single-stock cap, and every other rule is ok', () => {
    const breached = results.filter((r) => r.status === 'breached');
    expect(breached.map((r) => r.type)).toEqual(['single_stock']);
    expect(results.filter((r) => r.status === 'ok')).toHaveLength(results.length - 1);
  });

  it('put the cap 1 to 1.5 pp below the top look-through stock', () => {
    const r = results.find((x) => x.type === 'single_stock')!;
    const gap = Number(r.actual) - Number(r.target);
    expect(gap).toBeGreaterThanOrEqual(1);
    expect(gap).toBeLessThanOrEqual(1.5);
    expect(r.subjects).toHaveLength(1);
    expect(r.subjects[0].overCap).toBe(true);
  });

  it('would be unknown on stale prices, which is why the test pins now', () => {
    const later = evaluateDrift(analysis, stored.map((r) => toEngineRule(r as never)), settings, {}, new Date('2026-12-02T15:00:00Z'));
    expect(new Set(later.map((r) => r.status))).toEqual(new Set(['unknown']));
  });
});
