import { connection } from 'next/server';
import { prisma } from '@/lib/db';
import { readSettings } from '@/lib/drift-store';
import { settingsSchema } from '@/lib/drift-rule-input';
import { rejectCrossSite } from '@/lib/guard';

export async function GET() {
  await connection();
  return Response.json(await readSettings());
}

/** Change any of band mode, recovery margin and coverage threshold. */
export async function PATCH(request: Request) {
  const rejected = rejectCrossSite(request, 'application/json');
  if (rejected) return rejected;
  const parsed = settingsSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: parsed.error.issues[0].message }, { status: 400 });
  await prisma.driftSettings.upsert({ where: { id: 1 }, create: { id: 1, ...parsed.data }, update: parsed.data });
  return Response.json(await readSettings());
}
