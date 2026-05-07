import { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Trophy, Shield, Crown, Settings, Check, Swords, RotateCcw, Star } from 'lucide-react';
import { useTeamLeague } from '../hooks/useTeamLeague.js';
import { usePlayers } from '../hooks/usePlayers.js';
import { configureLeague, WIN_TARGET } from '../lib/teamLeague.js';

export default function TeamLeague() {
  const { league, loading } = useTeamLeague();
  const { players } = usePlayers();
  const [showConfig, setShowConfig] = useState(false);

  const playerById = useMemo(
    () => Object.fromEntries(players.map((p) => [p.id, p])),
    [players]
  );

  if (loading) return <LoadingSkeleton />;

  return (
    <div className="space-y-8 pb-24 md:pb-10 max-w-3xl mx-auto">
      <header className="flex items-end justify-between gap-4 flex-wrap">
        <div>
          <div className="label flex items-center gap-2">
            <Shield size={12} className="text-rl-blue" /> Team League
          </div>
          <h1 className="display-tight text-4xl sm:text-5xl font-black mt-2 leading-none">
            <span className="neon-blue">THE</span>{' '}
            <span className="text-white">LEAGUE</span>
          </h1>
          <p className="text-slate-400 mt-2 text-sm">
            First to {WIN_TARGET} match wins takes the title. A match = first to 3 game wins in a session.
          </p>
        </div>
        <button onClick={() => setShowConfig(true)} className="btn-secondary text-sm">
          <Settings size={14} /> {league ? 'Reconfigure' : 'Set up league'}
        </button>
      </header>

      {!league ? (
        <EmptyState onSetup={() => setShowConfig(true)} />
      ) : (
        <>
          <StandingsTable league={league} playerById={playerById} />
          {(league.leagueHistory ?? []).length > 0 && (
            <LeagueHistory history={league.leagueHistory} playerById={playerById} />
          )}
        </>
      )}

      {showConfig && (
        <ConfigureModal
          players={players}
          current={league}
          onClose={() => setShowConfig(false)}
        />
      )}
    </div>
  );
}

/* ---------- Standings table -------------------------------------------- */

function StandingsTable({ league, playerById }) {
  const { teamA = [], teamB = [], teamAMatchWins = 0, teamBMatchWins = 0 } = league;
  const remaining = WIN_TARGET;

  const rows = [
    {
      label: 'Team A',
      color: 'orange',
      players: teamA,
      wins: teamAMatchWins,
      losses: teamBMatchWins,
      pts: teamAMatchWins * 3,
    },
    {
      label: 'Team B',
      color: 'blue',
      players: teamB,
      wins: teamBMatchWins,
      losses: teamAMatchWins,
      pts: teamBMatchWins * 3,
    },
  ].sort((a, b) => b.wins - a.wins);

  return (
    <section className="space-y-4">
      {/* Table */}
      <div className="glass overflow-hidden">
        {/* Header */}
        <div className="grid grid-cols-[auto_1fr_auto_auto_auto_auto] gap-x-4 px-4 py-2 border-b border-white/5 text-[10px] uppercase tracking-[0.2em] text-slate-500 font-bold">
          <span>#</span>
          <span>Team</span>
          <span className="text-center">MP</span>
          <span className="text-center">W</span>
          <span className="text-center">L</span>
          <span className="text-center text-rl-orange">Pts</span>
        </div>

        {rows.map((row, idx) => (
          <StandingsRow
            key={row.label}
            row={row}
            pos={idx + 1}
            playerById={playerById}
            isLeader={idx === 0 && row.wins > rows[1].wins}
          />
        ))}
      </div>

      {/* Progress bars */}
      <div className="grid sm:grid-cols-2 gap-3">
        {rows.map((row) => (
          <ProgressCard key={row.label} row={row} target={WIN_TARGET} />
        ))}
      </div>
    </section>
  );
}

function StandingsRow({ row, pos, playerById, isLeader }) {
  const neon = row.color === 'orange' ? 'text-rl-orange' : 'text-rl-blue';
  const mp = row.wins + row.losses;

  return (
    <motion.div
      layout
      className="grid grid-cols-[auto_1fr_auto_auto_auto_auto] gap-x-4 items-center px-4 py-4 border-b border-white/[0.04] last:border-0"
    >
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
  const neon = row.color === 'orange' ? 'bg-rl-orange' : 'bg-rl-blue';
  const neonText = row.color === 'orange' ? 'text-rl-orange neon-orange' : 'text-rl-blue neon-blue';

  return (
    <div className="glass-soft p-4">
      <div className="flex items-center justify-between mb-2">
        <span className={`display font-bold text-sm ${neonText}`}>{row.label}</span>
        <span className="text-xs text-slate-400 tabular-nums">
          {row.wins} / {target} wins
        </span>
      </div>
      <div className="h-2 rounded-full bg-white/[0.06] overflow-hidden">
        <motion.div
          className={`h-full rounded-full ${neon}`}
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ duration: 0.8, ease: 'easeOut' }}
        />
      </div>
      <div className="text-xs text-slate-500 mt-1.5 tabular-nums">
        {target - row.wins} more wins to claim the title
      </div>
    </div>
  );
}

/* ---------- League history -------------------------------------------- */

function LeagueHistory({ history, playerById }) {
  return (
    <section className="space-y-3">
      <h2 className="display text-sm font-bold tracking-[0.3em] text-slate-400 uppercase flex items-center gap-2">
        <Star size={13} className="text-rl-gold" /> League History
      </h2>
      <ul className="space-y-2">
        {[...history].reverse().map((entry, idx) => {
          const winningTeam = entry.winner === 'A' ? entry.teamA : entry.teamB;
          const winnerName = `Team ${entry.winner}`;
          const score = entry.winner === 'A'
            ? `${entry.teamAMatchWins}–${entry.teamBMatchWins}`
            : `${entry.teamBMatchWins}–${entry.teamAMatchWins}`;
          return (
            <motion.li
              key={idx}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.04 }}
              className="glass-soft p-3 flex items-center gap-3"
            >
              <div className="w-9 h-9 rounded-lg bg-rl-gold/20 flex items-center justify-center flex-shrink-0">
                <Trophy size={16} className="text-rl-gold" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="font-bold flex items-center gap-1.5">
                  <Crown size={12} className="text-rl-gold" />
                  {winnerName} won the league
                </div>
                <div className="text-xs text-slate-400 mt-0.5">
                  {winningTeam?.map((uid) => playerById[uid]?.displayName || '…').join(' & ')} · Final: {score}
                </div>
              </div>
              {entry.completedAt?.toDate && (
                <span className="text-xs text-slate-500 hidden sm:block">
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

/* ---------- Configure modal -------------------------------------------- */

function ConfigureModal({ players, current, onClose }) {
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
      await configureLeague({ teamA, teamB });
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <AnimatePresence>
      <motion.div
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
      >
        <motion.div
          className="relative w-full max-w-lg glass p-6 sm:p-8"
          initial={{ scale: 0.92, y: 20 }}
          animate={{ scale: 1, y: 0 }}
          exit={{ scale: 0.95 }}
          transition={{ type: 'spring', stiffness: 240, damping: 22 }}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center gap-3 mb-6">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-rl-orange to-rl-blue flex items-center justify-center text-rl-navyDeep shadow-glow">
              <Swords size={18} />
            </div>
            <div>
              <h2 className="display text-xl font-black tracking-wide">Configure League Teams</h2>
              <p className="text-sm text-slate-400">These teams are fixed for the whole league.</p>
            </div>
          </div>

          {current && (
            <div className="glass-soft p-3 rounded-xl mb-5 flex items-start gap-2 text-sm text-rl-orange">
              <RotateCcw size={14} className="mt-0.5 flex-shrink-0" />
              <span>Saving will keep the league history but reset the current match wins to 0.</span>
            </div>
          )}

          <div className="grid sm:grid-cols-2 gap-4">
            <LeagueTeamCol
              color="orange"
              title="Team A"
              team={teamA}
              players={players}
              exclude={teamB}
              onChange={(i, v) => setSlot('A', i, v)}
            />
            <LeagueTeamCol
              color="blue"
              title="Team B"
              team={teamB}
              players={players}
              exclude={teamA}
              onChange={(i, v) => setSlot('B', i, v)}
            />
          </div>

          {!allUnique && allChosen && (
            <p className="text-rl-orange text-sm mt-3">Each player can only be on one team.</p>
          )}
          {error && <p className="text-rl-orange text-sm mt-3">{error}</p>}

          <div className="flex justify-between gap-2 mt-6">
            <button onClick={onClose} className="btn-secondary">Cancel</button>
            <button
              onClick={save}
              disabled={!ready || saving}
              className="btn-primary disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {saving ? 'Saving…' : <><Check size={16} /> Save teams</>}
            </button>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}

function LeagueTeamCol({ color, title, team, players, exclude, onChange }) {
  const titleClass = color === 'orange' ? 'text-rl-orange' : 'text-rl-blue';
  return (
    <div className="glass-soft p-4">
      <div className={`display font-bold tracking-wide mb-3 ${titleClass}`}>{title}</div>
      <div className="space-y-2">
        {[0, 1].map((i) => (
          <select
            key={i}
            value={team[i]}
            onChange={(e) => onChange(i, e.target.value)}
            className="input w-full"
          >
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

/* ---------- States ----------------------------------------------------- */

function EmptyState({ onSetup }) {
  return (
    <div className="glass p-12 text-center">
      <div className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-gradient-to-br from-rl-orange to-rl-blue flex items-center justify-center text-rl-navyDeep shadow-glow">
        <Shield size={28} />
      </div>
      <div className="display text-2xl font-black">No league configured</div>
      <p className="text-slate-400 mt-2 text-sm max-w-xs mx-auto">
        Set your two fixed teams of 2 players and start tracking match wins.
      </p>
      <button onClick={onSetup} className="btn-primary mt-6">
        <Settings size={16} /> Set up the league
      </button>
    </div>
  );
}

function LoadingSkeleton() {
  return (
    <div className="space-y-4">
      <div className="h-10 w-48 rounded-xl bg-white/[0.03] animate-pulse" />
      <div className="h-40 rounded-xl bg-white/[0.03] animate-pulse" />
      <div className="grid sm:grid-cols-2 gap-3">
        <div className="h-24 rounded-xl bg-white/[0.03] animate-pulse" />
        <div className="h-24 rounded-xl bg-white/[0.03] animate-pulse" />
      </div>
    </div>
  );
}
