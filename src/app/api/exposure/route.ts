import { connection } from 'next/server';
import { z } from 'zod';
import { canonicalTicker } from '@/lib/engine/ticker';
import { exposureFor } from '@/lib/exposure';
import { rejectCrossSite } from '@/lib/guard';

const TICKER = /^[A-Z0-9.\-]{1,10}$/;

const querySchema = z.object({
  ticker: z
    .string()
    .transform((s) => s.split(',').map((t) => t.trim().toUpperCase()))
    .pipe(z.array(z.string().regex(TICKER, 'ticker must match [A-Z0-9.-], 1 to 10 characters')))
    .transform((list) => [...new Set(list.map(canonicalTicker))])
    .pipe(z.array(z.string()).min(1, 'ticker is required').max(100, 'at most 100 tickers')),
  mergeShareClasses: z.enum(['0', '1']).default('1'),
});

/** Look-through percent of the portfolio per ticker, beyond the Top 50; read-only over cached data. */
export async function GET(request: Request) {
  const rejected = rejectCrossSite(request);
  if (rejected) return rejected;
  await connection();
  const { searchParams } = new URL(request.url);
  const query = querySchema.safeParse({
    ticker: searchParams.get('ticker') ?? '',
    mergeShareClasses: searchParams.get('mergeShareClasses') ?? undefined,
  });
  if (!query.success) return Response.json({ error: query.error.issues[0].message }, { status: 400 });
  const exposure = await exposureFor(query.data.ticker, query.data.mergeShareClasses === '1');
  if (!exposure) return Response.json({ error: 'no_data' }, { status: 503 });
  return Response.json(exposure);
}
