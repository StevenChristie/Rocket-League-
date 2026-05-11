// Team league: setup → voting → active → completed
// The team with the most match wins after MATCH_LIMIT total matches takes the title.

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

export const MATCH_LIMIT = 15; // total matches per league season

export async function getLeague() {
  if (!db) return null;
  const snap = await getDoc(doc(db, 'teamLeague', 'current'));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

function genLeagueId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  return Date.now().toString(36) + Math.random().toString(36).slice(2);
}

// Send invites and move to 'inviting' phase.
// invites: { [uid]: 'A' | 'B' }
export async function configureLeague({ invites, createdBy }) {
  if (!db) throw new Error('Firestore not available');
  const existing = await getLeague();
  const leagueId =
    existing?.status === 'inviting' && existing?.leagueId
      ? existing.leagueId
      : genLeagueId();

  const inviteStatus = {};
  Object.entries(invites).forEach(([uid, team]) => {
    inviteStatus[uid] = { team, status: 'pending' };
  });

  await setDoc(doc(db, 'teamLeague', 'current'), {
    leagueId,
    status: 'inviting',
    createdBy: createdBy || null,
    createdAt: existing?.createdAt || serverTimestamp(),
    inviteStatus,
    teamA: [],
    teamB: [],
    matchOfficialVotes: {},
    matchOfficial: null,
    teamAMatchWins: 0,
    teamBMatchWins: 0,
    leagueHistory: existing?.leagueHistory ?? [],
  });
}

// Accept or decline a league invite.
// When all 4 players have accepted, auto-advances status → 'setup'.
export async function respondToLeagueInvite({ uid, response }) {
  if (!db) throw new Error('Firestore not available');
  return runTransaction(db, async (tx) => {
    const ref = doc(db, 'teamLeague', 'current');
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new Error('No league found');
    const data = snap.data();
    if (data.status !== 'inviting') throw new Error('League is not in inviting phase');

    const invite = data.inviteStatus?.[uid];
    if (!invite) throw new Error('You were not invited to this league');

    const newInviteStatus = {
      ...data.inviteStatus,
      [uid]: { ...invite, status: response },
    };

    const entries = Object.entries(newInviteStatus);
    const allAccepted = entries.length >= 4 && entries.every(([, v]) => v.status === 'accepted');

    if (allAccepted) {
      const teamA = entries.filter(([, v]) => v.team === 'A').map(([u]) => u);
      const teamB = entries.filter(([, v]) => v.team === 'B').map(([u]) => u);
      tx.update(ref, {
        inviteStatus: newInviteStatus,
        teamA,
        teamB,
        status: 'setup',
      });
      return { advanced: true };
    }

    tx.update(ref, { inviteStatus: newInviteStatus });
    return { advanced: false };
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

// Record a match win; if MATCH_LIMIT total matches reached, sets status to 'completed'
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
    const totalMatches = aWins + bWins;
    const leagueWinner = totalMatches >= MATCH_LIMIT
      ? (aWins > bWins ? 'A' : bWins > aWins ? 'B' : null) // null = draw (shouldn't happen with odd MATCH_LIMIT)
      : null;

    if (leagueWinner) {
      const entry = {
        leagueId: data.leagueId || null,
        winner: leagueWinner,
        teamA: data.teamA,
        teamB: data.teamB,
        teamAMatchWins: aWins,
        teamBMatchWins: bWins,
        completedAt: new Date(),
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
