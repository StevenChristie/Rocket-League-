// Session = the night's block (1 warmup + games until a team reaches 3 wins).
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
  increment,
} from './firebase.js';

import { applyMatchResult, detectRankChange } from './ranks.js';
import { getLeague, recordLeagueMatch } from './teamLeague.js';

/**
 * Records a single 2v2 match (one game within a session).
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
  winner,
  scoreA,
  scoreB,
  isWarmup,
  loggedBy,
  playerStats, // optional: { [uid]: { goals, assists, saves } }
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
        const p  = players[uid].data || {};
        const ps = playerStats?.[uid] || {};
        const newMmr = (p.mmr ?? 0) + delta;
        const peak = Math.max(p.peakMmr ?? newMmr, newMmr);
        const streak = (p.currentStreak ?? 0) >= 0 ? (p.currentStreak ?? 0) + 1 : 1;
        const bestStreak = Math.max(p.bestStreak ?? 0, streak);
        rankChanges[uid] = detectRankChange(p.mmr ?? 0, newMmr);
        tx.update(players[uid].ref, {
          mmr: newMmr, peakMmr: peak,
          wins: (p.wins ?? 0) + 1,
          gamesPlayed: (p.gamesPlayed ?? 0) + 1,
          currentStreak: streak, bestStreak,
          goals:   (p.goals   ?? 0) + (ps.goals   ?? 0),
          assists: (p.assists ?? 0) + (ps.assists ?? 0),
          saves:   (p.saves   ?? 0) + (ps.saves   ?? 0),
          updatedAt: serverTimestamp(),
        });
      }
      for (const uid of losers) {
        const p  = players[uid].data || {};
        const ps = playerStats?.[uid] || {};
        const newMmr = Math.max(0, (p.mmr ?? 0) - delta);
        const streak = (p.currentStreak ?? 0) <= 0 ? (p.currentStreak ?? 0) - 1 : -1;
        rankChanges[uid] = detectRankChange(p.mmr ?? 0, newMmr);
        tx.update(players[uid].ref, {
          mmr: newMmr,
          losses: (p.losses ?? 0) + 1,
          gamesPlayed: (p.gamesPlayed ?? 0) + 1,
          currentStreak: streak,
          goals:   (p.goals   ?? 0) + (ps.goals   ?? 0),
          assists: (p.assists ?? 0) + (ps.assists ?? 0),
          saves:   (p.saves   ?? 0) + (ps.saves   ?? 0),
          updatedAt: serverTimestamp(),
        });
      }
    } else {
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
      winner,
      scoreA: Number.isFinite(scoreA) ? scoreA : null,
      scoreB: Number.isFinite(scoreB) ? scoreB : null,
      isWarmup: !!isWarmup,
      mmrDelta,
      playerStats: playerStats || null,
      loggedBy: loggedBy || null,
      createdAt: serverTimestamp(),
    });

    return { matchId: matchRef.id, mmrDelta, rankChanges };
  });

  return result;
}

export async function createSession({ createdBy, leagueId, teamA, teamB }) {
  if (!db) throw new Error('Firestore not available');
  const ref = await addDoc(collection(db, 'sessions'), {
    createdBy: createdBy || null,
    leagueId: leagueId || null,
    teamA: teamA || null,
    teamB: teamB || null,
    createdAt: serverTimestamp(),
    closed: false,
    matchWinner: null,
    teamAGameWins: 0,
    teamBGameWins: 0,
  });
  return ref.id;
}

/**
 * Close a session: record the final match winner (who won 3 games first)
 * and propagate that win to the team league if the teams match the config.
 */
export async function closeSession({ sessionId, teamA, teamB, teamAGameWins, teamBGameWins }) {
  if (!db) throw new Error('Firestore not available');
  const matchWinner = teamAGameWins >= 3 ? 'A' : teamBGameWins >= 3 ? 'B' : null;

  await updateDoc(doc(db, 'sessions', sessionId), {
    matchWinner,
    teamAGameWins,
    teamBGameWins,
    closed: true,
  });

  // Increment match-level W/L counters on each player
  if (matchWinner) {
    const winners = matchWinner === 'A' ? teamA : teamB;
    const losers  = matchWinner === 'A' ? teamB : teamA;
    const winUpdates  = winners.map((uid) => updateDoc(doc(db, 'players', uid), { matchWins:   increment(1), updatedAt: serverTimestamp() }));
    const lossUpdates = losers.map((uid)  => updateDoc(doc(db, 'players', uid), { matchLosses: increment(1), updatedAt: serverTimestamp() }));
    await Promise.all([...winUpdates, ...lossUpdates]);
  }

  // Check if these teams match the league config and propagate the match win
  if (matchWinner) {
    try {
      const league = await getLeague();
      if (league && isTeamMatch(league.teamA, teamA) && isTeamMatch(league.teamB, teamB)) {
        await recordLeagueMatch(matchWinner);
      } else if (league && isTeamMatch(league.teamA, teamB) && isTeamMatch(league.teamB, teamA)) {
        // Teams are swapped — flip the winner
        await recordLeagueMatch(matchWinner === 'A' ? 'B' : 'A');
      }
    } catch {
      // Don't fail the session close if league update errors
    }
  }

  return matchWinner;
}

/** True if two uid arrays contain the same set of players (order-independent). */
function isTeamMatch(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  const setA = new Set(a);
  return b.every((uid) => setA.has(uid));
}

function avg(arr) {
  if (!arr.length) return 500;
  return arr.reduce((a, b) => a + b, 0) / arr.length;
}
