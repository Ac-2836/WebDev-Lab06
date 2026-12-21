import { z } from 'zod';
import { fetchMatches, fetchReels, postReaction, signPetition } from '../api/pulse-api.ts';
import { MatchSchema, parseList, ReactionSchema, ReelSchema, PetitionResultSchema } from '../api/schemas.ts';
import { telemetryBadge } from '../reels/telemetry.ts';
import { MAN_DAN } from '../tracker/CrisisPanel.tsx';
import { computeLosingStreak, computeStanding } from '../tracker/standing.ts';

// WebMCP is not in stable browsers yet; the shape follows the draft
// (navigator.modelContext.registerTool, execute(input, client),
// client.requestUserInteraction(callback)).
export interface AgentClient {
  requestUserInteraction<T>(callback: () => Promise<T>): Promise<T>;
}

export interface PulseTool {
  name: string;
  description: string;
  inputSchema: object;
  annotations: { readOnlyHint: boolean };
  execute: (input: unknown, client: AgentClient) => Promise<unknown>;
}

interface ToolDeps {
  /** Opens the consent dialog; resolves true only when the user allows. */
  requestConsent: (action: string) => Promise<boolean>;
  isSignedIn: () => boolean;
}

function parseInput<T>(schema: z.ZodType<T>, input: unknown): T {
  const parsed = schema.safeParse(input ?? {});
  if (parsed.success) return parsed.data;
  const issues = parsed.error.issues.map((i) => `${i.path.join('.') || 'input'}: ${i.message}`);
  throw new Error(`Invalid input: ${issues.join('; ')}`);
}

const ListReelsInput = z.strictObject({ player: z.enum(['himass', 'tanvuu']).optional() });
const EmptyInput = z.strictObject({});
const SignPetitionInput = z.strictObject({ reelId: z.string().regex(/^[0-9a-f]{24}$/) });
const PostReactionInput = z.strictObject({ text: z.string().trim().min(1).max(280) });

export function createPulseTools({ requestConsent, isSignedIn }: ToolDeps): PulseTool[] {
  // Write tools: input, sign-in and consent are checked before any request.
  async function confirmWrite(client: AgentClient, action: string) {
    if (!isSignedIn()) throw new Error('The user must sign in first.');
    const allowed = await client.requestUserInteraction(() => requestConsent(action));
    if (!allowed) throw new Error(`The user declined: ${action}`);
  }

  const reels = async () => parseList(ReelSchema, await fetchReels());

  return [
    {
      name: 'list_reels',
      description:
        'Lists the handcam evidence reels (fictional training case) with fps badge and petition count.',
      inputSchema: z.toJSONSchema(ListReelsInput),
      annotations: { readOnlyHint: true },
      async execute(input) {
        const { player } = parseInput(ListReelsInput, input);
        return (await reels())
          .filter((r) => !player || r.player === player)
          .map((r) => ({
            id: r._id,
            title: r.title,
            player: r.player,
            zone: r.zone,
            fps: r.fps,
            badge: telemetryBadge(r.fps),
            petitionCount: r.petitionCount,
          }));
      },
    },
    {
      name: 'get_crisis_status',
      description: 'Reports the Man Dan FC losing streak and league position (fictional league).',
      inputSchema: z.toJSONSchema(EmptyInput),
      annotations: { readOnlyHint: true },
      async execute(input) {
        parseInput(EmptyInput, input);
        const matches = parseList(MatchSchema, await fetchMatches()).toSorted(
          (a, b) => b.matchday - a.matchday
        );
        const [latest, previous] = matches;
        if (!latest) return { matches: 0 };
        const streak = computeLosingStreak(matches);
        const standing = computeStanding(latest.table, MAN_DAN, previous?.table);
        return {
          losingStreak: streak.current,
          longestLosingStreak: streak.longest,
          position: standing?.position,
          total: standing?.total,
          gapToSafety: standing?.gapToSafety,
          lastMatchday: latest.matchday,
          lastResult: `${latest.goalsFor}-${latest.goalsAgainst} vs ${latest.opponent}`,
        };
      },
    },
    {
      name: 'sign_petition',
      description:
        'Signs the #JusticeForHimassTanVuu petition for one reel as the signed-in user, after the user confirms in a dialog.',
      inputSchema: z.toJSONSchema(SignPetitionInput),
      annotations: { readOnlyHint: false },
      async execute(input, client) {
        const { reelId } = parseInput(SignPetitionInput, input);
        if (!isSignedIn()) throw new Error('The user must sign in first.');
        const reel = (await reels()).find((r) => r._id === reelId);
        if (!reel) throw new Error(`Unknown reel: ${reelId}`);
        await confirmWrite(client, `Sign the petition for "${reel.title}"`);
        return PetitionResultSchema.parse(await signPetition(reelId));
      },
    },
    {
      name: 'post_fan_reaction',
      description:
        'Posts a matchday fan reaction (1-280 characters) as the signed-in user, after the user confirms the exact text.',
      inputSchema: z.toJSONSchema(PostReactionInput),
      annotations: { readOnlyHint: false },
      async execute(input, client) {
        const { text } = parseInput(PostReactionInput, input);
        await confirmWrite(client, `Post this fan reaction: "${text}"`);
        return ReactionSchema.parse(await postReaction({ text, clientRequestId: crypto.randomUUID() }));
      },
    },
  ];
}
