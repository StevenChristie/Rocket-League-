import { useMemo } from 'react';
import { motion } from 'framer-motion';
import { Target, Handshake, Shield } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { useFriends, useFriendPlayers } from '../hooks/useFriends.js';
import RankBadge from '../components/RankBadge.jsx';

export default function Stats() {
  const { user } = useAuth();
  const { friendUids, loading: fLoading } = useFriends(user?.uid);
  const { players, loading: pLoading } = useFriendPlayers(user?.uid, friendUids);

  const loading = fLoading || pLoading;

  const withStats = useMemo(() =>
    players
      .filter((p) => (p.gamesPlayed ?? 0) > 0)
      .map((p) => ({
        ...p,
        avgGoals:   (p.goals   ?? 0) / p.gamesPlayed,
        avgAssists: (p.assists ?? 0) / p.gamesPlayed,
        avgSaves:   (p.saves   ?? 0) / p.gamesPlayed,
      })),
    [players],
  );

  const byGoals   = [...withStats].sort((a, b) => b.avgGoals   - a.avgGoals);
  const byAssists = [...withStats].sort((a, b) => b.avgAssists - a.avgAssists);
  const bySaves   = [...withStats].sort((a, b) => b.avgSaves   - a.avgSaves);

  return (
    <div className="space-y-10 pb-24 md:pb-10">
      <motion.header initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}>
        <div className="label">Season 1 · Performance</div>
        <h1 className="display-tight text-5xl sm:text-6xl font-black mt-2 leading-none">
          <span className="neon-orange">STATS</span>{' '}
          <span className="text-white">BOARD</span>
        </h1>
        <p className="text-slate-400 mt-2">Goals, assists &amp; saves — averages per game played.</p>
      </motion.header>

      {loading ? (
        <div className="grid md:grid-cols-3 gap-6">
          {[0, 1, 2].map((i) => (
            <div key={i} className="glass h-64 animate-pulse rounded-2xl" />
          ))}
        </div>
      ) : withStats.length === 0 ? (
        <div className="panel py-16 text-center">
          <p className="text-slate-400">No stats recorded yet — log some matches and enter player stats!</p>
        </div>
      ) : (
        <div className="grid md:grid-cols-3 gap-6">
          <StatLeaderboard
            title="Top Scorers"
            subtitle="Goals per game"
            players={byGoals}
            valueKey="avgGoals"
            icon={<Target size={16} className="text-rl-orange" />}
            color="orange"
          />
          <StatLeaderboard
            title="Playmakers"
            subtitle="Assists per game"
            players={byAssists}
            valueKey="avgAssists"
            icon={<Handshake size={16} className="text-slate-300" />}
            color="slate"
          />
          <StatLeaderboard
            title="Shot Stoppers"
            subtitle="Saves per game"
            players={bySaves}
            valueKey="avgSaves"
            icon={<Shield size={16} className="text-rl-blue" />}
            color="blue"
          />
        </div>
      )}

      {/* Total stats table */}
      {withStats.length > 0 && (
        <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }}>
          <h2 className="display text-sm font-bold tracking-[0.3em] text-slate-400 uppercase mb-4">
            All Stats · Totals
          </h2>
          <div className="glass overflow-hidden">
            <div className="grid grid-cols-[1fr_5rem_5rem_5rem_5rem] gap-x-3 px-4 py-2.5 border-b border-white/[0.06] text-[10px] uppercase tracking-widest text-slate-500 font-bold">
              <span>Player</span>
              <span className="text-center">GP</span>
              <span className="text-center text-rl-orange">Goals</span>
              <span className="text-center text-slate-300">Assists</span>
              <span className="text-center text-rl-blue">Saves</span>
            </div>
            {[...withStats].sort((a, b) => (b.goals ?? 0) - (a.goals ?? 0)).map((p, i) => (
              <motion.div
                key={p.id}
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: i * 0.04 }}
                className="grid grid-cols-[1fr_5rem_5rem_5rem_5rem] gap-x-3 px-4 py-3 border-b border-white/[0.04] last:border-0 items-center hover:bg-white/[0.02] transition-colors"
              >
                <Link to={`/player/${p.id}`} className="flex items-center gap-2.5 min-w-0 group">
                  <RankBadge mmr={p.mmr ?? 0} size="sm" showLabel={false} animate={false} />
                  <span className="font-semibold text-sm truncate group-hover:text-white transition-colors">{p.displayName}</span>
                </Link>
                <span className="text-center text-sm text-slate-400 tabular-nums">{p.gamesPlayed}</span>
                <span className="text-center text-sm font-bold text-rl-orange tabular-nums">{p.goals ?? 0}</span>
                <span className="text-center text-sm font-bold text-slate-300 tabular-nums">{p.assists ?? 0}</span>
                <span className="text-center text-sm font-bold text-rl-blue tabular-nums">{p.saves ?? 0}</span>
              </motion.div>
            ))}
          </div>
        </motion.section>
      )}
    </div>
  );
}

/* ── Per-stat leaderboard column ── */

function StatLeaderboard({ title, subtitle, players, valueKey, icon, color }) {
  const accentText = color === 'orange' ? 'text-rl-orange' : color === 'blue' ? 'text-rl-blue' : 'text-slate-300';
  const accentNeon = color === 'orange' ? 'neon-orange' : color === 'blue' ? 'neon-blue' : '';

  return (
    <div className="glass overflow-hidden">
      <div className="px-4 py-3.5 border-b border-white/[0.06] flex items-center gap-2">
        {icon}
        <div>
          <div className="display font-black text-base tracking-wide">{title}</div>
          <div className="text-[10px] text-slate-500 uppercase tracking-widest">{subtitle}</div>
        </div>
      </div>
      <ol className="divide-y divide-white/[0.04]">
        {players.map((p, idx) => (
          <motion.li
            key={p.id}
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: idx * 0.05 }}
          >
            <Link
              to={`/player/${p.id}`}
              className="flex items-center gap-3 px-4 py-3.5 hover:bg-white/[0.03] transition-colors"
            >
              <span className={`display font-black text-xl w-6 tabular-nums flex-shrink-0 ${idx === 0 ? accentText : 'text-slate-600'}`}>
                {idx + 1}
              </span>
              <RankBadge mmr={p.mmr ?? 0} size="sm" showLabel={false} animate={false} />
              <div className="flex-1 min-w-0">
                <div className="font-bold text-sm truncate">{p.displayName}</div>
                <div className="text-[10px] text-slate-500">{p.gamesPlayed} games</div>
              </div>
              <span className={`display font-black text-2xl tabular-nums ${idx === 0 ? `${accentText} ${accentNeon}` : 'text-white'}`}>
                {p[valueKey].toFixed(1)}
              </span>
            </Link>
          </motion.li>
        ))}
      </ol>
    </div>
  );
}
