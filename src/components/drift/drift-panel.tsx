'use client';

import { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { CardFrame } from '@/components/prism-view/card-frame';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { CAPTION, FIG, GT_CELL, GT_HEAD, GT_ROW } from '@/components/styles';
import type { DriftResult } from '@/lib/engine/drift';
import { bandText, pctText, reasonText } from '@/lib/drift-labels';
import type { DriftData } from '@/components/drift/use-drift';

function StatusBadge({ rule }: { rule: DriftResult }) {
  if (rule.status === 'breached') {
    return (
      <>
        <Badge variant="destructive">Breached</Badge>
        {rule.recovering && <Badge variant="outline">Recovering</Badge>}
      </>
    );
  }
  if (rule.status === 'unknown') return <Badge variant="secondary">Unknown</Badge>;
  return <Badge variant="outline">OK</Badge>;
}

/** Over-cap tickers first, then the near-cap ones in the recovery margin, muted. */
function Subjects({ rule }: { rule: DriftResult }) {
  if (rule.subjects.length === 0) return null;
  const over = rule.subjects.filter((s) => s.overCap);
  const near = rule.subjects.filter((s) => !s.overCap);
  const line = (list: typeof over) => list.map((s) => `${s.ticker} ${pctText(s.pct)}`).join(', ');
  return (
    <div className="mt-0.5 text-xs leading-4">
      {over.length > 0 && <span className="font-mono">Over cap: {line(over)}</span>}
      {near.length > 0 && <span className="ml-3 font-mono text-muted-foreground">Near cap: {line(near)}</span>}
    </div>
  );
}

function RuleRow({ rule, coveragePct }: { rule: DriftResult; coveragePct: string | null }) {
  const detail = rule.reason ? reasonText(rule.reason, coveragePct) : null;
  return (
    <TableRow className={`${GT_ROW} h-auto align-top`}>
      <TableCell className={`${GT_CELL} py-1.5`}>
        <div>
          {rule.label}
          {rule.base === 'equity' && <span className={`${CAPTION} ml-2`}>% of stocks</span>}
        </div>
        <Subjects rule={rule} />
        {detail && <div className={CAPTION}>{detail}</div>}
      </TableCell>
      <TableCell className={`${GT_CELL} ${FIG} py-1.5`}>{pctText(rule.target)}</TableCell>
      <TableCell className={`${GT_CELL} ${FIG} py-1.5`}>{pctText(rule.actual)}</TableCell>
      <TableCell className={`${GT_CELL} ${FIG} py-1.5`}>{bandText(rule)}</TableCell>
      <TableCell className={`${GT_CELL} py-1.5`}>
        <div className="flex gap-1">
          <StatusBadge rule={rule} />
        </div>
      </TableCell>
    </TableRow>
  );
}

/** Drift status above the tabs: one line when every rule is ok, open when any rule needs a look. */
export function DriftPanel({ drift }: { drift: DriftData | null }) {
  const [open, setOpen] = useState(false);
  if (!drift || drift.rules.length === 0) return null;
  const { rules } = drift;
  const allOk = rules.every((r) => r.status === 'ok');
  if (allOk && !open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-expanded={false}
        className="mt-6 flex h-10 w-full items-center gap-2 rounded-lg border bg-card px-4 text-left text-[13px] hover:bg-secondary"
      >
        <ChevronRight className="size-4" aria-hidden />
        All {rules.length} rules in range
      </button>
    );
  }
  const breached = rules.filter((r) => r.status === 'breached').length;
  const aside = allOk ? (
    <button type="button" onClick={() => setOpen(false)} aria-expanded className="flex items-center gap-1 text-xs">
      <ChevronDown className="size-4" aria-hidden />
      Collapse
    </button>
  ) : (
    `${breached} breached of ${rules.length}`
  );
  return (
    <CardFrame title="Drift" aside={aside} className="mt-6">
      <Table>
        <TableHeader>
          <TableRow className="h-7 border-b">
            <TableHead className={GT_HEAD}>Rule</TableHead>
            <TableHead className={`${GT_HEAD} text-right`}>Target</TableHead>
            <TableHead className={`${GT_HEAD} text-right`}>Actual</TableHead>
            <TableHead className={`${GT_HEAD} text-right`}>Band</TableHead>
            <TableHead className={GT_HEAD}>Status</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rules.map((r) => (
            <RuleRow key={r.id} rule={r} coveragePct={drift.coveragePct} />
          ))}
        </TableBody>
      </Table>
    </CardFrame>
  );
}
