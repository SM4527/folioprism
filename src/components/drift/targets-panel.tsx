'use client';

import { useCallback, useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { SECTORS } from '@/lib/engine/taxonomy';
import { SECTOR_LABEL } from '@/components/prism-view/stock-analysis-card';
import { CardFrame } from '@/components/prism-view/card-frame';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { CAPTION, LABEL } from '@/components/styles';
import { ASSET_CLASSES, RULE_TYPES } from '@/lib/drift-labels';
import type { RuleRow } from '@/lib/drift-store';
import type { DriftData } from '@/components/drift/use-drift';

interface Draft {
  type: RuleRow['type'];
  label: string;
  assetClass: string;
  sector: string;
  value: string;
  width: string;
}

const EMPTY: Draft = { type: 'single_stock', label: '', assetClass: 'usStock', sector: 'technology', value: '', width: '0' };
const SELECT = 'h-8 rounded-[5px] border bg-card px-2 text-[13px]';
const FIELD = 'h-8 w-24 rounded-[5px] bg-card text-right font-mono text-[13px] md:text-[13px]';

const toDraft = (r: RuleRow): Draft => ({
  type: r.type,
  label: r.label,
  assetClass: r.assetClass ?? EMPTY.assetClass,
  sector: r.sector ?? EMPTY.sector,
  value: String(r.value),
  width: String(r.width),
});

/** The JSON body for a draft; only the field of its type is sent. */
function body(d: Draft) {
  const base = { type: d.type, label: d.label, value: Number(d.value), width: Number(d.width) };
  if (d.type === 'asset_class') return { ...base, assetClass: d.assetClass };
  if (d.type === 'sector') return { ...base, sector: d.sector };
  return base;
}

async function send(url: string, method: string, payload?: unknown): Promise<string | null> {
  const res = await fetch(url, {
    method,
    headers: { 'content-type': 'application/json' },
    body: payload === undefined ? undefined : JSON.stringify(payload),
  }).catch(() => null);
  if (res?.ok) return null;
  return res ? ((await res.json().catch(() => null))?.error ?? res.statusText) : 'Network error';
}

interface RuleFormProps {
  initial: Draft;
  submitLabel: string;
  onSubmit: (d: Draft) => Promise<string | null>;
  onCancel?: () => void;
}

/** One rule's fields, used for adding and editing. */
function RuleForm({ initial, submitLabel, onSubmit, onCancel }: RuleFormProps) {
  const [d, setD] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const set = (patch: Partial<Draft>) => setD((prev) => ({ ...prev, ...patch }));
  const cap = d.type !== 'asset_class';

  async function submit() {
    const err = await onSubmit(d);
    setError(err);
    if (!err && !onCancel) setD(EMPTY);
  }

  return (
    <div className="flex flex-wrap items-center gap-2 py-2">
      <select aria-label="Type" className={SELECT} value={d.type} onChange={(e) => set({ type: e.target.value as Draft['type'] })}>
        {RULE_TYPES.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
      {d.type === 'asset_class' && (
        <select aria-label="Asset class" className={SELECT} value={d.assetClass} onChange={(e) => set({ assetClass: e.target.value })}>
          {ASSET_CLASSES.map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
      )}
      {d.type === 'sector' && (
        <select aria-label="Sector" className={SELECT} value={d.sector} onChange={(e) => set({ sector: e.target.value })}>
          {SECTORS.map((s) => (
            <option key={s} value={s}>
              {SECTOR_LABEL[s]}
            </option>
          ))}
        </select>
      )}
      <Input aria-label="Label" placeholder="Label" value={d.label} onChange={(e) => set({ label: e.target.value })} className="h-8 w-44 rounded-[5px] bg-card text-[13px] md:text-[13px]" />
      <Input aria-label={cap ? 'Cap' : 'Target'} placeholder={cap ? 'Cap %' : 'Target %'} inputMode="decimal" value={d.value} onChange={(e) => set({ value: e.target.value })} className={FIELD} />
      <Input aria-label="Band width" placeholder="Band" inputMode="decimal" value={d.width} onChange={(e) => set({ width: e.target.value })} className={FIELD} />
      <Button onClick={submit} className="h-8 rounded-[5px] text-[13px]">
        {submitLabel === 'Add rule' && <Plus className="size-3.5" />}
        {submitLabel}
      </Button>
      {onCancel && (
        <Button variant="ghost" onClick={onCancel} className="h-8 rounded-[5px] text-[13px]">
          Cancel
        </Button>
      )}
      {d.type === 'sector' && <span className={CAPTION}>% of stocks</span>}
      {error && (
        <span role="alert" className="text-xs text-destructive">
          {error}
        </span>
      )}
    </div>
  );
}

function SettingsForm({ drift, onSaved }: { drift: DriftData | null; onSaved: () => void }) {
  const [margin, setMargin] = useState('0.5');
  const [coverage, setCoverage] = useState('90');
  const [mode, setMode] = useState<'absolute' | 'relative'>(drift?.bandMode ?? 'absolute');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/drift/settings')
      .then((r) => r.json())
      .then((s) => {
        setMode(s.bandMode);
        setMargin(String(s.recoveryMargin));
        setCoverage(String(s.coverageThreshold));
      })
      .catch(() => {});
  }, []);

  async function save() {
    const err = await send('/api/drift/settings', 'PATCH', {
      bandMode: mode,
      recoveryMargin: Number(margin),
      coverageThreshold: Number(coverage),
    });
    setError(err);
    if (!err) onSaved();
  }

  return (
    <div className="flex flex-wrap items-center gap-3 border-t pt-3">
      <label className="flex items-center gap-2 text-[13px]">
        <span className={LABEL}>Band</span>
        <select className={SELECT} value={mode} onChange={(e) => setMode(e.target.value as typeof mode)}>
          <option value="absolute">Absolute (percentage points)</option>
          <option value="relative">Relative (% of target)</option>
        </select>
      </label>
      <label className="flex items-center gap-2 text-[13px]">
        <span className={LABEL}>Recovery margin (pp)</span>
        <Input inputMode="decimal" value={margin} onChange={(e) => setMargin(e.target.value)} className={FIELD} />
      </label>
      <label className="flex items-center gap-2 text-[13px]">
        <span className={LABEL}>Min equity look-through coverage (%)</span>
        <Input inputMode="decimal" value={coverage} onChange={(e) => setCoverage(e.target.value)} className={FIELD} />
      </label>
      <Button variant="outline" onClick={save} className="h-8 rounded-[5px] text-[13px]">
        Save settings
      </Button>
      {error && (
        <span role="alert" className="text-xs text-destructive">
          {error}
        </span>
      )}
    </div>
  );
}

/** Targets tab: add, edit and delete drift rules, plus the settings shared by all of them. */
export function TargetsPanel({ drift, onChanged }: { drift: DriftData | null; onChanged: () => void }) {
  const [rules, setRules] = useState<RuleRow[]>([]);
  const [editing, setEditing] = useState<number | null>(null);

  const load = useCallback(async () => {
    const res = await fetch('/api/drift/rules').catch(() => null);
    if (res?.ok) setRules(await res.json());
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- load the stored rules on mount
    load();
  }, [load]);

  async function run(request: Promise<string | null>) {
    const err = await request;
    if (!err) {
      await load();
      onChanged();
    }
    return err;
  }

  const clamped = (id: number) => drift?.rules.find((r) => r.id === id && r.marginClamped);

  return (
    <CardFrame title="Targets and limits" aside="Percent of the portfolio, except sectors">
      <ul className="divide-y">
        {rules.map((r) => (
          <li key={r.id}>
            {editing === r.id ? (
              <RuleForm
                initial={toDraft(r)}
                submitLabel="Save"
                onCancel={() => setEditing(null)}
                onSubmit={async (d) => {
                  const err = await run(send(`/api/drift/rules/${r.id}`, 'PATCH', body(d)));
                  if (!err) setEditing(null);
                  return err;
                }}
              />
            ) : (
              <div className="flex items-center gap-3 py-2 text-[13px]">
                <span className="font-semibold">{r.label}</span>
                <span className={CAPTION}>
                  {RULE_TYPES.find(([t]) => t === r.type)?.[1]}
                  {r.type === 'sector' && ' (% of stocks)'}
                </span>
                <span className="font-mono tabular-nums">
                  {r.type === 'asset_class' ? 'target' : 'cap'} {r.value}%, band {r.width}
                </span>
                {clamped(r.id) && (
                  <span role="status" className="text-xs text-amber-700 dark:text-amber-400">
                    Recovery margin is wider than half this band; {clamped(r.id)!.recoveryMargin} pp is used.
                  </span>
                )}
                <span className="ml-auto flex gap-1">
                  <Button variant="outline" onClick={() => setEditing(r.id)} className="h-7 rounded-[5px] text-xs">
                    Edit
                  </Button>
                  <Button variant="ghost" aria-label={`Delete ${r.label}`} onClick={() => run(send(`/api/drift/rules/${r.id}`, 'DELETE'))} className="h-7 w-7 rounded-[5px] p-0">
                    <Trash2 className="size-3.5" />
                  </Button>
                </span>
              </div>
            )}
          </li>
        ))}
        {rules.length === 0 && <li className="py-2 text-[13px] text-muted-foreground">No rules yet.</li>}
      </ul>
      <div className="border-t pt-2">
        <RuleForm initial={EMPTY} submitLabel="Add rule" onSubmit={(d) => run(send('/api/drift/rules', 'POST', body(d)))} />
      </div>
      <SettingsForm drift={drift} onSaved={onChanged} />
    </CardFrame>
  );
}
