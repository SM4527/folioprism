import { prisma } from '@/lib/db';
import { DriftRule, DriftSettings } from '@/lib/engine/drift';
import type { DriftResult, PreviousStatus } from '@/lib/engine/drift';

/** The stored fields a rule's meaning depends on; changing any of them clears its stored status. */
const MEANING = ['type', 'value', 'width', 'assetClass', 'sector'] as const;

/** A rule on the wire for the Targets screen: `value` is the target (asset class) or cap, as a number. */
export type RuleRow = ReturnType<typeof toRuleRow>;

type Stored = Awaited<ReturnType<typeof prisma.driftRule.findMany>>[number];

export function toRuleRow(r: Stored) {
  return {
    id: r.id,
    type: r.type,
    label: r.label,
    assetClass: r.assetClass,
    sector: r.sector,
    value: Number(r.value),
    width: Number(r.width),
  };
}

/** Engine rule from a stored row. */
export function toEngineRule(r: Stored): DriftRule {
  const base = { id: r.id, label: r.label, width: Number(r.width) };
  const value = Number(r.value);
  if (r.type === 'asset_class') return DriftRule.parse({ ...base, type: r.type, assetClass: r.assetClass, target: value });
  if (r.type === 'sector') return DriftRule.parse({ ...base, type: r.type, sector: r.sector, cap: value });
  return DriftRule.parse({ ...base, type: r.type, cap: value });
}

export const readStoredRules = () => prisma.driftRule.findMany({ orderBy: { id: 'asc' } });

/** The settings row, or the defaults when it is missing. */
export async function readSettings(): Promise<DriftSettings> {
  const row = await prisma.driftSettings.findUnique({ where: { id: 1 } });
  if (!row) return DriftSettings.parse({});
  return DriftSettings.parse({
    bandMode: row.bandMode,
    recoveryMargin: Number(row.recoveryMargin),
    coverageThreshold: Number(row.coverageThreshold),
  });
}

export const previousStatusOf = (rules: Stored[]): PreviousStatus =>
  Object.fromEntries(rules.map((r) => [r.id, r.previousStatus ?? undefined]));

/** Store ok or breached per rule; unknown never overwrites, and an unchanged status is not written. */
export async function persistStatuses(results: DriftResult[], before: PreviousStatus) {
  const changed = results.filter((r) => r.status !== 'unknown' && r.status !== before[r.id]);
  await Promise.all(
    changed.map((r) => prisma.driftRule.update({ where: { id: r.id }, data: { previousStatus: r.status as 'ok' | 'breached' } })),
  );
}

/** Data for an edit: the status is cleared only when a field that changes the rule's meaning changes. */
export function editData(current: Stored, next: Record<string, unknown>) {
  const norm = (k: string, v: unknown) => (v == null ? null : k === 'value' || k === 'width' ? Number(v) : v);
  const meaningChanged = MEANING.some((k) => k in next && norm(k, next[k]) !== norm(k, current[k]));
  return meaningChanged ? { ...next, previousStatus: null } : next;
}
