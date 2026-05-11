import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ChevronLeft, Flame, Target, Crown } from 'lucide-react';
import {
  db, doc, getDoc, collection, query, where, getDocs,
} from '../lib/firebase.js';
import RankBadge from '../components/RankBadge.jsx';
import MmrBar from '../components/MmrBar.jsx';
import { rankFromMmr } from '../lib/ranks.js';

export default function PlayerProfile() {
  const { uid } = useParams();
  const navigate = useNavigate();
  const [player, setPlayer] = useState(null);
  const [recentMatches, setRecentMatches] = useState([]);
  const [playerMap, setPlayerMap] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!uid || !db) { setLoading(false); return; }
    loadProfile();
  }, [uid]); // eslint-disable-line react-hooks/exhaustive-deps

  async function loadProfile() {
    try {
      const playerSnap = await getDoc(doc(db, 'players', uid));
      if (!playerSnap.exists()) {
        setError('Player not found');
        setLoading(false);
        return;
      }
      setPlayer({ id: playerSnap.id, ...playerSnap.data() });

      // Get recent matches — try array-contains queries, ignore index errors
      let allMatches = [];
      try {
        const [aSnap, bSnap] = await Promise.all([
          getDocs(query(collection(db, 'matches'), where('teamA', 'array-contains', uid))),
          getDocs(query(collection(db, 'matches'), where('teamB', 'array-contains', uid))),
        ]);
        allMatches = [
          ...aSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
          ...bSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
        ]
          .filter((m) => !m.isWarmup)
          .sort((a, b) => (b.createdAt?.seconds ?? 0) - (a.createdAt?.seconds ?? 0))
          .slice(0, 12);
      } catch {
        // Firestore index not yet created — skip recent games silently
      }

      setRecentMatches(allMatches);

      // Batch-load all player names from those matches
      const allUids = new Set();
      allMatches.forEach((m) => {
        (m.teamA || []).forEach((id) => allUids.add(id));
        (m.teamB || []).forEach((id) => allUids.add(id));
      });
      allUids.add(uid); // ensure self is loaded
      const snaps = await Promise.all([...allUids].map((id) => getDoc(doc(db, 'players', id))));
      const byId = {};
      snaps.forEach((s) => { if (s.exists()) byId[s.id] = s.data(); });
      setPlayerMap(byId);
    } catch (e) {
      setError(e.message || 'Failed to load profile');
    } finally {
      setLoading(false);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-32 text-slate-500 animate-pulse text-sm">
        Loading…
      </div>
    );
  }

  if (error || !player) {
    return (
      <div className="max-w-xl mx-auto py-16 text-center space-y-4">
        <p className="text-slate-400">{error || 'Player not found'}</p>
        <button onClick={() => navigate(-1)} className="btn-ghost">Go back</button>
      </div>
    );
  }

  const r = rankFromMmr(player.mmr ?? 0);
  const gp = player.gamesPlayed ?? 0;
  const mw = player.matchWins ?? 0;
  const ml = player.matchLosses ?? 0;
  const gw = player.wins ?? 0;
  const gl = player.losses ?? 0;
  const winRate = mw + ml > 0 ? Math.round((mw / (mw + ml)) * 100) : 0;
  const avgGoals   = gp > 0 ? ((player.goals   ?? 0) / gp).toFixed(1) : '—';
  const avgAssists = gp > 0 ? ((player.assists ?? 0) / gp).toFixed(1) : '—';
  const avgSaves   = gp > 0 ? ((player.saves   ?? 0) / gp).toFixed(1) : '—';
  const streak = player.currentStreak ?? 0;

  return (
    <div className="space-y-6 pb-24 md:pb-10 max-w-2xl mx-auto">
      {/* Back */}
      <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}>
        <button
          onClick={() => navigate(-1)}
          className="btn-ghost flex items-center gap-1 text-sm -ml-1"
        >
          <ChevronLeft size={16} /> Back
        </button>
      </motion.div>

      {/* Player hero card */}
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        className="panel p-6 sm:p-8 relative overflow-hidden"
      >
        {/* Background glow */}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background: 'radial-gradient(60% 120% at 20% 50%, rgba(245,130,32,0.08), transparent 60%)',
          }}
        />

        <div className="relative flex items-start gap-5 flex-wrap">
          {/* Rank badge + streak */}
          <div className="relative flex-shrink-0">
            <RankBadge mmr={player.mmr ?? 0} size="xl" showLabel={false} />
            {streak >= 3 && (
              <motion.div
                className="absolute -top-1 -right-1 bg-rl-orange text-rl-navyDeep text-[10px] font-black px-2 py-0.5 rounded-full flex items-center gap-1 shadow-glow"
                animate={{ scale: [1, 1.08, 1] }}
                transition={{ duration: 1.4, repeat: Infinity }}
              >
                <Flame size={10} /> {streak}
              </motion.div>
            )}
          </div>

          {/* Identity */}
          <div className="flex-1 min-w-0">
            <div className="label flex items-center gap-1.5">
              <Crown size={11} className="text-rl-gold" /> Player Profile
            </div>
            <h1 className="display text-3xl sm:text-4xl font-black mt-1 leading-none">
              {player.displayName}
            </h1>
            {player.username && (
              <div className="text-slate-500 text-sm mt-1">@{player.username}</div>
            )}
            <div className="text-sm mt-2 font-semibold" style={{ color: r.tier.color }}>
              {r.fullName}
            </div>
            <div className="mt-3 max-w-xs">
              <MmrBar mmr={player.mmr ?? 0} />
            </div>
          </div>
        </div>

        {/* Stats grid */}
        <div className="relative grid grid-cols-3 sm:grid-cols-6 gap-3 mt-6">
          {[
            { label: 'MMR',     value: Math.round(player.mmr ?? 0),               cls: 'neon-orange' },
            { label: 'Peak',    value: Math.round(player.peakMmr ?? player.mmr ?? 0) },
            { label: 'Win%',    value: `${winRate}%`                               },
            { label: 'Goals',   value: avgGoals,    cls: 'text-rl-orange'          },
            { label: 'Assists', value: avgAssists                                   },
            { label: 'Saves',   value: avgSaves,    cls: 'text-rl-blue'            },
          ].map(({ label, value, cls }) => (
            <div key={label} className="glass-soft p-3 rounded-xl text-center">
              <div className="text-[9px] uppercase tracking-[0.2em] text-slate-500">{label}</div>
              <div className={`display text-xl font-black tabular-nums mt-0.5 ${cls || 'text-white'}`}>
                {value}
              </div>
            </div>
          ))}
        </div>

        {/* Match W/L/Streak row */}
        <div className="relative grid grid-cols-4 gap-3 mt-3">
          <div className="glass-soft p-3 rounded-xl text-center">
            <div className="text-[9px] uppercase tracking-[0.2em] text-slate-500">Match W</div>
            <div className="display text-xl font-black text-green-400 mt-0.5">{mw}</div>
          </div>
          <div className="glass-soft p-3 rounded-xl text-center">
            <div className="text-[9px] uppercase tracking-[0.2em] text-slate-500">Match L</div>
            <div className="display text-xl font-black text-red-400 mt-0.5">{ml}</div>
          </div>
          <div className="glass-soft p-3 rounded-xl text-center">
            <div className="text-[9px] uppercase tracking-[0.2em] text-slate-500">Game W</div>
            <div className="display text-xl font-black text-white mt-0.5">{gw}</div>
          </div>
          <div className="glass-soft p-3 rounded-xl text-center">
            <div className="text-[9px] uppercase tracking-[0.2em] text-slate-500">Best Run</div>
            <div className="display text-xl font-black text-rl-orange mt-0.5 flex items-center justify-center gap-1">
              <Flame size={14} />
              {player.bestStreak ?? 0}
            </div>
          </div>
        </div>

        {/* Total goals / assists / saves */}
        {gp > 0 && (
          <div className="relative grid grid-cols-3 gap-3 mt-3">
            {[
              { label: 'Total Goals',   value: player.goals   ?? 0, cls: 'text-rl-orange' },
              { label: 'Total Assists', value: player.assists ?? 0, cls: 'text-slate-300'  },
              { label: 'Total Saves',   value: player.saves   ?? 0, cls: 'text-rl-blue'   },
            ].map(({ label, value, cls }) => (
              <div key={label} className="glass-soft p-3 rounded-xl text-center">
                <div className="text-[9px] uppercase tracking-[0.2em] text-slate-500">{label}</div>
                <div className={`display text-xl font-black tabular-nums mt-0.5 ${cls}`}>{value}</div>
                <div className="text-[9px] text-slate-600 mt-0.5">{gp} games</div>
              </div>
            ))}
          </div>
        )}
      </motion.div>

      {/* Recent games */}
      {recentMatches.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
        >
          <h2 className="display text-sm font-bold tracking-[0.3em] text-slate-400 uppercase mb-3">
            Recent Games
          </h2>
          <div className="glass overflow-hidden">
            {/* Header */}
            <div className="px-4 py-2.5 border-b border-white/[0.06] grid grid-cols-[2.5rem_1fr_auto_3.5rem] gap-3 text-[10px] uppercase tracking-widest text-slate-500 font-bold">
              <span>W/L</span>
              <span>Teams</span>
              <span className="text-center">Stats</span>
              <span className="text-right">MMR</span>
            </div>
            <ul className="divide-y divide-white/[0.04]">
              {recentMatches.map((match, i) => {
                const onTeamA = (match.teamA || []).includes(uid);
                const myTeam = onTeamA ? 'A' : 'B';
                const won = match.winner === myTeam;
                const aNames = (match.teamA || []).map((id) => playerMap[id]?.displayName || '…').join(' & ');
                const bNames = (match.teamB || []).map((id) => playerMap[id]?.displayName || '…').join(' & ');
                const myStats = match.playerStats?.[uid];

                return (
                  <motion.li
                    key={match.id}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: i * 0.04 }}
                    className="px-4 py-3 grid grid-cols-[2.5rem_1fr_auto_3.5rem] gap-3 items-center"
                  >
                    {/* W/L pill */}
                    <div className={`w-8 h-8 rounded-lg flex items-center justify-center text-xs font-black flex-shrink-0 ${
                      won ? 'bg-green-500/20 text-green-400' : 'bg-red-500/20 text-red-400'
                    }`}>
                      {won ? 'W' : 'L'}
                    </div>

                    {/* Teams */}
                    <div className="min-w-0 text-sm">
                      <div className="truncate">
                        <span className="text-rl-orange font-semibold">{aNames}</span>
                        <span className="text-slate-600 mx-1.5 text-xs">vs</span>
                        <span className="text-rl-blue font-semibold">{bNames}</span>
                      </div>
                      {match.scoreA != null && (
                        <div className="text-xs text-slate-500 tabular-nums">
                          {match.scoreA}–{match.scoreB}
                        </div>
                      )}
                    </div>

                    {/* My stats */}
                    {myStats ? (
                      <div className="text-[10px] text-right space-y-0.5 flex-shrink-0">
                        {myStats.goals   > 0 && <div className="text-rl-orange font-bold">{myStats.goals}G</div>}
                        {myStats.assists > 0 && <div className="text-slate-300">{myStats.assists}A</div>}
                        {myStats.saves   > 0 && <div className="text-rl-blue font-bold">{myStats.saves}S</div>}
                      </div>
                    ) : (
                      <div className="text-slate-700 text-xs">—</div>
                    )}

                    {/* MMR delta */}
                    <div className={`text-sm font-black tabular-nums text-right flex-shrink-0 ${won ? 'text-green-400' : 'text-red-400'}`}>
                      {match.mmrDelta ? (won ? '+' : '–') + match.mmrDelta : '—'}
                    </div>
                  </motion.li>
                );
              })}
            </ul>
          </div>
        </motion.div>
      )}

      {recentMatches.length === 0 && gp === 0 && (
        <div className="panel py-10 text-center">
          <Target size={28} className="mx-auto text-slate-600 mb-3" />
          <p className="text-slate-400 text-sm">No games recorded yet.</p>
        </div>
      )}
    </div>
  );
}
