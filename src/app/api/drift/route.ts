import { connection } from 'next/server';
import { runDrift } from '@/lib/drift';
import { rejectCrossSite } from '@/lib/guard';

/**
 * Drift status of every rule, percentages only.
 * GET /api/drift updates stored drift status (derived state only; no user data changes).
 */
export async function GET(request: Request) {
  const rejected = rejectCrossSite(request);
  if (rejected) return rejected;
  await connection();
  return Response.json(await runDrift());
}
