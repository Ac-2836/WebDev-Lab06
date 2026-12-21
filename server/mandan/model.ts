import { Schema, model } from 'mongoose';

// Fictional league. One document per Man Dan FC match, holding the league
// table after that matchday and the fan reactions to it.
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

const ReactionSchema = new Schema({
  author: { type: String, required: true, maxlength: 60 },
  text: { type: String, required: true, maxlength: 280 },
});

const MatchSchema = new Schema({
  matchday: { type: Number, required: true, unique: true, min: 1 },
  date: { type: Date, required: true },
  opponent: { type: String, required: true },
  home: { type: Boolean, required: true },
  goalsFor: { type: Number, required: true, min: 0 },
  goalsAgainst: { type: Number, required: true, min: 0 },
  table: { type: [TableRowSchema], required: true },
  reactions: { type: [ReactionSchema], default: [] },
});
// Matches the API query .sort({ date: -1 }).
MatchSchema.index({ date: -1 });

export const Match = model('Match', MatchSchema);
