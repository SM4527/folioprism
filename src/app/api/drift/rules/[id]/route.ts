import { z } from 'zod';
import { prisma } from '@/lib/db';
import { editData, toRuleRow } from '@/lib/drift-store';
import { ruleData, ruleEditSchema } from '@/lib/drift-rule-input';
import { rejectCrossSite } from '@/lib/guard';

type Ctx = RouteContext<'/api/drift/rules/[id]'>;

const idSchema = z.coerce.number().int().positive();
const error = (message: string, status: number) => Response.json({ error: message }, { status });

/** Replace a rule's fields; its stored status is cleared only if a field that changes its meaning changed. */
export async function PATCH(request: Request, ctx: Ctx) {
  const rejected = rejectCrossSite(request, 'application/json');
  if (rejected) return rejected;
  const id = idSchema.safeParse((await ctx.params).id);
  if (!id.success) return error('Invalid id', 400);
  const current = await prisma.driftRule.findUnique({ where: { id: id.data } });
  if (!current) return error('Rule not found', 404);
  const parsed = ruleEditSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return error(parsed.error.issues[0].message, 400);
  const row = await prisma.driftRule.update({ where: { id: id.data }, data: editData(current, ruleData(parsed.data)) });
  return Response.json(toRuleRow(row));
}

export async function DELETE(request: Request, ctx: Ctx) {
  const rejected = rejectCrossSite(request);
  if (rejected) return rejected;
  const id = idSchema.safeParse((await ctx.params).id);
  if (!id.success) return error('Invalid id', 400);
  const { count } = await prisma.driftRule.deleteMany({ where: { id: id.data } });
  return count ? new Response(null, { status: 204 }) : error('Rule not found', 404);
}
