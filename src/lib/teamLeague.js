// Team league: setup → voting → active → completed
// First team to WIN_TARGET match wins takes the title.

import {
  db,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  serverTimestamp,
  runTransaction,
  onSnapshot,
} from './firebase.js';

export const WIN_TARGET = 15;

export async function getLeague() {
  if (!db) return null;
  const snap = await getDoc(doc(db, 'teamLeague', 'current'));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

// Create or reconfigure — resets to setup phase
export async function configureLeague({ teamA, teamB, createdBy }) {
  if (!db) throw new Error('Firestore not available');
  const existing = await getLeague();
  await setDoc(doc(db, 'teamLeague', 'current'), {
    status: 'setup',
    createdBy: createdBy || null,
    createdAt: existing?.createdAt || serverTimestamp(),
    teamA,
    teamB,
    matchOfficialVotes: {},
    matchOfficial: null,
    teamAMatchWins: 0,
    teamBMatchWins: 0,
    leagueHistory: existing?.leagueHistory ?? [],
  });
}

// Transition setup → voting
export async function openVoting() {
  if (!db) throw new Error('Firestore not available');
  await updateDoc(doc(db, 'teamLeague', 'current'), {
    status: 'voting',
    matchOfficialVotes: {},
    matchOfficial: null,
  });
}

// Cast a vote. When all 4 players have voted, auto-determines winner and moves to 'active'.
export async function castVote({ voterUid, nomineeUid }) {
  if (!db) throw new Error('Firestore not available');
  return runTransaction(db, async (tx) => {
    const ref = doc(db, 'teamLeague', 'current');
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new Error('No league found');
    const data = snap.data();
    if (data.status !== 'voting') throw new Error('Voting is not open');

    const allPlayers = [...(data.teamA || []), ...(data.teamB || [])];
    const votes = { ...data.matchOfficialVotes, [voterUid]: nomineeUid };
    const allVoted = allPlayers.every((uid) => votes[uid]);

    let matchOfficial = null;
    let status = 'voting';
    if (allVoted) {
      const tally = {};
      for (const uid of Object.values(votes)) tally[uid] = (tally[uid] || 0) + 1;
      matchOfficial = Object.entries(tally)
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0];
      status = 'active';
    }

    tx.update(ref, { matchOfficialVotes: votes, matchOfficial, status });
    return { allVoted, matchOfficial, status };
  });
}

// Record a match win; if WIN_TARGET reached, sets status to 'completed'
export async function recordLeagueMatch(winner) {
  if (!db) throw new Error('Firestore not available');
  return runTransaction(db, async (tx) => {
    const ref = doc(db, 'teamLeague', 'current');
    const snap = await tx.get(ref);
    if (!snap.exists()) return null;
    const data = snap.data();
    if (data.status !== 'active') return null;

    const aWins = (data.teamAMatchWins || 0) + (winner === 'A' ? 1 : 0);
    const bWins = (data.teamBMatchWins || 0) + (winner === 'B' ? 1 : 0);
    const leagueWinner = aWins >= WIN_TARGET ? 'A' : bWins >= WIN_TARGET ? 'B' : null;

    if (leagueWinner) {
      const entry = {
        winner: leagueWinner,
        teamA: data.teamA,
        teamB: data.teamB,
        teamAMatchWins: aWins,
        teamBMatchWins: bWins,
        completedAt: serverTimestamp(),
      };
      tx.update(ref, {
        status: 'completed',
        teamAMatchWins: aWins,
        teamBMatchWins: bWins,
        leagueHistory: [...(data.leagueHistory || []), entry],
      });
    } else {
      tx.update(ref, { teamAMatchWins: aWins, teamBMatchWins: bWins });
    }
    return { leagueWinner };
  });
}

export function watchLeague(cb) {
  if (!db) { cb(null); return () => {}; }
  return onSnapshot(doc(db, 'teamLeague', 'current'), (snap) => {
    cb(snap.exists() ? { id: snap.id, ...snap.data() } : null);
  });
}
