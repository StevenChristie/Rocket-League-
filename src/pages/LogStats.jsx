import { useState, useEffect, useMemo } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Check, ChevronLeft, SkipForward } from 'lucide-react';
import {
  db, doc, getDoc, getDocs, collection, query, where, orderBy,
  updateDoc, writeBatch, increment, serverTimestamp,
} from '../lib/firebase.js';

export default function LogStats() {
  const [searchParams] = useSearchParams();
  const sessionId = searchParams.get('session');
  const navigate  = useNavigate();

  const [loading,  setLoading]  = useState(true);
  const [saving,   setSaving]   = useState(false);
  const [saved,    setSaved]    = useState(false);
  const [error,    setError]    = useState('');

  const [session,    setSession]    = useState(null);
  const [matches,    setMatches]    = useState([]);
  const [playerById, setPlayerById] = useState({});
  // { [matchId]: { [uid]: { goals, assists, saves } } }
  const [stats, setStats] = useState({});

  // Warn if winner has fewer goals than loser (possible data entry mistake)
  const statsWarnings = useMemo(() => {
    if (!session) return [];
    const teamA = session.teamA || [];
    const teamB = session.teamB || [];
    const warnings = [];
    matches.forEach((match, i) => {
      const matchStats = stats[match.id];
      if (!matchStats) return;
      const aGoals = teamA.reduce((sum, uid) => sum + (matchStats[uid]?.goals ?? 0), 0);
      const bGoals = teamB.reduce((sum, uid) => sum + (matchStats[uid]?.goals ?? 0), 0);
      if (aGoals + bGoals === 0) return; // no goals entered — skip
      if (match.winner === 'A' && aGoals < bGoals) {
        warnings.push(`Game ${i + 1}: Team A won but has fewer recorded goals (${aGoals} vs ${bGoals})`);
      } else if (match.winner === 'B' && bGoals < aGoals) {
        warnings.push(`Game ${i + 1}: Team B won but has fewer recorded goals (${bGoals} vs ${aGoals})`);
      }
    });
    return warnings;
  }, [stats, matches, session]);

  useEffect(() => {
    if (!sessionId || !db) { setLoading(false); return; }
    loadData();
  }, [sessionId]);

  async function loadData() {
    try {
      const sessionSnap = await getDoc(doc(db, 'sessions', sessionId));
      if (!sessionSnap.exists()) { setLoading(false); return; }
      const sess = sessionSnap.data();
      setSession(sess);

      const matchSnap = await getDocs(
        query(
          collection(db, 'matches'),
          where('sessionId', '==', sessionId),
          orderBy('createdAt', 'asc'),
        ),
      );
      const matchDocs = matchSnap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .filter((m) => !m.isWarmup);
      setMatches(matchDocs);

      const allUids = [...new Set([...(sess.teamA || []), ...(sess.teamB || [])])];
      const playerSnaps = await Promise.all(allUids.map((uid) => getDoc(doc(db, 'players', uid))));
      const byId = {};
      playerSnaps.forEach((s, i) => { if (s.exists()) byId[allUids[i]] = s.data(); });
      setPlayerById(byId);

      // Pre-fill any existing stats
      const initial = {};
      matchDocs.forEach((m) => { if (m.playerStats) initial[m.id] = m.playerStats; });
      setStats(initial);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  function updateStat(matchId, uid, stat, value) {
    setStats((prev) => ({
      ...prev,
      [matchId]: {
        ...(prev[matchId] || {}),
        [uid]: {
          goals: 0, assists: 0, saves: 0,
          ...(prev[matchId]?.[uid] || {}),
          [stat]: Math.max(0, value),
        },
      },
    }));
  }

  async function save() {
    if (!db) return;
    setSaving(true);
    setError('');
    try {
      const batch = writeBatch(db);
      const playerTotals = {};

      Object.entries(stats).forEach(([matchId, matchStats]) => {
        batch.update(doc(db, 'matches', matchId), { playerStats: matchStats });
        Object.entries(matchStats).forEach(([uid, s]) => {
          if (!playerTotals[uid]) playerTotals[uid] = { goals: 0, assists: 0, saves: 0 };
          playerTotals[uid].goals   += s.goals   || 0;
          playerTotals[uid].assists += s.assists || 0;
          playerTotals[uid].saves   += s.saves   || 0;
        });
      });

      Object.entries(playerTotals).forEach(([uid, totals]) => {
        if (totals.goals || totals.assists || totals.saves) {
          batch.update(doc(db, 'players', uid), {
            goals:   increment(totals.goals),
            assists: increment(totals.assists),
            saves:   increment(totals.saves),
            updatedAt: serverTimestamp(),
          });
        }
      });

      await batch.commit();
      setSaved(true);
      setTimeout(() => navigate('/league'), 1400);
    } catch (err) {
      setError(err.message || 'Failed to save stats');
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-32">
        <div className="text-slate-500 animate-pulse text-sm">Loading match…</div>
      </div>
    );
  }

  if (!session || matches.length === 0) {
    return (
      <div className="max-w-xl mx-auto py-16 text-center space-y-4">
        <p className="text-slate-400">No match found.</p>
        <button onClick={() => navigate('/league')} className="btn-ghost">Back to League</button>
      </div>
    );
  }

  const teamA = session.teamA || [];
  const teamB = session.teamB || [];

  return (
    <div className="space-y-6 pb-24 md:pb-10 max-w-2xl mx-auto">

      {/* Header */}
      <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}>
        <button
          onClick={() => navigate('/league')}
          className="btn-ghost flex items-center gap-1 mb-5 text-sm -ml-1"
        >
          <ChevronLeft size={16} /> Back to League
        </button>

        <div className="label flex items-center gap-2 mb-2">
          <span className="text-rl-orange font-bold">
            {teamA.map((u) => playerById[u]?.displayName || '…').join(' & ')}
          </span>
          <span className="text-slate-600">vs</span>
          <span className="text-rl-blue font-bold">
            {teamB.map((u) => playerById[u]?.displayName || '…').join(' & ')}
          </span>
        </div>
        <h1 className="display-tight text-4xl sm:text-5xl font-black leading-none">
          <span className="neon-orange">MATCH</span>{' '}
          <span className="text-white">STATS</span>
        </h1>
        <p className="text-slate-500 mt-2 text-sm">
          Goals, assists &amp; saves per game — all optional.
        </p>
      </motion.div>

      {/* Game cards */}
      <div className="space-y-4">
        {matches.map((match, i) => (
          <GameCard
            key={match.id}
            gameNum={i + 1}
            match={match}
            teamA={teamA}
            teamB={teamB}
            playerById={playerById}
            matchStats={stats[match.id] || {}}
            onUpdate={(uid, stat, val) => updateStat(match.id, uid, stat, val)}
          />
        ))}
      </div>

      {/* Stats warning */}
      {statsWarnings.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-xl border border-amber-500/30 bg-amber-500/[0.06] px-4 py-3 space-y-1"
        >
          <div className="text-xs font-bold text-amber-400">⚠ Stats look unusual</div>
          {statsWarnings.map((w, i) => (
            <div key={i} className="text-xs text-amber-400/80">{w}</div>
          ))}
          <div className="text-[10px] text-slate-500 mt-1">
            Own goals can cause this — save anyway if it looks right.
          </div>
        </motion.div>
      )}

      {/* Actions */}
      <div className="flex items-center gap-3 pt-2">
        <button
          onClick={() => navigate('/league')}
          className="btn-ghost flex items-center gap-1.5 text-slate-500"
        >
          <SkipForward size={15} /> Skip
        </button>
        <motion.button
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          onClick={save}
          disabled={saving || saved}
          className="btn-primary flex-1 justify-center disabled:opacity-50"
        >
          <AnimatePresence mode="wait">
            {saved ? (
              <motion.span key="saved" initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} className="flex items-center gap-1.5">
                <Check size={15} /> Stats saved!
              </motion.span>
            ) : (
              <motion.span key="save" className="flex items-center gap-1.5">
                <Check size={15} /> {saving ? 'Saving…' : 'Save Stats'}
              </motion.span>
            )}
          </AnimatePresence>
        </motion.button>
      </div>

      {error && <p className="text-rl-orange text-sm text-center">{error}</p>}
    </div>
  );
}

/* ── Single game card ── */

function GameCard({ gameNum, match, teamA, teamB, playerById, matchStats, onUpdate }) {
  const isAWin = match.winner === 'A';
  const allPlayers = [
    ...teamA.map((uid) => ({ uid, team: 'A' })),
    ...teamB.map((uid) => ({ uid, team: 'B' })),
  ];

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: gameNum * 0.06 }}
      className="panel p-5"
    >
      {/* Game header */}
      <div className="flex items-center justify-between mb-4">
        <span className="display text-sm font-black tracking-[0.2em] uppercase text-white">
          Game {gameNum}
        </span>
        <div className="flex items-center gap-2">
          {match.scoreA != null && match.scoreB != null && (
            <span className="text-slate-500 text-xs tabular-nums font-mono">
              {match.scoreA} – {match.scoreB}
            </span>
          )}
          <span className={`text-xs font-black px-2 py-0.5 rounded-md tracking-wide ${
            isAWin
              ? 'bg-rl-orange/20 text-rl-orange border border-rl-orange/20'
              : 'bg-rl-blue/20 text-rl-blue border border-rl-blue/20'
          }`}>
            Team {match.winner}
          </span>
        </div>
      </div>

      {/* Column labels */}
      <div className="flex items-center mb-3">
        <div className="flex-1" />
        <div className="grid grid-cols-3 gap-2 w-48 text-center">
          {['Goals', 'Assists', 'Saves'].map((h) => (
            <span key={h} className="text-[10px] text-slate-600 uppercase tracking-wider font-bold">{h}</span>
          ))}
        </div>
      </div>

      {/* Player rows */}
      <div className="space-y-2.5">
        {allPlayers.map(({ uid, team }) => {
          const name = playerById[uid]?.displayName || '…';
          const s    = matchStats[uid] || {};
          const isA  = team === 'A';

          return (
            <div key={uid} className="flex items-center gap-3">
              <span className={`text-[9px] font-black w-3 flex-shrink-0 ${isA ? 'text-rl-orange' : 'text-rl-blue'}`}>
                {team}
              </span>
              <span className="text-sm font-semibold text-slate-200 flex-1 truncate min-w-0">{name}</span>
              <div className="grid grid-cols-3 gap-2 w-48">
                <StatStepper value={s.goals   ?? 0} onChange={(v) => onUpdate(uid, 'goals',   v)} color={isA ? 'orange' : 'blue'} />
                <StatStepper value={s.assists ?? 0} onChange={(v) => onUpdate(uid, 'assists', v)} color={isA ? 'orange' : 'blue'} />
                <StatStepper value={s.saves   ?? 0} onChange={(v) => onUpdate(uid, 'saves',   v)} color={isA ? 'orange' : 'blue'} />
              </div>
            </div>
          );
        })}
      </div>
    </motion.div>
  );
}

/* ── Stepper control ── */

function StatStepper({ value, onChange, color }) {
  const accent = color === 'orange' ? 'text-rl-orange' : 'text-rl-blue';
  const btnCls = 'w-6 h-8 flex items-center justify-center bg-black/40 border border-white/[0.08] text-slate-500 hover:text-white hover:bg-white/10 transition-colors text-sm leading-none';

  return (
    <div className="flex items-center">
      <button type="button" onClick={() => onChange(Math.max(0, value - 1))} className={`${btnCls} rounded-l`}>−</button>
      <div className="flex-1 h-8 bg-black/30 border-y border-white/[0.06] flex items-center justify-center min-w-[20px]">
        <span className={`text-sm font-black tabular-nums ${value > 0 ? accent : 'text-slate-600'}`}>{value}</span>
      </div>
      <button type="button" onClick={() => onChange(value + 1)} className={`${btnCls} rounded-r`}>+</button>
    </div>
  );
}
