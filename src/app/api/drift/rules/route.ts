import { connection } from 'next/server';
import { prisma } from '@/lib/db';
import { readStoredRules, toRuleRow } from '@/lib/drift-store';
import { ruleCreateSchema, ruleData } from '@/lib/drift-rule-input';
import { rejectCrossSite } from '@/lib/guard';

/** The stored rules as entered, for the Targets screen. */
export async function GET() {
  await connection();
  return Response.json((await readStoredRules()).map(toRuleRow));
}

/** Add a rule. */
export async function POST(request: Request) {
  const rejected = rejectCrossSite(request, 'application/json');
  if (rejected) return rejected;
  const parsed = ruleCreateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: parsed.error.issues[0].message }, { status: 400 });
  const row = await prisma.driftRule.create({ data: ruleData(parsed.data) });
  return Response.json(toRuleRow(row), { status: 201 });
}
