import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ChevronLeft, Flame, Crown, Zap } from 'lucide-react';
import { db, doc, getDoc } from '../lib/firebase.js';
import RankBadge from '../components/RankBadge.jsx';
import MmrBar from '../components/MmrBar.jsx';
import { rankFromMmr } from '../lib/ranks.js';

/* ── Count-up animation ── */
function CountUp({ to, delay = 0, suffix = '' }) {
  const [val, setVal] = useState(0);
  useEffect(() => {
    if (!to) return;
    let raf;
    const timer = setTimeout(() => {
      const start = Date.now();
      const dur = 1100;
      const tick = () => {
        const p = Math.min((Date.now() - start) / dur, 1);
        const eased = 1 - Math.pow(1 - p, 3);
        setVal(Math.round(eased * to));
        if (p < 1) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    }, delay);
    return () => { clearTimeout(timer); cancelAnimationFrame(raf); };
  }, [to, delay]);
  return <>{val}{suffix}</>;
}

/* ── Animated stat card ── */
function StatCard({ label, value, cls = 'text-white', index = 0, countUp = false, suffix = '' }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.15 + index * 0.06, type: 'spring', stiffness: 260, damping: 24 }}
      className="glass-soft p-4 rounded-2xl text-center"
    >
      <div className="text-[9px] uppercase tracking-[0.22em] text-slate-500 font-bold">{label}</div>
      <div className={`display text-2xl font-black tabular-nums mt-1 ${cls}`}>
        {countUp && typeof value === 'number'
          ? <CountUp to={value} delay={200 + index * 60} suffix={suffix} />
          : value}
      </div>
    </motion.div>
  );
}

export default function PlayerProfile() {
  const { uid } = useParams();
  const navigate = useNavigate();
  const [player, setPlayer] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!uid || !db) { setLoading(false); return; }
    getDoc(doc(db, 'players', uid))
      .then((snap) => {
        if (!snap.exists()) { setError('Player not found'); return; }
        setPlayer({ id: snap.id, ...snap.data() });
      })
      .catch((e) => setError(e.message || 'Failed to load'))
      .finally(() => setLoading(false));
  }, [uid]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-40 text-slate-500 animate-pulse text-sm">
        Loading…
      </div>
    );
  }

  if (error || !player) {
    return (
      <div className="max-w-xl mx-auto py-20 text-center space-y-4">
        <p className="text-slate-400">{error || 'Player not found'}</p>
        <button onClick={() => navigate(-1)} className="btn-ghost">Go back</button>
      </div>
    );
  }

  const r         = rankFromMmr(player.mmr ?? 0);
  const gp        = player.gamesPlayed ?? 0;
  const mw        = player.matchWins ?? 0;
  const ml        = player.matchLosses ?? 0;
  const gw        = player.wins ?? 0;
  const winRate   = mw + ml > 0 ? Math.round((mw / (mw + ml)) * 100) : 0;
  const streak    = player.currentStreak ?? 0;
  const bestStreak = player.bestStreak ?? 0;
  const isHot     = streak >= 3;
  const avgGoals   = gp > 0 ? ((player.goals   ?? 0) / gp).toFixed(1) : '—';
  const avgAssists = gp > 0 ? ((player.assists ?? 0) / gp).toFixed(1) : '—';
  const avgSaves   = gp > 0 ? ((player.saves   ?? 0) / gp).toFixed(1) : '—';

  return (
    <div className="pb-24 md:pb-10 max-w-5xl mx-auto space-y-5">

      {/* Back */}
      <motion.button
        initial={{ opacity: 0, x: -8 }}
        animate={{ opacity: 1, x: 0 }}
        onClick={() => navigate(-1)}
        className="btn-ghost flex items-center gap-1 text-sm -ml-1"
      >
        <ChevronLeft size={16} /> Back
      </motion.button>

      {/* ── Hero card ── */}
      <motion.div
        initial={{ opacity: 0, scale: 0.97 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ type: 'spring', stiffness: 220, damping: 26 }}
        className="relative panel overflow-hidden p-8 sm:p-10"
      >
        {/* Animated background gradient */}
        <motion.div
          className="absolute inset-0 pointer-events-none"
          animate={{
            background: [
              'radial-gradient(70% 140% at 15% 50%, rgba(245,130,32,0.11) 0%, transparent 55%)',
              'radial-gradient(70% 140% at 25% 60%, rgba(245,130,32,0.16) 0%, transparent 55%)',
              'radial-gradient(70% 140% at 15% 50%, rgba(245,130,32,0.11) 0%, transparent 55%)',
            ],
          }}
          transition={{ duration: 5, repeat: Infinity, ease: 'easeInOut' }}
        />

        {/* Faint giant rank number watermark */}
        <div
          className="absolute display font-black select-none pointer-events-none text-rl-orange"
          style={{ fontSize: '22rem', lineHeight: 1, opacity: 0.03, right: '-2%', top: '-10%' }}
        >
          {Math.round(player.mmr ?? 0)}
        </div>

        <div className="relative flex flex-col sm:flex-row items-center sm:items-start gap-8">

          {/* Badge + glow ring */}
          <div className="relative flex-shrink-0">
            {/* Outer glow pulse */}
            <motion.div
              className="absolute -inset-3 rounded-full"
              animate={{
                boxShadow: [
                  '0 0 0px 0px rgba(245,130,32,0)',
                  '0 0 30px 8px rgba(245,130,32,0.25)',
                  '0 0 0px 0px rgba(245,130,32,0)',
                ],
              }}
              transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
            />
            <RankBadge mmr={player.mmr ?? 0} size="xl" showLabel={false} />

            {/* Streak fire badge */}
            {isHot && (
              <motion.div
                className="absolute -top-2 -right-2 bg-rl-orange text-rl-navyDeep text-[10px] font-black px-2 py-0.5 rounded-full flex items-center gap-1 shadow-glow"
                animate={{ scale: [1, 1.18, 1], y: [0, -3, 0] }}
                transition={{ duration: 0.85, repeat: Infinity, ease: 'easeInOut' }}
              >
                <Flame size={10} /> {streak}
              </motion.div>
            )}
          </div>

          {/* Identity */}
          <div className="flex-1 min-w-0 text-center sm:text-left">
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1 }}
              className="label flex items-center gap-1.5 justify-center sm:justify-start"
            >
              <Crown size={11} className="text-rl-gold" /> Player Profile
            </motion.div>

            <motion.h1
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.14, type: 'spring', stiffness: 200, damping: 22 }}
              className="display text-4xl sm:text-5xl font-black mt-1 leading-none"
            >
              {player.displayName}
            </motion.h1>

            {player.username && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.2 }}
                className="text-slate-500 text-sm mt-1"
              >
                @{player.username}
              </motion.div>
            )}

            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.22 }}
              className="text-base font-semibold mt-2"
              style={{ color: r.tier.color }}
            >
              {r.fullName}
            </motion.div>

            <motion.div
              initial={{ opacity: 0, scaleX: 0 }}
              animate={{ opacity: 1, scaleX: 1 }}
              transition={{ delay: 0.3, duration: 0.6, ease: 'easeOut' }}
              style={{ transformOrigin: 'left' }}
              className="mt-3 max-w-sm"
            >
              <MmrBar mmr={player.mmr ?? 0} />
            </motion.div>
          </div>

          {/* Big MMR */}
          <motion.div
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.18, type: 'spring', stiffness: 200, damping: 20 }}
            className="flex-shrink-0 text-center"
          >
            <div className="text-[10px] uppercase tracking-[0.25em] text-slate-500 font-bold">MMR</div>
            <div className="display text-6xl sm:text-7xl font-black neon-orange tabular-nums leading-none mt-1">
              <CountUp to={Math.round(player.mmr ?? 0)} delay={300} />
            </div>
            {isHot && (
              <motion.div
                className="flex items-center justify-center gap-1 text-rl-orange text-xs font-bold mt-2"
                animate={{ opacity: [0.7, 1, 0.7] }}
                transition={{ duration: 1.2, repeat: Infinity }}
              >
                <Zap size={12} /> On fire
              </motion.div>
            )}
          </motion.div>
        </div>
      </motion.div>

      {/* ── Primary stats ── */}
      <div className="grid grid-cols-3 sm:grid-cols-6 gap-3">
        <StatCard label="MMR"     value={Math.round(player.mmr ?? 0)} cls="neon-orange"    index={0} countUp />
        <StatCard label="Peak"    value={Math.round(player.peakMmr ?? player.mmr ?? 0)}    index={1} countUp />
        <StatCard label="Win%"    value={winRate}   suffix="%" cls="text-white"            index={2} countUp />
        <StatCard label="Goals"   value={avgGoals}  cls="text-rl-orange"                   index={3} />
        <StatCard label="Assists" value={avgAssists}                                        index={4} />
        <StatCard label="Saves"   value={avgSaves}  cls="text-rl-blue"                     index={5} />
      </div>

      {/* ── Record row ── */}
      <div className="grid grid-cols-4 gap-3">
        <StatCard label="Match W"    value={mw}          cls="text-green-400" index={6}  countUp />
        <StatCard label="Match L"    value={ml}          cls="text-red-400"   index={7}  countUp />
        <StatCard label="Game W"     value={gw}                               index={8}  countUp />
        <StatCard label="Best Streak" value={bestStreak} cls="text-rl-orange" index={9}  countUp />
      </div>

      {/* ── Totals (only if they have games logged) ── */}
      {gp > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.5 }}
          className="grid grid-cols-3 gap-3"
        >
          {[
            { label: 'Total Goals',   value: player.goals   ?? 0, cls: 'text-rl-orange' },
            { label: 'Total Assists', value: player.assists ?? 0, cls: 'text-slate-300'  },
            { label: 'Total Saves',   value: player.saves   ?? 0, cls: 'text-rl-blue'   },
          ].map(({ label, value, cls }, i) => (
            <motion.div
              key={label}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.55 + i * 0.07, type: 'spring', stiffness: 240, damping: 24 }}
              className="glass-soft p-4 rounded-2xl text-center"
            >
              <div className="text-[9px] uppercase tracking-[0.22em] text-slate-500 font-bold">{label}</div>
              <div className={`display text-3xl font-black tabular-nums mt-1 ${cls}`}>
                <CountUp to={value} delay={700 + i * 80} />
              </div>
              <div className="text-[9px] text-slate-600 mt-1">{gp} games</div>
            </motion.div>
          ))}
        </motion.div>
      )}

    </div>
  );
}
