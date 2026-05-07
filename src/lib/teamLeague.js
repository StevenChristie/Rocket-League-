// Team league — Premier League-style.
// One "current" league doc. First team to WIN_TARGET match wins wins the league.
// A match win = winning 3 games in a single session (best-of-3).
// League winner is recorded in leagueHistory, then the doc resets.

import {
  db,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  onSnapshot,
  serverTimestamp,
  runTransaction,
} from './firebase.js';

export const WIN_TARGET = 15; // matches to win a league title
const LEAGUE_DOC = 'teamLeague/current';

export async function getLeague() {
  if (!db) return null;
  const snap = await getDoc(doc(db, 'teamLeague', 'current'));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

/**
 * Configure (or reset) the league's fixed team rosters.
 * teamA / teamB are arrays of 2 player UIDs.
 * Overwrites the current league — use only when setting up.
 */
export async function configureLeague({ teamA, teamB }) {
  if (!db) throw new Error('Firestore not available');
  const existing = await getLeague();
  const leagueHistory = existing?.leagueHistory ?? [];
  await setDoc(doc(db, 'teamLeague', 'current'), {
    teamA,
    teamB,
    teamAMatchWins: 0,
    teamBMatchWins: 0,
    leagueHistory,
    startedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

/**
 * Record a match result for the team league.
 * winner: 'A' | 'B'
 * Returns the updated league state and whether a league title was won.
 */
export async function recordLeagueMatch(winner) {
  if (!db) throw new Error('Firestore not available');
  const ref = doc(db, 'teamLeague', 'current');

  return await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) return { leagueWon: false };
    const data = snap.data();

    const newA = (data.teamAMatchWins ?? 0) + (winner === 'A' ? 1 : 0);
    const newB = (data.teamBMatchWins ?? 0) + (winner === 'B' ? 1 : 0);
    const leagueWon = newA >= WIN_TARGET || newB >= WIN_TARGET;
    const leagueWinner = newA >= WIN_TARGET ? 'A' : newB >= WIN_TARGET ? 'B' : null;

    if (leagueWon) {
      const historyEntry = {
        winner: leagueWinner,
        teamA: data.teamA,
        teamB: data.teamB,
        teamAMatchWins: newA,
        teamBMatchWins: newB,
        completedAt: serverTimestamp(),
      };
      tx.update(ref, {
        teamAMatchWins: 0,
        teamBMatchWins: 0,
        leagueHistory: [...(data.leagueHistory ?? []), historyEntry],
        updatedAt: serverTimestamp(),
      });
      return { leagueWon: true, leagueWinner, teamA: data.teamA, teamB: data.teamB };
    }

    tx.update(ref, {
      teamAMatchWins: newA,
      teamBMatchWins: newB,
      updatedAt: serverTimestamp(),
    });
    return { leagueWon: false, teamAMatchWins: newA, teamBMatchWins: newB };
  });
}

/** Real-time listener for the current league state. */
export function watchLeague(cb) {
  if (!db) { cb(null); return () => {}; }
  return onSnapshot(doc(db, 'teamLeague', 'current'), (snap) => {
    cb(snap.exists() ? { id: snap.id, ...snap.data() } : null);
  });
}
