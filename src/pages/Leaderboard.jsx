import { motion, AnimatePresence } from 'framer-motion';
import {
  Crown, Flame, Trophy, TrendingUp, ChevronUp, ChevronDown, Sparkles,
} from 'lucide-react';
import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { useFriends, useFriendPlayers } from '../hooks/useFriends.js';
import RankBadge from '../components/RankBadge.jsx';
import MmrBar from '../components/MmrBar.jsx';
import { rankFromMmr } from '../lib/ranks.js';

export default function Leaderboard() {
  const { user } = useAuth();
  const { friendUids, loading: friendsLoading } = useFriends(user?.uid);
  const { players, loading: playersLoading } = useFriendPlayers(user?.uid, friendUids);

  const loading = friendsLoading || playersLoading;
  const sorted = useMemo(
    () => [...players].sort((a, b) => (b.mmr ?? 0) - (a.mmr ?? 0)),
    [players]
  );

  const top3 = sorted.slice(0, 3);
  const rest = sorted.slice(3);

  return (
    <div className="space-y-10 pb-24 md:pb-10">
      <motion.header
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex items-end justify-between gap-4 flex-wrap"
      >
        <div>
          <div className="label flex items-center gap-2">
            <Sparkles size={12} className="text-rl-orange" /> Season 1 — Friend League
          </div>
          <h1 className="display-tight text-5xl sm:text-6xl font-black mt-2 leading-none">
            <span className="neon-orange">THE</span>{' '}
            <span className="text-white">LADDER</span>
          </h1>
          <p className="text-slate-400 mt-2 max-w-xl">
            2v2 · first to 3 wins takes the match · MMR per game win · Bronze I to Supersonic Legend.
          </p>
        </div>
        <Link to="/league" className="btn-primary">
          <Trophy size={16} /> Go to League
        </Link>
      </motion.header>

      {loading ? (
        <PodiumSkeleton />
      ) : sorted.length === 0 ? (
        <Empty />
      ) : sorted.length === 1 ? (
        <SoloBanner player={sorted[0]} />
      ) : (
        <Podium top3={top3} />
      )}

      {top3.length > 0 && (
        <section>
          <div className="flex items-center justify-between mb-4">
            <h2 className="display text-sm font-bold tracking-[0.3em] text-slate-400 uppercase">
              Standings
            </h2>
            <span className="text-xs text-slate-500 tabular-nums">
              {sorted.length} player{sorted.length === 1 ? '' : 's'}
            </span>
          </div>
          <ol className="space-y-2">
            <AnimatePresence initial={false}>
              {sorted.map((p, idx) => (
                <PlayerRow key={p.id} player={p} rank={idx + 1} />
              ))}
            </AnimatePresence>
          </ol>
        </section>
      )}
    </div>
  );
}

/* ---------- Solo banner (only player) ---------------------------------- */

function SoloBanner({ player }) {
  const r = rankFromMmr(player.mmr ?? 0);
  const streak = player.currentStreak ?? 0;
  const mw = player.matchWins   ?? 0;
  const ml = player.matchLosses ?? 0;
  const winRate = mw + ml > 0 ? Math.round((mw / (mw + ml)) * 100) : 0;
  const gp = player.gamesPlayed ?? 0;
  const avgGoals   = gp > 0 ? ((player.goals   ?? 0) / gp).toFixed(1) : '–';
  const avgAssists = gp > 0 ? ((player.assists ?? 0) / gp).toFixed(1) : '–';
  const avgSaves   = gp > 0 ? ((player.saves   ?? 0) / gp).toFixed(1) : '–';

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: 'spring', stiffness: 200, damping: 24 }}
      className="relative panel overflow-hidden p-8 sm:p-12"
    >
      {/* Background glow */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(60% 120% at 20% 50%, rgba(255,200,71,0.12), transparent 60%), radial-gradient(40% 80% at 80% 50%, rgba(245,130,32,0.08), transparent 60%)',
        }}
      />
      <div
        className="absolute display font-black select-none pointer-events-none text-rl-gold"
        style={{ fontSize: '20rem', lineHeight: 1, opacity: 0.04, top: '-20%', right: '-5%' }}
      >
        1
      </div>

      <div className="relative flex flex-col sm:flex-row items-center sm:items-center gap-8">
        {/* Badge */}
        <div className="flex-shrink-0 relative">
          <RankBadge mmr={player.mmr ?? 0} size="xl" showLabel={false} />
          {streak >= 3 && (
            <motion.div
              className="absolute -top-1 -right-1 bg-rl-orange text-rl-navyDeep text-[10px] font-black display px-2 py-0.5 rounded-full flex items-center gap-1 shadow-glow"
              animate={{ scale: [1, 1.08, 1] }}
              transition={{ duration: 1.4, repeat: Infinity }}
            >
              <Flame size={10} /> {streak}
            </motion.div>
          )}
        </div>

        {/* Identity */}
        <div className="flex-1 text-center sm:text-left">
          <div className="label flex items-center gap-1.5 justify-center sm:justify-start">
            <Crown size={12} className="text-rl-gold" /> Champion
          </div>
          <h2 className="display text-4xl sm:text-5xl font-black tracking-wide mt-1 text-white">
            {player.displayName}
          </h2>
          {player.username && (
            <div className="text-slate-400 text-sm mt-0.5">@{player.username}</div>
          )}
          <div className="text-base mt-2 font-semibold" style={{ color: r.tier.color }}>
            {r.fullName}
          </div>
          <div className="mt-3 hidden sm:block max-w-xs">
            <MmrBar mmr={player.mmr ?? 0} />
          </div>
        </div>

        {/* Stats */}
        <div className="flex flex-col gap-3 flex-shrink-0">
          <div className="grid grid-cols-3 gap-3">
            {[
              { label: 'MMR', value: Math.round(player.mmr ?? 0), highlight: true },
              { label: 'W/L', value: `${mw}–${ml}` },
              { label: 'Win Rate', value: `${winRate}%` },
            ].map(({ label, value, highlight }) => (
              <div key={label} className="glass-soft px-4 py-3 text-center rounded-xl">
                <div className="text-[10px] uppercase tracking-[0.2em] text-slate-500">{label}</div>
                <div className={`display text-2xl font-black tabular-nums mt-0.5 ${highlight ? 'neon-orange' : 'text-white'}`}>
                  {value}
                </div>
              </div>
            ))}
          </div>
          {gp > 0 && (
            <div className="grid grid-cols-3 gap-3">
              {[
                { label: 'Goals', value: avgGoals, color: 'text-rl-orange' },
                { label: 'Assists', value: avgAssists, color: 'text-slate-300' },
                { label: 'Saves', value: avgSaves, color: 'text-rl-blue' },
              ].map(({ label, value, color }) => (
                <div key={label} className="glass-soft px-4 py-2 text-center rounded-xl">
                  <div className="text-[10px] uppercase tracking-[0.2em] text-slate-500">{label}</div>
                  <div className={`display text-xl font-black tabular-nums mt-0.5 ${color}`}>{value}</div>
                  <div className="text-[9px] text-slate-600 mt-0.5">avg/game</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
}

/* ---------- Podium ----------------------------------------------------- */

function Podium({ top3 }) {
  const order = [top3[1], top3[0], top3[2]].filter(Boolean);
  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 items-end">
      {order.map((p) => {
        const place = p === top3[0] ? 1 : p === top3[1] ? 2 : 3;
        return <PodiumCard key={p.id} player={p} place={place} />;
      })}
    </div>
  );
}

function PodiumCard({ player, place }) {
  const r = rankFromMmr(player.mmr ?? 0);
  const isFirst = place === 1;
  const heightClass = isFirst ? 'sm:h-[460px]' : place === 2 ? 'sm:h-[400px]' : 'sm:h-[360px]';
  const placeColor = place === 1 ? 'text-rl-gold' : place === 2 ? 'text-slate-300' : 'text-amber-700';
  const placeBgGlow =
    place === 1
      ? 'radial-gradient(70% 100% at 50% 0%, rgba(255,200,71,0.18), transparent 60%)'
      : place === 2
      ? 'radial-gradient(70% 100% at 50% 0%, rgba(184,196,204,0.12), transparent 60%)'
      : 'radial-gradient(70% 100% at 50% 0%, rgba(164,90,42,0.14), transparent 60%)';
  const ribbon = place === 1 ? 'CHAMPION' : place === 2 ? 'RUNNER-UP' : 'THIRD PLACE';
  const streak = player.currentStreak ?? 0;

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: 'spring', stiffness: 220, damping: 24, delay: place * 0.05 }}
      className={`relative panel ${heightClass} p-5 sm:p-6 flex flex-col items-center text-center overflow-hidden`}
    >
      <div className="absolute inset-0 pointer-events-none" style={{ background: placeBgGlow }} />

      <div className={`absolute top-3 left-3 right-3 flex items-center justify-between text-[11px] tracking-[0.25em] font-bold uppercase ${placeColor}`}>
        <span className="display flex items-center gap-1.5">
          {isFirst && <Crown size={14} />}
          {ribbon}
        </span>
        <span className="text-slate-500 font-mono">#{place}</span>
      </div>

      <div
        className={`absolute display font-black select-none pointer-events-none ${placeColor}`}
        style={{ fontSize: isFirst ? '14rem' : '11rem', lineHeight: 1, opacity: 0.07, top: '20%' }}
      >
        {place}
      </div>

      <div className="relative mt-8 mb-3">
        <RankBadge mmr={player.mmr ?? 0} size={isFirst ? 'xl' : 'lg'} showLabel={false} />
        {streak >= 3 && (
          <motion.div
            className="absolute -top-1 -right-1 bg-rl-orange text-rl-navyDeep text-[10px] font-black display px-2 py-0.5 rounded-full flex items-center gap-1 shadow-glow"
            animate={{ scale: [1, 1.08, 1] }}
            transition={{ duration: 1.4, repeat: Infinity }}
          >
            <Flame size={10} /> {streak}
          </motion.div>
        )}
      </div>

      <div className="relative">
        <div className="display text-xl sm:text-2xl font-black tracking-wide">{player.displayName}</div>
        {player.username && (
          <div className="text-xs text-slate-500 mt-0.5">@{player.username}</div>
        )}
        <div className="text-sm mt-1" style={{ color: r.tier.color }}>{r.fullName}</div>
      </div>

      <div className="relative mt-auto w-full grid grid-cols-3 gap-2 pt-4">
        <PodiumStat label="MMR" value={Math.round(player.mmr ?? 0)} highlight={isFirst} />
        <PodiumStat label="Wins" value={player.matchWins ?? 0} />
        <PodiumStat label="Peak" value={Math.round(player.peakMmr ?? player.mmr ?? 0)} />
      </div>
    </motion.div>
  );
}

function PodiumStat({ label, value, highlight }) {
  return (
    <div className="glass-soft py-2 px-2">
      <div className="text-[9px] uppercase tracking-[0.18em] text-slate-500">{label}</div>
      <div className={`display text-lg font-black tabular-nums ${highlight ? 'neon-orange' : 'text-white'}`}>
        {value}
      </div>
    </div>
  );
}

/* ---------- Player row -------------------------------------------------- */

function PlayerRow({ player, rank }) {
  const r = rankFromMmr(player.mmr ?? 0);
  const mw = player.matchWins   ?? 0;
  const ml = player.matchLosses ?? 0;
  const winRate = mw + ml > 0 ? Math.round((mw / (mw + ml)) * 100) : 0;

  const gp = player.gamesPlayed ?? 0;
  const avgGoals   = gp > 0 ? (player.goals   ?? 0) / gp : null;
  const avgAssists = gp > 0 ? (player.assists ?? 0) / gp : null;
  const avgSaves   = gp > 0 ? (player.saves   ?? 0) / gp : null;
  const hasStats = avgGoals !== null && (player.goals || player.assists || player.saves);

  const streak = player.currentStreak ?? 0;
  const isHot  = streak > 0;
  const isCold = streak < 0;

  return (
    <motion.li
      layout
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -10 }}
      transition={{ type: 'spring', stiffness: 220, damping: 28 }}
      className="panel p-3 sm:p-4 flex items-center gap-3 sm:gap-4 hover:border-white/20 transition-colors"
    >
      <div className="w-10 sm:w-12 text-center">
        <div className={`display font-black text-2xl sm:text-3xl tabular-nums ${
          rank === 1 ? 'text-rl-gold neon-white' :
          rank === 2 ? 'text-slate-300' :
          rank === 3 ? 'text-amber-700' :
          'text-slate-600'
        }`}>
          {rank}
        </div>
      </div>

      <RankBadge mmr={player.mmr ?? 0} size="sm" showLabel={false} animate={false} />

      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="font-bold truncate text-base">{player.displayName}</span>
          {player.username && (
            <span className="text-[10px] text-slate-500">@{player.username}</span>
          )}
          {streak !== 0 && (
            <span className={`text-xs flex items-center gap-0.5 px-1.5 py-0.5 rounded font-bold ${
              isHot  ? 'bg-green-500/15 text-green-400' :
              isCold ? 'bg-red-500/15   text-red-400'   : ''
            }`}>
              {isHot  && <ChevronUp   size={12} />}
              {isCold && <ChevronDown size={12} />}
              {Math.abs(streak)}
              {streak >= 3 && <Flame size={11} className="ml-0.5" />}
            </span>
          )}
        </div>
        <div className="flex items-center gap-3 text-xs text-slate-400 mt-1">
          <span className="font-semibold" style={{ color: r.tier.color }}>{r.fullName}</span>
          <span className="text-slate-600">·</span>
          <span className="tabular-nums">{mw}W – {ml}L · {winRate}% WR</span>
        </div>
        {hasStats && (
          <div className="flex items-center gap-2 mt-1">
            <StatPill label="G" value={avgGoals} color="orange" />
            <StatPill label="A" value={avgAssists} color="slate" />
            <StatPill label="S" value={avgSaves} color="blue" />
            <span className="text-[10px] text-slate-700">avg/game</span>
          </div>
        )}
        <div className="mt-2 hidden sm:block">
          <MmrBar mmr={player.mmr ?? 0} />
        </div>
      </div>

      <div className="hidden sm:flex flex-col items-end gap-0.5 pr-1">
        <div className="flex items-center gap-1.5">
          {isHot  && <ChevronUp   size={16} className="text-green-400" />}
          {isCold && <ChevronDown size={16} className="text-red-400"   />}
          <span className="display text-2xl font-black tabular-nums">{Math.round(player.mmr ?? 0)}</span>
        </div>
        <div className="label flex items-center gap-1">
          <TrendingUp size={11} /> MMR
        </div>
      </div>
    </motion.li>
  );
}

/* ---------- States ----------------------------------------------------- */

function StatPill({ label, value, color }) {
  const colorClass =
    color === 'orange' ? 'text-rl-orange' :
    color === 'blue'   ? 'text-rl-blue'   :
                         'text-slate-300';
  return (
    <span className="flex items-center gap-0.5 text-[10px] font-bold">
      <span className="text-slate-600">{label}</span>
      <span className={`tabular-nums ${colorClass}`}>{value.toFixed(1)}</span>
    </span>
  );
}

function PodiumSkeleton() {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 items-end">
      <div className="panel sm:h-[400px] h-32 animate-pulse" />
      <div className="panel sm:h-[460px] h-32 animate-pulse" />
      <div className="panel sm:h-[360px] h-32 animate-pulse" />
    </div>
  );
}

function Empty() {
  return (
    <div className="panel py-16 px-6 text-center">
      <div className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-white/[0.06] border border-white/[0.10] flex items-center justify-center">
        <Trophy size={28} className="text-rl-orange" />
      </div>
      <div className="display text-3xl font-black neon-white">No players yet</div>
      <p className="text-slate-400 mt-2 max-w-md mx-auto">
        Add friends via the Friends page and they'll appear here once accepted.
      </p>
      <Link to="/friends" className="btn-primary mt-6 inline-flex">
        Go to Friends
      </Link>
    </div>
  );
}
