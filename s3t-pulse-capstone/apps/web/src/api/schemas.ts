import { z } from 'zod';

// Runtime boundary: every API answer and Pusher delta is parsed here
// before it reaches React state. Fictional training data.
export const EvidenceSchema = z.object({
  label: z.string(),
  detail: z.string(),
  source: z.string(),
});

export const ReelSchema = z.object({
  _id: z.string().regex(/^[0-9a-f]{24}$/),
  title: z.string(),
  player: z.enum(['himass', 'tanvuu']),
  zone: z.string(),
  videoUrl: z.string(),
  fps: z.number(),
  verticalRecoilDeg: z.number(),
  syncOffsetMs: z.number(),
  petitionCount: z.number().int().min(0),
  evidence: z.array(EvidenceSchema),
  createdAt: z.iso.datetime(),
});

export const PetitionResultSchema = z.object({
  status: z.enum(['SIGNED', 'ALREADY']),
  petitionCount: z.number().int().min(0),
});

export const PetitionDeltaSchema = z.object({
  reelId: z.string(),
  petitionCount: z.number().int().min(0),
});

export const ReactionSchema = z.object({
  _id: z.string(),
  author: z.string(),
  text: z.string(),
  mediaUrl: z.url().optional(),
  clientRequestId: z.string(),
  createdAt: z.iso.datetime(),
});

export const TableRowSchema = z.object({
  team: z.string(),
  played: z.number().int().min(0),
  won: z.number().int().min(0),
  drawn: z.number().int().min(0),
  lost: z.number().int().min(0),
  goalsFor: z.number().int().min(0),
  goalsAgainst: z.number().int().min(0),
  points: z.number().int(),
});

export const MatchSchema = z.object({
  _id: z.string(),
  matchday: z.number().int().positive(),
  date: z.iso.datetime(),
  opponent: z.string(),
  home: z.boolean(),
  goalsFor: z.number().int().min(0),
  goalsAgainst: z.number().int().min(0),
  table: z.array(TableRowSchema),
});

export const SignedUploadSchema = z.object({
  uploadUrl: z.url(),
  publicUrl: z.url(),
  expiresIn: z.number(),
});

export type Reel = z.infer<typeof ReelSchema>;
export type Reaction = z.infer<typeof ReactionSchema>;
export type Match = z.infer<typeof MatchSchema>;
export type TableRow = z.infer<typeof TableRowSchema>;

/** Keeps the items that match the schema; drops the rest. */
export function parseList<T>(schema: z.ZodType<T>, raw: unknown): T[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((item) => {
    const parsed = schema.safeParse(item);
    return parsed.success ? [parsed.data] : [];
  });
}
