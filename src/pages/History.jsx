import { motion } from 'framer-motion';
import { Trophy, Coffee } from 'lucide-react';
import { useMemo } from 'react';
import { useRecentMatches, usePlayers } from '../hooks/usePlayers.js';

export default function History() {
  const { matches, loading } = useRecentMatches(40);
  const { players } = usePlayers();
  const playerById = useMemo(
    () => Object.fromEntries(players.map((p) => [p.id, p])),
    [players]
  );

  return (
    <div className="space-y-6 pb-24 md:pb-10 max-w-3xl mx-auto">
      <header>
        <div className="label">Recent action</div>
        <h1 className="display text-3xl sm:text-4xl font-black tracking-wide mt-1">
          Match History
        </h1>
      </header>

      {loading ? (
        <div className="space-y-2">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-16 rounded-xl bg-white/[0.03] animate-pulse" />
          ))}
        </div>
      ) : matches.length === 0 ? (
        <div className="glass p-8 text-center">
          <div className="display text-2xl font-bold">No history yet</div>
          <p className="text-slate-400 mt-1 text-sm">
            Once you log a session it'll show up here.
          </p>
        </div>
      ) : (
        <ul className="space-y-2">
          {matches.map((m, idx) => (
            <motion.li
              key={m.id}
              layout
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.02 }}
              className={`glass-soft p-3 sm:p-4 ${m.isWarmup ? 'opacity-70' : ''}`}
            >
              <div className="flex items-center gap-3 sm:gap-4">
                <div className="w-9 h-9 rounded-lg flex items-center justify-center"
                  style={{ background: m.isWarmup ? 'rgba(255,255,255,0.05)' : 'rgba(245,130,32,0.15)' }}
                >
                  {m.isWarmup ? <Coffee size={16} className="text-slate-400" /> : <Trophy size={16} className="text-rl-orange" />}
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <TeamLabel
                      ids={m.teamA}
                      teamName={m.teamAName}
                      highlight={m.winner === 'A'}
                      accent="orange"
                      playerById={playerById}
                    />
                    <span className="text-slate-500 text-xs uppercase tracking-widest px-1">vs</span>
                    <TeamLabel
                      ids={m.teamB}
                      teamName={m.teamBName}
                      highlight={m.winner === 'B'}
                      accent="blue"
                      playerById={playerById}
                    />
                  </div>
                  <div className="flex items-center gap-3 text-xs text-slate-500 mt-1">
                    {m.scoreA != null && m.scoreB != null && (
                      <span className="tabular-nums">{m.scoreA} – {m.scoreB}</span>
                    )}
                    <span>·</span>
                    <span>{m.isWarmup ? 'Warmup (no MMR)' : `±${m.mmrDelta} MMR`}</span>
                    {m.createdAt?.toDate && (
                      <>
                        <span className="hidden sm:inline">·</span>
                        <span className="hidden sm:inline">
                          {m.createdAt.toDate().toLocaleString(undefined, {
                            month: 'short',
                            day: 'numeric',
                            hour: 'numeric',
                            minute: '2-digit',
                          })}
                        </span>
                      </>
                    )}
                  </div>
                </div>
              </div>
            </motion.li>
          ))}
        </ul>
      )}
    </div>
  );
}

function TeamLabel({ ids, teamName, highlight, accent, playerById }) {
  const accentClass = accent === 'orange' ? 'text-rl-orange' : 'text-rl-blue';
  const names = ids.map((id) => playerById[id]?.displayName || '...').join(' & ');
  return (
    <span className={`text-sm ${highlight ? accentClass : 'text-slate-300'}`}>
      {teamName ? (
        <>
          <span className="font-bold">{teamName}</span>
          <span className="text-slate-500 font-normal"> ({names})</span>
        </>
      ) : (
        <span className="font-semibold">{names}</span>
      )}
      {highlight && <span className="ml-1">🏆</span>}
    </span>
  );
}
