import { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Trophy, Shield, Crown, Settings, Check, Swords, RotateCcw,
  Star, ClipboardList, Vote, Users2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useTeamLeague } from '../hooks/useTeamLeague.js';
import { usePlayers } from '../hooks/usePlayers.js';
import { configureLeague, openVoting, castVote, WIN_TARGET } from '../lib/teamLeague.js';
import LogMatchModal from '../components/LogMatchModal.jsx';
import RankBadge from '../components/RankBadge.jsx';
import {
  db, doc, setDoc, updateDoc, deleteDoc, addDoc, collection,
  serverTimestamp, getDocs, where, query,
} from '../lib/firebase.js';

export default function TeamLeague() {
  const { user } = useAuth();
  const { league, loading } = useTeamLeague();
  const { players } = usePlayers();
  const [showConfig, setShowConfig] = useState(false);
  const [showLog, setShowLog] = useState(false);
  const [votingError, setVotingError] = useState('');

  const playerById = useMemo(
    () => Object.fromEntries(players.map((p) => [p.id, p])),
    [players]
  );

  const allLeaguePlayers = [...(league?.teamA || []), ...(league?.teamB || [])];
  const isInLeague = user?.uid && allLeaguePlayers.includes(user.uid);
  const isOfficial = user?.uid && league?.matchOfficial === user.uid;
  const myVote = league?.matchOfficialVotes?.[user?.uid];
  const voteCount = Object.keys(league?.matchOfficialVotes || {}).length;

  async function handleOpenVoting() {
    try { await openVoting(); } catch (e) { alert(e.message); }
  }

  async function handleVote(nomineeUid) {
    if (!user?.uid || myVote) return;
    setVotingError('');
    try { await castVote({ voterUid: user.uid, nomineeUid }); }
    catch (e) { setVotingError(e.message); }
  }

  if (loading) return <LoadingSkeleton />;

  const status = league?.status ?? null;
  const canConfigure = !status || status === 'setup' || status === 'completed';

  return (
    <div className="space-y-8 pb-24 md:pb-10 max-w-3xl mx-auto">
      {/* ── Header ── */}
      <header className="flex items-end justify-between gap-4 flex-wrap">
        <div>
          <div className="label flex items-center gap-2">
            <Shield size={12} className="text-rl-blue" />
            Team League
            {status && (
              <StatusBadge status={status} />
            )}
          </div>
          <h1 className="display-tight text-4xl sm:text-5xl font-black mt-2 leading-none">
            <span className="neon-blue">THE</span>{' '}
            <span className="text-white">LEAGUE</span>
          </h1>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {canConfigure && (
            <button onClick={() => setShowConfig(true)} className="btn-secondary text-sm">
              <Settings size={14} />
              {!league ? 'Set up league' : status === 'completed' ? 'New league' : 'Edit teams'}
            </button>
          )}
          {status === 'setup' && (
            <button onClick={handleOpenVoting} className="btn-primary text-sm">
              <Vote size={15} /> Open voting
            </button>
          )}
          {status === 'active' && isOfficial && (
            <button onClick={() => setShowLog(true)} className="btn-primary">
              <ClipboardList size={16} /> Log match
            </button>
          )}
        </div>
      </header>

      {/* ── Phase content ── */}
      {!league && <EmptyState onSetup={() => setShowConfig(true)} />}

      {status === 'setup' && (
        <SetupPhase league={league} playerById={playerById} />
      )}

      {status === 'voting' && (
        <VotingPhase
          league={league}
          playerById={playerById}
          userId={user?.uid}
          isInLeague={isInLeague}
          myVote={myVote}
          voteCount={voteCount}
          onVote={handleVote}
          error={votingError}
        />
      )}

      {status === 'active' && (
        <ActivePhase
          league={league}
          playerById={playerById}
          isOfficial={isOfficial}
          officialPlayer={playerById[league.matchOfficial]}
          onLog={() => setShowLog(true)}
        />
      )}

      {status === 'completed' && (
        <CompletedPhase
          league={league}
          playerById={playerById}
          onNewLeague={() => setShowConfig(true)}
        />
      )}

      {/* ── Dev tools (development only) ── */}
      {import.meta.env.DEV && (
        <DevPanel
          league={league}
          userId={user?.uid}
          onClear={() => setShowConfig(true)}
        />
      )}

      {/* ── Modals ── */}
      <AnimatePresence>
        {showConfig && (
          <ConfigureModal
            players={players}
            current={league}
            userId={user?.uid}
            onClose={() => setShowConfig(false)}
          />
        )}
        {showLog && (
          <LogMatchModal
            league={league}
            playerById={playerById}
            onClose={() => setShowLog(false)}
            onDone={() => setShowLog(false)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

/* ────────────────────────────────────────────────────────── */
/* Phase: Setup                                              */
/* ────────────────────────────────────────────────────────── */

function SetupPhase({ league, playerById }) {
  const teamA = league?.teamA || [];
  const teamB = league?.teamB || [];

  return (
    <div className="space-y-4">
      <div className="glass p-5 sm:p-6">
        <p className="text-sm text-slate-400 mb-5">
          Teams are set. When everyone is ready, open voting to elect your match official.
        </p>
        <div className="grid sm:grid-cols-2 gap-4">
          <TeamCard color="orange" label="Team A" players={teamA} playerById={playerById} />
          <TeamCard color="blue" label="Team B" players={teamB} playerById={playerById} />
        </div>
      </div>
    </div>
  );
}

/* ────────────────────────────────────────────────────────── */
/* Phase: Voting                                             */
/* ────────────────────────────────────────────────────────── */

function VotingPhase({ league, playerById, userId, isInLeague, myVote, voteCount, onVote, error }) {
  const allPlayers = [...(league?.teamA || []), ...(league?.teamB || [])];
  const total = allPlayers.length;

  return (
    <div className="space-y-5">
      {/* Teams reminder */}
      <div className="grid sm:grid-cols-2 gap-3">
        <TeamCard color="orange" label="Team A" players={league?.teamA || []} playerById={playerById} compact />
        <TeamCard color="blue" label="Team B" players={league?.teamB || []} playerById={playerById} compact />
      </div>

      {/* Voting panel */}
      <div className="glass p-5 sm:p-6 space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="display text-lg font-black tracking-wide flex items-center gap-2">
              <Vote size={16} className="text-rl-orange" /> Vote for match official
            </h2>
            <p className="text-sm text-slate-400 mt-0.5">
              The elected official will log all matches for this league.
            </p>
          </div>
          <div className="text-right flex-shrink-0">
            <div className="display text-2xl font-black tabular-nums">{voteCount}<span className="text-slate-600">/{total}</span></div>
            <div className="text-[10px] uppercase tracking-widest text-slate-500">votes in</div>
          </div>
        </div>

        {/* Vote progress bar */}
        <div className="h-1.5 rounded-full bg-white/[0.06] overflow-hidden">
          <motion.div
            className="h-full rounded-full bg-rl-orange"
            animate={{ width: `${(voteCount / total) * 100}%` }}
            transition={{ duration: 0.5 }}
          />
        </div>

        {myVote ? (
          <div className="glass-soft p-4 rounded-xl text-center">
            <div className="text-sm text-slate-400">Your vote is in</div>
            <div className="font-bold mt-0.5">{playerById[myVote]?.displayName || '…'}</div>
            <div className="text-xs text-slate-500 mt-1">Waiting for {total - voteCount} more vote{total - voteCount !== 1 ? 's' : ''}…</div>
          </div>
        ) : isInLeague ? (
          <div className="space-y-2">
            <p className="text-xs text-slate-500 uppercase tracking-widest font-bold">Choose one:</p>
            <div className="grid grid-cols-2 gap-2">
              {allPlayers.map((uid) => {
                const p = playerById[uid];
                return (
                  <motion.button
                    key={uid}
                    whileTap={{ scale: 0.97 }}
                    onClick={() => onVote(uid)}
                    className="glass-soft p-3 rounded-xl text-left hover:border-white/20 hover:bg-white/[0.06] transition-all border border-white/[0.06]"
                  >
                    <div className="font-bold text-sm truncate">{p?.displayName || '…'}</div>
                    {p?.username && <div className="text-[11px] text-slate-500">@{p.username}</div>}
                    <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums">{Math.round(p?.mmr ?? 0)} MMR</div>
                  </motion.button>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="text-sm text-slate-500 text-center py-2">
            Only league players can vote.
          </div>
        )}

        {error && <p className="text-rl-orange text-sm">{error}</p>}
      </div>
    </div>
  );
}

/* ────────────────────────────────────────────────────────── */
/* Phase: Active                                             */
/* ────────────────────────────────────────────────────────── */

function ActivePhase({ league, playerById, isOfficial, officialPlayer, onLog }) {
  const { teamA = [], teamB = [], teamAMatchWins = 0, teamBMatchWins = 0 } = league;

  const rows = [
    { label: 'Team A', color: 'orange', players: teamA, wins: teamAMatchWins, losses: teamBMatchWins, pts: teamAMatchWins * 3 },
    { label: 'Team B', color: 'blue',   players: teamB, wins: teamBMatchWins, losses: teamAMatchWins, pts: teamBMatchWins * 3 },
  ].sort((a, b) => b.wins - a.wins);

  return (
    <div className="space-y-5">
      {/* Official banner */}
      <div className="glass-soft p-4 rounded-xl flex items-center gap-3">
        <div className="w-9 h-9 rounded-xl bg-rl-orange/15 flex items-center justify-center flex-shrink-0">
          <Crown size={16} className="text-rl-orange" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-[10px] uppercase tracking-widest text-slate-500 font-bold">Match Official</div>
          <div className="font-bold truncate">{officialPlayer?.displayName || '…'}</div>
        </div>
        {isOfficial ? (
          <button onClick={onLog} className="btn-primary text-sm flex-shrink-0">
            <ClipboardList size={15} /> Log match
          </button>
        ) : (
          <span className="text-xs text-slate-500 flex-shrink-0">Logs all matches</span>
        )}
      </div>

      {/* Standings */}
      <div className="glass overflow-hidden">
        <div className="grid grid-cols-[auto_1fr_auto_auto_auto_auto] gap-x-4 px-4 py-2 border-b border-white/5 text-[10px] uppercase tracking-[0.2em] text-slate-500 font-bold">
          <span>#</span><span>Team</span>
          <span className="text-center">MP</span>
          <span className="text-center">W</span>
          <span className="text-center">L</span>
          <span className="text-center text-rl-orange">Pts</span>
        </div>
        {rows.map((row, idx) => (
          <StandingsRow key={row.label} row={row} pos={idx + 1}
            playerById={playerById}
            isLeader={idx === 0 && row.wins > rows[1]?.wins} />
        ))}
      </div>

      {/* Progress bars */}
      <div className="grid sm:grid-cols-2 gap-3">
        {rows.map((row) => <ProgressCard key={row.label} row={row} target={WIN_TARGET} />)}
      </div>

      {/* History */}
      {(league.leagueHistory ?? []).length > 0 && (
        <LeagueHistory history={league.leagueHistory} playerById={playerById} />
      )}
    </div>
  );
}

/* ────────────────────────────────────────────────────────── */
/* Phase: Completed                                          */
/* ────────────────────────────────────────────────────────── */

function CompletedPhase({ league, playerById, onNewLeague }) {
  const { teamA = [], teamB = [], teamAMatchWins = 0, teamBMatchWins = 0 } = league;
  const winner = teamAMatchWins >= WIN_TARGET ? 'A' : 'B';
  const winningTeam = winner === 'A' ? teamA : teamB;
  const winnerColor = winner === 'A' ? 'text-rl-orange neon-orange' : 'text-rl-blue neon-blue';

  return (
    <div className="space-y-5">
      {/* Champion banner */}
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        className="relative panel overflow-hidden p-8 text-center"
      >
        <div className="absolute inset-0 pointer-events-none"
          style={{ background: winner === 'A'
            ? 'radial-gradient(60% 120% at 50% 0%, rgba(245,130,32,0.15), transparent)'
            : 'radial-gradient(60% 120% at 50% 0%, rgba(0,191,255,0.12), transparent)' }} />
        <Trophy size={36} className="mx-auto text-rl-gold mb-3" />
        <div className="label flex items-center justify-center gap-1.5 mb-1">
          <Crown size={12} className="text-rl-gold" /> League Champions
        </div>
        <div className={`display text-4xl font-black ${winnerColor}`}>Team {winner}</div>
        <div className="text-slate-300 mt-1 font-semibold">
          {winningTeam.map((uid) => playerById[uid]?.displayName || '…').join(' & ')}
        </div>
        <div className="text-slate-500 text-sm mt-1 tabular-nums">
          Final: {teamAMatchWins}–{teamBMatchWins}
        </div>
        <button onClick={onNewLeague} className="btn-primary mt-6 mx-auto">
          <Users2 size={16} /> Start new league
        </button>
      </motion.div>

      {/* History */}
      {(league.leagueHistory ?? []).length > 0 && (
        <LeagueHistory history={league.leagueHistory} playerById={playerById} />
      )}
    </div>
  );
}

/* ────────────────────────────────────────────────────────── */
/* Shared sub-components                                     */
/* ────────────────────────────────────────────────────────── */

function StatusBadge({ status }) {
  const map = {
    setup:     { label: 'Setup',    cls: 'bg-slate-500/20 text-slate-400' },
    voting:    { label: 'Voting',   cls: 'bg-rl-orange/20 text-rl-orange' },
    active:    { label: 'Active',   cls: 'bg-green-500/20 text-green-400' },
    completed: { label: 'Finished', cls: 'bg-rl-gold/20 text-rl-gold'    },
  };
  const s = map[status] || map.setup;
  return (
    <span className={`text-[9px] uppercase tracking-[0.2em] px-2 py-0.5 rounded font-bold ${s.cls}`}>
      {s.label}
    </span>
  );
}

function TeamCard({ color, label, players, playerById, compact }) {
  const accent = color === 'orange' ? 'text-rl-orange' : 'text-rl-blue';
  const border = color === 'orange' ? 'border-rl-orange/20' : 'border-rl-blue/20';
  return (
    <div className={`glass-soft p-4 rounded-xl border ${border}`}>
      <div className={`display font-bold tracking-wide text-sm mb-3 ${accent}`}>{label}</div>
      <div className="space-y-2">
        {players.length === 0
          ? <div className="text-xs text-slate-600">No players assigned</div>
          : players.map((uid) => {
            const p = playerById[uid];
            return (
              <div key={uid} className="flex items-center gap-2">
                {!compact && <RankBadge mmr={p?.mmr ?? 0} size="sm" showLabel={false} animate={false} />}
                <div>
                  <div className="text-sm font-semibold leading-tight">{p?.displayName || '…'}</div>
                  {p?.username && <div className="text-[10px] text-slate-500">@{p.username}</div>}
                </div>
              </div>
            );
          })
        }
      </div>
    </div>
  );
}

function StandingsRow({ row, pos, playerById, isLeader }) {
  const neon = row.color === 'orange' ? 'text-rl-orange' : 'text-rl-blue';
  const mp = row.wins + row.losses;
  return (
    <motion.div layout className="grid grid-cols-[auto_1fr_auto_auto_auto_auto] gap-x-4 items-center px-4 py-4 border-b border-white/[0.04] last:border-0">
      <div className={`w-7 text-center display font-black text-xl ${pos === 1 ? neon : 'text-slate-600'}`}>
        {pos === 1 && isLeader ? <Crown size={18} className={neon} /> : pos}
      </div>
      <div>
        <div className={`display font-bold tracking-wide ${neon}`}>{row.label}</div>
        <div className="text-xs text-slate-400 mt-0.5">
          {row.players.map((uid) => playerById[uid]?.displayName || '…').join(' & ')}
        </div>
      </div>
      <div className="text-center tabular-nums text-sm text-slate-400">{mp}</div>
      <div className="text-center tabular-nums text-sm font-bold text-green-400">{row.wins}</div>
      <div className="text-center tabular-nums text-sm text-slate-500">{row.losses}</div>
      <div className={`text-center tabular-nums text-sm font-black display ${neon}`}>{row.pts}</div>
    </motion.div>
  );
}

function ProgressCard({ row, target }) {
  const pct = Math.min((row.wins / target) * 100, 100);
  const bg = row.color === 'orange' ? 'bg-rl-orange' : 'bg-rl-blue';
  const txt = row.color === 'orange' ? 'text-rl-orange neon-orange' : 'text-rl-blue neon-blue';
  return (
    <div className="glass-soft p-4">
      <div className="flex items-center justify-between mb-2">
        <span className={`display font-bold text-sm ${txt}`}>{row.label}</span>
        <span className="text-xs text-slate-400 tabular-nums">{row.wins} / {target} wins</span>
      </div>
      <div className="h-2 rounded-full bg-white/[0.06] overflow-hidden">
        <motion.div className={`h-full rounded-full ${bg}`}
          initial={{ width: 0 }} animate={{ width: `${pct}%` }}
          transition={{ duration: 0.8, ease: 'easeOut' }} />
      </div>
      <div className="text-xs text-slate-500 mt-1.5 tabular-nums">
        {target - row.wins} more {target - row.wins === 1 ? 'win' : 'wins'} needed
      </div>
    </div>
  );
}

function LeagueHistory({ history, playerById }) {
  return (
    <section className="space-y-3">
      <h2 className="display text-sm font-bold tracking-[0.3em] text-slate-400 uppercase flex items-center gap-2">
        <Star size={13} className="text-rl-gold" /> League History
      </h2>
      <ul className="space-y-2">
        {[...history].reverse().map((entry, idx) => {
          const winningTeam = entry.winner === 'A' ? entry.teamA : entry.teamB;
          const score = entry.winner === 'A'
            ? `${entry.teamAMatchWins}–${entry.teamBMatchWins}`
            : `${entry.teamBMatchWins}–${entry.teamAMatchWins}`;
          return (
            <motion.li key={idx} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.04 }}
              className="glass-soft p-3 flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-rl-gold/20 flex items-center justify-center flex-shrink-0">
                <Trophy size={16} className="text-rl-gold" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="font-bold flex items-center gap-1.5 text-sm">
                  <Crown size={11} className="text-rl-gold" />
                  Team {entry.winner} won the league
                </div>
                <div className="text-xs text-slate-400 mt-0.5">
                  {winningTeam?.map((uid) => playerById[uid]?.displayName || '…').join(' & ')} · Final: {score}
                </div>
              </div>
              {entry.completedAt?.toDate && (
                <span className="text-xs text-slate-500 hidden sm:block flex-shrink-0">
                  {entry.completedAt.toDate().toLocaleDateString()}
                </span>
              )}
            </motion.li>
          );
        })}
      </ul>
    </section>
  );
}

function EmptyState({ onSetup }) {
  return (
    <div className="glass p-12 text-center">
      <div className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-white/[0.06] border border-white/[0.10] flex items-center justify-center">
        <Shield size={28} className="text-rl-orange" />
      </div>
      <div className="display text-2xl font-black">No league configured</div>
      <p className="text-slate-400 mt-2 text-sm max-w-xs mx-auto">
        Set your two fixed teams and kick off the league.
      </p>
      <button onClick={onSetup} className="btn-primary mt-6">
        <Settings size={16} /> Set up league
      </button>
    </div>
  );
}

function LoadingSkeleton() {
  return (
    <div className="space-y-4 max-w-3xl mx-auto">
      <div className="h-10 w-48 rounded-xl bg-white/[0.03] animate-pulse" />
      <div className="h-40 rounded-xl bg-white/[0.03] animate-pulse" />
      <div className="grid sm:grid-cols-2 gap-3">
        <div className="h-24 rounded-xl bg-white/[0.03] animate-pulse" />
        <div className="h-24 rounded-xl bg-white/[0.03] animate-pulse" />
      </div>
    </div>
  );
}

/* ── Dev panel ── */

const TEST_UIDS = ['test-player-1', 'test-player-2', 'test-player-3'];
const TEST_NAMES = ['Alex', 'Jordan', 'Sam'];

function DevPanel({ league, userId, onClear }) {
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  async function seed() {
    if (!userId) return;
    setBusy(true); setMsg('');
    try {
      for (let i = 0; i < 3; i++) {
        await setDoc(doc(db, 'players', TEST_UIDS[i]), {
          uid: TEST_UIDS[i],
          displayName: `${TEST_NAMES[i]} (Test)`,
          username: TEST_NAMES[i].toLowerCase() + '_test',
          mmr: 500 + i * 120,
          peakMmr: 500 + i * 120,
          wins: i, losses: 0,
          currentStreak: 0, bestStreak: 0,
          gamesPlayed: i, kind: 'test',
          email: null, photoURL: null,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await addDoc(collection(db, 'friendRequests'), {
          from: userId,
          to: TEST_UIDS[i],
          status: 'accepted',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      setMsg('✓ 3 test players seeded and added as friends');
    } catch (e) { setMsg('Error: ' + e.message); }
    finally { setBusy(false); }
  }

  async function autoVote() {
    if (!league || league.status !== 'voting') { setMsg('Open voting first'); return; }
    setBusy(true); setMsg('');
    try {
      const allPlayers = [...(league.teamA || []), ...(league.teamB || [])];
      for (const uid of allPlayers) {
        await castVote({ voterUid: uid, nomineeUid: userId });
      }
      setMsg('✓ All votes cast — you are the match official');
    } catch (e) { setMsg('Error: ' + e.message); }
    finally { setBusy(false); }
  }

  async function clearLeague() {
    setBusy(true); setMsg('');
    try {
      await deleteDoc(doc(db, 'teamLeague', 'current'));
      onClear?.();
    } catch (e) { setMsg('Error: ' + e.message); }
    finally { setBusy(false); }
  }

  async function declareWinner() {
    if (!league || league.status !== 'active') { setMsg('League must be active to declare a winner'); return; }
    setBusy(true); setMsg('');
    try {
      const entry = {
        winner: 'A',
        teamA: league.teamA,
        teamB: league.teamB,
        teamAMatchWins: WIN_TARGET,
        teamBMatchWins: league.teamBMatchWins || 0,
        completedAt: serverTimestamp(),
      };
      await updateDoc(doc(db, 'teamLeague', 'current'), {
        status: 'completed',
        teamAMatchWins: WIN_TARGET,
        leagueHistory: [...(league.leagueHistory || []), entry],
      });
      setMsg('✓ Team A declared winner');
    } catch (e) { setMsg('Error: ' + e.message); }
    finally { setBusy(false); }
  }

  async function cleanup() {
    setBusy(true); setMsg('');
    try {
      for (const uid of TEST_UIDS) {
        try { await deleteDoc(doc(db, 'players', uid)); } catch {}
      }
      if (userId) {
        const snap = await getDocs(query(collection(db, 'friendRequests'), where('from', '==', userId)));
        for (const d of snap.docs) {
          if (TEST_UIDS.includes(d.data().to)) await deleteDoc(d.ref);
        }
      }
      setMsg('✓ Test data cleared');
    } catch (e) { setMsg('Error: ' + e.message); }
    finally { setBusy(false); }
  }

  return (
    <div className="border border-dashed border-amber-500/30 rounded-xl p-4 bg-amber-500/[0.03]">
      <div className="flex items-center gap-2 mb-3">
        <span className="text-[10px] text-amber-500 font-bold uppercase tracking-widest">Dev Tools</span>
        <span className="text-[9px] text-slate-600">· development only</span>
      </div>
      <div className="flex flex-wrap gap-2">
        <button onClick={seed} disabled={busy}
          className="text-xs px-3 py-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-slate-300 disabled:opacity-40 transition-colors">
          Seed 3 test players + friends
        </button>
        <button onClick={autoVote} disabled={busy || !league || league.status !== 'voting'}
          className="text-xs px-3 py-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-slate-300 disabled:opacity-40 transition-colors">
          Cast all votes → me
        </button>
        <button onClick={declareWinner} disabled={busy || !league || league.status !== 'active'}
          className="text-xs px-3 py-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-slate-500 disabled:opacity-40 transition-colors">
          Declare Team A winner
        </button>
        <button onClick={clearLeague} disabled={busy}
          className="text-xs px-3 py-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-slate-500 disabled:opacity-40 transition-colors">
          Clear league
        </button>
        <button onClick={cleanup} disabled={busy}
          className="text-xs px-3 py-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-slate-500 disabled:opacity-40 transition-colors">
          Clear test data
        </button>
      </div>
      {msg && <p className="text-xs text-slate-400 mt-2">{msg}</p>}
    </div>
  );
}

/* ── Configure modal ── */

function ConfigureModal({ players, current, userId, onClose }) {
  const [teamA, setTeamA] = useState(current?.teamA ?? ['', '']);
  const [teamB, setTeamB] = useState(current?.teamB ?? ['', '']);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const allChosen = teamA.every(Boolean) && teamB.every(Boolean);
  const allUnique = new Set([...teamA, ...teamB].filter(Boolean)).size === 4;
  const ready = allChosen && allUnique;

  function setSlot(team, idx, val) {
    if (team === 'A') setTeamA((t) => t.map((v, i) => (i === idx ? val : v)));
    else setTeamB((t) => t.map((v, i) => (i === idx ? val : v)));
  }

  async function save() {
    if (!ready) return;
    setSaving(true);
    setError('');
    try {
      await configureLeague({ teamA, teamB, createdBy: userId });
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <motion.div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md"
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      onClick={onClose}
    >
      <motion.div
        className="relative w-full max-w-lg glass p-6 sm:p-8"
        initial={{ scale: 0.92, y: 20 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.95 }}
        transition={{ type: 'spring', stiffness: 240, damping: 22 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 rounded-xl bg-white/[0.06] border border-white/[0.12] flex items-center justify-center">
            <Swords size={18} className="text-rl-orange" />
          </div>
          <div>
            <h2 className="display text-xl font-black tracking-wide">Configure League Teams</h2>
            <p className="text-sm text-slate-400">Fixed for the whole league season.</p>
          </div>
        </div>

        {current && current.status !== 'completed' && (
          <div className="glass-soft p-3 rounded-xl mb-5 flex items-start gap-2 text-sm text-rl-orange">
            <RotateCcw size={14} className="mt-0.5 flex-shrink-0" />
            <span>This will reset the current league and restart the voting process.</span>
          </div>
        )}

        <div className="grid sm:grid-cols-2 gap-4">
          <LeagueTeamCol color="orange" title="Team A" team={teamA} players={players} exclude={teamB} onChange={(i, v) => setSlot('A', i, v)} />
          <LeagueTeamCol color="blue"   title="Team B" team={teamB} players={players} exclude={teamA} onChange={(i, v) => setSlot('B', i, v)} />
        </div>

        {!allUnique && allChosen && <p className="text-rl-orange text-sm mt-3">Each player can only be on one team.</p>}
        {error && <p className="text-rl-orange text-sm mt-3">{error}</p>}

        <div className="flex justify-between gap-2 mt-6">
          <button onClick={onClose} className="btn-secondary">Cancel</button>
          <button onClick={save} disabled={!ready || saving}
            className="btn-primary disabled:opacity-40 disabled:cursor-not-allowed">
            {saving ? 'Saving…' : <><Check size={16} /> Save teams</>}
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}

function LeagueTeamCol({ color, title, team, players, exclude, onChange }) {
  const titleClass = color === 'orange' ? 'text-rl-orange' : 'text-rl-blue';
  return (
    <div className="glass-soft p-4">
      <div className={`display font-bold tracking-wide mb-3 ${titleClass}`}>{title}</div>
      <div className="space-y-2">
        {[0, 1].map((i) => (
          <select key={i} value={team[i]} onChange={(e) => onChange(i, e.target.value)} className="input w-full">
            <option value="">— pick a player —</option>
            {players
              .filter((p) => !exclude.includes(p.id) && (team[i] === p.id || !team.includes(p.id)))
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.displayName}{p.username ? ` (@${p.username})` : ''}
                </option>
              ))}
          </select>
        ))}
      </div>
    </div>
  );
}
