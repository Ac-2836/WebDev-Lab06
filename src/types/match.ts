import { z } from 'zod';

// HW 3 contract: runtime parse boundary for every Man Dan FC match that
// reaches React state (REST response or Pusher delta). Fictional league.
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

export const ReactionSchema = z.object({
  _id: z.string(),
  author: z.string(),
  text: z.string(),
});

export const MatchSchema = z.object({
  _id: z.string(),
  matchday: z.number().int().positive(),
  date: z.string().datetime(),
  opponent: z.string(),
  home: z.boolean(),
  goalsFor: z.number().int().min(0),
  goalsAgainst: z.number().int().min(0),
  /** League table after this matchday. */
  table: z.array(TableRowSchema),
  /** Fan reaction stories posted after the match. */
  reactions: z.array(ReactionSchema),
});

export type TableRow = z.infer<typeof TableRowSchema>;
export type Reaction = z.infer<typeof ReactionSchema>;
export type Match = z.infer<typeof MatchSchema>;
