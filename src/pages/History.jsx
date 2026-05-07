import { motion } from 'framer-motion';
import { Trophy, Coffee, Shield, Crown, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useRecentMatches, useRecentSessions, usePlayers } from '../hooks/usePlayers.js';
import { resetAllData } from '../lib/firebase.js';

export default function History() {
  const { matches, loading: matchesLoading } = useRecentMatches(200);
  const { sessions, loading: sessionsLoading } = useRecentSessions(40);
  const { players } = usePlayers();
  const [clearing, setClearing] = useState(false);

  const loading = matchesLoading || sessionsLoading;

  async function handleClear() {
    if (!confirm('This will delete ALL match history and reset everyone\'s stats to zero. Cannot be undone. Continue?')) return;
    setClearing(true);
    try {
      await resetAllData();
    } catch (err) {
      alert(err.message);
    } finally {
      setClearing(false);
    }
  }

  const playerById = useMemo(
    () => Object.fromEntries(players.map((p) => [p.id, p])),
    [players]
  );

  // Group matches by sessionId, keyed by session order
  const sessionGroups = useMemo(() => {
    const bySession = {};
    for (const m of matches) {
      const sid = m.sessionId || '__ungrouped__';
      if (!bySession[sid]) bySession[sid] = [];
      bySession[sid].push(m);
    }

    return sessions.map((s) => ({
      session: s,
      games: (bySession[s.id] || []).sort(
        (a, b) => (a.createdAt?.seconds ?? 0) - (b.createdAt?.seconds ?? 0)
      ),
    })).filter((g) => g.games.length > 0);
  }, [matches, sessions]);

  return (
    <div className="space-y-6 pb-24 md:pb-10 max-w-3xl mx-auto">
      <header className="flex items-end justify-between gap-4 flex-wrap">
        <div>
          <div className="label">Recent action</div>
          <h1 className="display text-3xl sm:text-4xl font-black tracking-wide mt-1">Match History</h1>
        </div>
        {!loading && sessionGroups.length > 0 && (
          <button
            onClick={handleClear}
            disabled={clearing}
            className="btn-secondary text-sm text-slate-400 hover:text-red-400 hover:border-red-400/30 disabled:opacity-40"
          >
            <Trash2 size={14} />
            {clearing ? 'Clearing…' : 'Clear all data'}
          </button>
        )}
      </header>

      {loading ? (
        <div className="space-y-4">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-32 rounded-xl bg-white/[0.03] animate-pulse" />
          ))}
        </div>
      ) : sessionGroups.length === 0 ? (
        <div className="glass p-8 text-center">
          <div className="display text-2xl font-bold">No history yet</div>
          <p className="text-slate-400 mt-1 text-sm">
            Once you log a session it'll show up here.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {sessionGroups.map(({ session, games }, idx) => (
            <SessionBlock
              key={session.id}
              session={session}
              games={games}
              playerById={playerById}
              idx={idx}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function SessionBlock({ session, games, playerById, idx }) {
  const nonWarmup = games.filter((g) => !g.isWarmup);
  const teamAWins = nonWarmup.filter((g) => g.winner === 'A').length;
  const teamBWins = nonWarmup.filter((g) => g.winner === 'B').length;

  // Determine match winner from session doc (preferred) or compute from games
  const matchWinner = session.matchWinner
    ?? (teamAWins >= 3 ? 'A' : teamBWins >= 3 ? 'B' : null);

  const firstGame = games[0];
  const teamA = firstGame?.teamA ?? [];
  const teamB = firstGame?.teamB ?? [];
  const teamANames = teamA.map((id) => playerById[id]?.displayName || '…').join(' & ');
  const teamBNames = teamB.map((id) => playerById[id]?.displayName || '…').join(' & ');

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: idx * 0.03 }}
      className="glass overflow-hidden"
    >
      {/* Session header — who won the match */}
      <div className="px-4 py-3 border-b border-white/[0.06] flex items-center gap-3">
        <div className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 ${
          matchWinner ? 'bg-rl-orange/15' : 'bg-white/[0.04]'
        }`}>
          {matchWinner ? <Trophy size={15} className="text-rl-orange" /> : <Shield size={15} className="text-slate-500" />}
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <MatchTeamChip
              names={teamANames}
              won={matchWinner === 'A'}
              color="orange"
            />
            <span className="text-slate-600 text-xs font-bold">vs</span>
            <MatchTeamChip
              names={teamBNames}
              won={matchWinner === 'B'}
              color="blue"
            />
          </div>
          <div className="text-xs text-slate-500 mt-0.5 flex items-center gap-2">
            {matchWinner ? (
              <>
                <Crown size={11} className="text-rl-orange" />
                <span>
                  <span className={matchWinner === 'A' ? 'text-rl-orange font-semibold' : 'text-rl-blue font-semibold'}>
                    Team {matchWinner}
                  </span>{' '}
                  won the match {matchWinner === 'A' ? `${teamAWins}–${teamBWins}` : `${teamBWins}–${teamAWins}`}
                </span>
              </>
            ) : (
              <span>In progress · {teamAWins}–{teamBWins}</span>
            )}
            {session.createdAt?.toDate && (
              <>
                <span>·</span>
                <span>
                  {session.createdAt.toDate().toLocaleString(undefined, {
                    month: 'short', day: 'numeric',
                    hour: 'numeric', minute: '2-digit',
                  })}
                </span>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Individual games */}
      <ul className="divide-y divide-white/[0.03]">
        {games.map((g, gi) => (
          <GameRow key={g.id} game={g} gameNumber={gi + 1} playerById={playerById} />
        ))}
      </ul>
    </motion.div>
  );
}

function MatchTeamChip({ names, won, color }) {
  const accent = color === 'orange' ? 'text-rl-orange' : 'text-rl-blue';
  return (
    <span className={`text-sm font-semibold ${won ? accent : 'text-slate-400'}`}>
      {names}
      {won && <span className="ml-1">🏆</span>}
    </span>
  );
}

function GameRow({ game, gameNumber, playerById }) {
  const isWarmup = game.isWarmup;
  const aNames = game.teamA?.map((id) => playerById[id]?.displayName || '…').join(' & ');
  const bNames = game.teamB?.map((id) => playerById[id]?.displayName || '…').join(' & ');

  return (
    <li className={`px-4 py-2.5 flex items-center gap-3 ${isWarmup ? 'opacity-60' : ''}`}>
      <div className="w-6 h-6 rounded flex items-center justify-center flex-shrink-0"
        style={{ background: isWarmup ? 'rgba(255,255,255,0.04)' : 'transparent' }}
      >
        {isWarmup ? <Coffee size={12} className="text-slate-500" /> : (
          <span className="text-[10px] text-slate-600 tabular-nums font-bold">{gameNumber}</span>
        )}
      </div>

      <div className="flex-1 min-w-0 flex items-center gap-2 text-sm flex-wrap">
        <span className={game.winner === 'A' ? 'font-bold text-rl-orange' : 'text-slate-400'}>
          {aNames}
        </span>
        <span className="text-slate-600 text-xs">vs</span>
        <span className={game.winner === 'B' ? 'font-bold text-rl-blue' : 'text-slate-400'}>
          {bNames}
        </span>
        {game.scoreA != null && game.scoreB != null && (
          <span className="text-slate-500 text-xs tabular-nums">
            ({game.scoreA}–{game.scoreB})
          </span>
        )}
      </div>

      <div className="text-xs text-slate-500 text-right flex-shrink-0">
        {isWarmup ? (
          <span>Warmup</span>
        ) : (
          <span className={game.winner === 'A' ? 'text-rl-orange' : 'text-rl-blue'}>
            Team {game.winner} ±{game.mmrDelta}
          </span>
        )}
      </div>
    </li>
  );
}
