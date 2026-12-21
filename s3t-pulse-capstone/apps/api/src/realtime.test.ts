import { Types } from 'mongoose';
import { describe, expect, it } from 'vitest';
import { toMatchEvent, toPetitionEvent, toReactionEvent } from './realtime.ts';

// Pusher deltas on channel `pulse`: the client parses them with the same
// Zod schemas as the REST answers, so ids are strings and dates ISO.
const id = new Types.ObjectId('665f00000000000000000011');
const createdAt = new Date('2026-12-22T09:00:00.000Z');

describe('pulse deltas', () => {
  it('maps a petition count update', () => {
    expect(
      toPetitionEvent({
        documentKey: { _id: id },
        updateDescription: { updatedFields: { petitionCount: 7 } },
      })
    ).toEqual({ reelId: '665f00000000000000000011', petitionCount: 7 });
  });

  it('ignores an update that does not touch the count', () => {
    expect(
      toPetitionEvent({ documentKey: { _id: id }, updateDescription: { updatedFields: { title: 'x' } } })
    ).toBeNull();
  });

  it('maps an inserted reaction without the author uid', () => {
    const event = toReactionEvent({
      _id: id,
      authorUid: 'secret-uid',
      author: 'Fan A',
      text: 'Lại thua',
      clientRequestId: '0b9f6a3e-8f1c-4c2a-9d4e-2f7b1a6c5d10',
      createdAt,
    });

    expect(event).toEqual({
      _id: '665f00000000000000000011',
      author: 'Fan A',
      text: 'Lại thua',
      clientRequestId: '0b9f6a3e-8f1c-4c2a-9d4e-2f7b1a6c5d10',
      createdAt: '2026-12-22T09:00:00.000Z',
    });
  });

  it('maps an inserted match', () => {
    const event = toMatchEvent({
      _id: id,
      matchday: 9,
      date: createdAt,
      opponent: 'Cảng Đông',
      home: true,
      goalsFor: 0,
      goalsAgainst: 1,
      table: [],
    });

    expect(event).toMatchObject({ _id: '665f00000000000000000011', matchday: 9, date: '2026-12-22T09:00:00.000Z' });
  });
});
