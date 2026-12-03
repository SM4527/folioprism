import { loadAnalysis } from '@/lib/load-analysis';
import { persistStatuses, previousStatusOf, readSettings, readStoredRules, toEngineRule } from '@/lib/drift-store';
import { evaluateDrift } from '@/lib/engine/drift';

/** The GET /api/drift payload: percentages only, no dollar amounts. */
export async function runDrift(now = new Date()) {
  const [analysis, stored, settings] = await Promise.all([loadAnalysis(true), readStoredRules(), readSettings()]);
  const before = previousStatusOf(stored);
  const results = evaluateDrift(analysis, stored.map(toEngineRule), settings, before, now);
  await persistStatuses(results, before);
  return {
    asOf: now.toISOString(),
    priceTime: analysis.summary.asOf,
    coveragePct: analysis.intersection.coverage.equityLookThroughPct,
    bandMode: settings.bandMode,
    rules: results,
  };
}
