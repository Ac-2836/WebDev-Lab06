import { model, Schema } from 'mongoose';

const EvidenceSchema = new Schema(
  {
    label: { type: String, required: true },
    detail: { type: String, required: true },
    source: { type: String, required: true },
  },
  { _id: false }
);

const ReelSchema = new Schema({
  title: { type: String, required: true },
  player: { type: String, required: true, enum: ['himass', 'tanvuu'] },
  zone: { type: String, required: true },
  videoUrl: { type: String, required: true, unique: true },
  fps: { type: Number, required: true },
  verticalRecoilDeg: { type: Number, required: true },
  syncOffsetMs: { type: Number, required: true },
  // Changed only by $inc in the petition route.
  petitionCount: { type: Number, required: true, default: 0, min: 0 },
  evidence: { type: [EvidenceSchema], default: [] },
  createdAt: { type: Date, required: true, default: Date.now },
});
ReelSchema.index({ createdAt: -1 });
export const Reel = model('Reel', ReelSchema);

// One document per user and reel: the unique index makes signing idempotent.
const SignatureSchema = new Schema({
  reelId: { type: Schema.Types.ObjectId, required: true, ref: 'Reel' },
  uid: { type: String, required: true },
  createdAt: { type: Date, required: true, default: Date.now },
});
SignatureSchema.index({ reelId: 1, uid: 1 }, { unique: true });
export const Signature = model('Signature', SignatureSchema);

const ReactionSchema = new Schema({
  authorUid: { type: String, required: true },
  author: { type: String, required: true, maxlength: 80 },
  text: { type: String, required: true, maxlength: 280 },
  mediaUrl: { type: String },
  clientRequestId: { type: String, required: true },
  createdAt: { type: Date, required: true, default: Date.now },
});
ReactionSchema.index({ createdAt: -1 });
ReactionSchema.index({ authorUid: 1, clientRequestId: 1 }, { unique: true });
export const Reaction = model('Reaction', ReactionSchema);

const TableRowSchema = new Schema(
  {
    team: { type: String, required: true },
    played: { type: Number, required: true },
    won: { type: Number, required: true },
    drawn: { type: Number, required: true },
    lost: { type: Number, required: true },
    goalsFor: { type: Number, required: true },
    goalsAgainst: { type: Number, required: true },
    points: { type: Number, required: true },
  },
  { _id: false }
);

// Fictional league: one document per Man Dan FC match with the table after it.
const MatchSchema = new Schema({
  matchday: { type: Number, required: true, unique: true, min: 1 },
  date: { type: Date, required: true },
  opponent: { type: String, required: true },
  home: { type: Boolean, required: true },
  goalsFor: { type: Number, required: true, min: 0 },
  goalsAgainst: { type: Number, required: true, min: 0 },
  table: { type: [TableRowSchema], required: true },
});
MatchSchema.index({ date: -1 });
export const Match = model('Match', MatchSchema);

export const isDuplicateKey = (err: unknown) =>
  (err as { code?: number }).code === 11000;
