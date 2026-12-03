import { z } from 'zod';
import { ALLOCATION_KEYS, SECTORS } from '@/lib/engine/taxonomy';

const pct = z.number().min(0).max(100);
const base = { label: z.string().trim().min(1, 'Enter a label').max(60), width: pct.default(0) };

/** Body of a rule create; `value` is the target (asset class) or the cap. */
export const ruleCreateSchema = z.discriminatedUnion('type', [
  z.object({ ...base, type: z.literal('asset_class'), assetClass: z.enum(ALLOCATION_KEYS), value: pct }),
  z.object({ ...base, type: z.literal('single_stock'), value: pct }),
  z.object({ ...base, type: z.literal('sector'), sector: z.enum(SECTORS), value: pct }),
  z.object({ ...base, type: z.literal('top10'), value: pct }),
]);

/** Body of a rule edit: the whole rule, same shape as a create. */
export const ruleEditSchema = ruleCreateSchema;

export const settingsSchema = z
  .object({
    bandMode: z.enum(['absolute', 'relative']),
    recoveryMargin: z.number().min(0).max(100),
    coverageThreshold: pct,
  })
  .partial();

/** DB columns for a parsed rule body: fields of other types are cleared. */
export function ruleData(body: z.infer<typeof ruleCreateSchema>) {
  return {
    type: body.type,
    label: body.label,
    value: body.value,
    width: body.width,
    assetClass: body.type === 'asset_class' ? body.assetClass : null,
    sector: body.type === 'sector' ? body.sector : null,
  };
}
