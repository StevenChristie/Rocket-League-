// Session = the night's 4-game block (1 warmup + best of 3).
// Match = a single game within a session.
// Wins drive MMR; goals are recorded for posterity but don't change rank.

import {
  db,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  collection,
  addDoc,
  serverTimestamp,
  runTransaction,
} from './firebase.js';

import { applyMatchResult, detectRankChange } from './ranks.js';

/**
 * Records a single 2v2 match.
 * teamA / teamB are arrays of two player UIDs.
 * winner is 'A' or 'B'.
 * isWarmup matches don't affect MMR but are still saved.
 *
 * Runs as a Firestore transaction so MMR updates and the match doc stay in sync.
 */
export async function recordMatch({
  sessionId,
  teamA,
  teamB,
  teamAName,
  teamBName,
  winner,
  scoreA,
  scoreB,
  isWarmup,
  loggedBy,
}) {
  if (!db) throw new Error('Firestore not available');

  const playerIds = [...teamA, ...teamB];
  const playerRefs = playerIds.map((uid) => doc(db, 'players', uid));
  const matchRef = doc(collection(db, 'matches'));

  const result = await runTransaction(db, async (tx) => {
    const playerSnaps = await Promise.all(playerRefs.map((ref) => tx.get(ref)));
    const players = Object.fromEntries(
      playerSnaps.map((s, i) => [playerIds[i], { ref: playerRefs[i], data: s.data() }])
    );

    // Compute team-average MMR for ELO-style swing
    const teamAMmr = avg(teamA.map((id) => players[id].data?.mmr ?? 0));
    const teamBMmr = avg(teamB.map((id) => players[id].data?.mmr ?? 0));

    let mmrDelta = 0;
    const rankChanges = {};

    if (!isWarmup) {
      const winnerAvg = winner === 'A' ? teamAMmr : teamBMmr;
      const loserAvg  = winner === 'A' ? teamBMmr : teamAMmr;
      const { delta } = applyMatchResult({ winnerMmr: winnerAvg, loserMmr: loserAvg });
      mmrDelta = delta;

      const winners = winner === 'A' ? teamA : teamB;
      const losers  = winner === 'A' ? teamB : teamA;

      for (const uid of winners) {
        const p = players[uid].data || {};
        const newMmr = (p.mmr ?? 0) + delta;
        const peak = Math.max(p.peakMmr ?? newMmr, newMmr);
        const streak = (p.currentStreak ?? 0) >= 0 ? (p.currentStreak ?? 0) + 1 : 1;
        const bestStreak = Math.max(p.bestStreak ?? 0, streak);
        rankChanges[uid] = detectRankChange(p.mmr ?? 0, newMmr);
        tx.update(players[uid].ref, {
          mmr: newMmr,
          peakMmr: peak,
          wins: (p.wins ?? 0) + 1,
          gamesPlayed: (p.gamesPlayed ?? 0) + 1,
          currentStreak: streak,
          bestStreak,
          updatedAt: serverTimestamp(),
        });
      }
      for (const uid of losers) {
        const p = players[uid].data || {};
        const newMmr = Math.max(0, (p.mmr ?? 0) - delta);
        const streak = (p.currentStreak ?? 0) <= 0 ? (p.currentStreak ?? 0) - 1 : -1;
        rankChanges[uid] = detectRankChange(p.mmr ?? 0, newMmr);
        tx.update(players[uid].ref, {
          mmr: newMmr,
          losses: (p.losses ?? 0) + 1,
          gamesPlayed: (p.gamesPlayed ?? 0) + 1,
          currentStreak: streak,
          updatedAt: serverTimestamp(),
        });
      }
    } else {
      // warmup: still increment gamesPlayed for history
      for (const uid of playerIds) {
        const p = players[uid].data || {};
        tx.update(players[uid].ref, {
          gamesPlayed: (p.gamesPlayed ?? 0) + 1,
          updatedAt: serverTimestamp(),
        });
      }
    }

    tx.set(matchRef, {
      sessionId,
      teamA,
      teamB,
      teamAName: teamAName || null,
      teamBName: teamBName || null,
      winner,
      scoreA: Number.isFinite(scoreA) ? scoreA : null,
      scoreB: Number.isFinite(scoreB) ? scoreB : null,
      isWarmup: !!isWarmup,
      mmrDelta,
      loggedBy: loggedBy || null,
      createdAt: serverTimestamp(),
    });

    return { matchId: matchRef.id, mmrDelta, rankChanges };
  });

  return result;
}

export async function createSession({ createdBy, teamAName, teamBName }) {
  if (!db) throw new Error('Firestore not available');
  const ref = await addDoc(collection(db, 'sessions'), {
    createdBy: createdBy || null,
    teamAName: teamAName || null,
    teamBName: teamBName || null,
    createdAt: serverTimestamp(),
    closed: false,
  });
  return ref.id;
}

function avg(arr) {
  if (!arr.length) return 500;
  return arr.reduce((a, b) => a + b, 0) / arr.length;
}
