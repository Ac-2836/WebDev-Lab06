import { useEffect, useState } from 'react';
import { fetchMatches, fetchReactions } from '../api/pulse-api.ts';
import { MatchSchema, parseList, ReactionSchema, type Match, type Reaction } from '../api/schemas.ts';
import { usePageTitle } from '../app/usePageTitle.ts';
import { subscribePulse } from '../realtime/pulse-channel.ts';
import { CrisisPanel } from '../tracker/CrisisPanel.tsx';
import { mergeById } from '../tracker/merge-by-id.ts';
import { ReactionComposer } from '../tracker/ReactionComposer.tsx';
import { ReactionFeed } from '../tracker/ReactionFeed.tsx';
import styles from '../tracker/Tracker.module.css';

const byMatchday = (matches: Match[]) => matches.toSorted((a, b) => b.matchday - a.matchday);

export function TrackerPage() {
  usePageTitle('Man Dan FC crisis tracker');
  const [matches, setMatches] = useState<Match[]>([]);
  const [reactions, setReactions] = useState<Reaction[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([fetchMatches(controller.signal), fetchReactions(controller.signal)])
      .then(([rawMatches, rawReactions]) => {
        setMatches(byMatchday(parseList(MatchSchema, rawMatches)));
        setReactions(parseList(ReactionSchema, rawReactions));
      })
      .catch((err: Error) => {
        if (!controller.signal.aborted) setError(err.message);
      });
    return () => controller.abort();
  }, []);

  // Deltas merge by _id; nothing is refetched.
  useEffect(() => {
    const offMatch = subscribePulse('match', (raw) => {
      const parsed = MatchSchema.safeParse(raw);
      if (parsed.success) setMatches((prev) => byMatchday(mergeById(prev, parsed.data)));
    });
    const offReaction = subscribePulse('reaction', (raw) => {
      const parsed = ReactionSchema.safeParse(raw);
      if (parsed.success) setReactions((prev) => mergeById(prev, parsed.data));
    });
    return () => {
      offMatch();
      offReaction();
    };
  }, []);

  return (
    <>
      <h1>Man Dan FC crisis tracker</h1>
      <p>Fictional league and fans: a training case, not real results.</p>
      {error && <p role='alert'>Could not load the tracker: {error}</p>}
      <div className={styles.layout}>
        <div className={styles.layout}>
          <CrisisPanel matches={matches} />
        </div>
        <section aria-labelledby='reactions-heading' className={styles.layout}>
          <h2 id='reactions-heading'>Matchday fan reactions</h2>
          <ReactionComposer onSaved={(r) => setReactions((prev) => mergeById(prev, r))} />
          <ReactionFeed reactions={reactions} />
        </section>
      </div>
    </>
  );
}
