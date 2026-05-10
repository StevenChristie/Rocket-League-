import { useState, useEffect, useMemo, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Check, Sparkles, X, ChevronRight, ChevronLeft, Plus, Minus } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { createSession, recordMatch, closeSession } from '../lib/sessions.js';
import { detectRankChange } from '../lib/ranks.js';
import RankBadge from './RankBadge.jsx';

const SLOTS = [
  { key: 'g1', label: 'Game 1', optional: false },
  { key: 'g2', label: 'Game 2', optional: false },
  { key: 'g3', label: 'Game 3', optional: false },
  { key: 'g4', label: 'Game 4', optional: true  },
  { key: 'g5', label: 'Game 5', optional: true  },
];

export default function LogMatchModal({ league, playerById, onClose, onDone }) {
  const { user } = useAuth();
  const [step, setStep] = useState(0);
  const [dir, setDir] = useState(1);
  const [results, setResults] = useState({});
  const [scores, setScores] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [matchSummary, setMatchSummary] = useState(null);
  const [showRankModal, setShowRankModal] = useState(false);
  const [advancing, setAdvancing] = useState(false);
  const [savedSessionId, setSavedSessionId] = useState(null);

  const teamA = league.teamA || [];
  const teamB = league.teamB || [];
  const aNames = teamA.map((id) => playerById[id]?.displayName || '…').join(' & ');
  const bNames = teamB.map((id) => playerById[id]?.displayName || '…').join(' & ');

  const slot = SLOTS[step];
  const result = results[slot.key];

  const aWins = SLOTS.filter((s) => results[s.key]?.winner === 'A').length;
  const bWins = SLOTS.filter((s) => results[s.key]?.winner === 'B').length;
  const matchDecided = aWins >= 3 || bWins >= 3;
  const canSave = aWins + bWins > 0;

  // Find the next step index, skipping decided-optional slots
  function nextStep(fromStep, newResults, newDecided) {
    let next = fromStep + 1;
    while (
      next < SLOTS.length &&
      SLOTS[next].optional &&
      newDecided &&
      !newResults[SLOTS[next].key]
    ) {
      next++;
    }
    return next < SLOTS.length ? next : null;
  }

  function goBack() {
    setDir(-1);
    setStep((s) => Math.max(0, s - 1));
  }

  function skipStep() {
    const next = nextStep(step, results, matchDecided);
    if (next !== null) { setDir(1); setStep(next); }
  }

  function pickWinner(winner) {
    const newResults = {
      ...results,
      [slot.key]: {
        winner,
        scoreA: scores[slot.key]?.scoreA ?? null,
        scoreB: scores[slot.key]?.scoreB ?? null,
      },
    };
    setResults(newResults);

    // Compute decided with new results so skip logic is accurate
    const newAW = SLOTS.filter((s) => newResults[s.key]?.winner === 'A').length;
    const newBW = SLOTS.filter((s) => newResults[s.key]?.winner === 'B').length;
    const newDecided = newAW >= 3 || newBW >= 3;

    const next = nextStep(step, newResults, newDecided);
    if (next !== null) {
      setAdvancing(true);
      setTimeout(() => { setAdvancing(false); setDir(1); setStep(next); }, 420);
    }
  }

  function clearPick() {
    setResults((r) => { const n = { ...r }; delete n[slot.key]; return n; });
  }

  function updateScore(team, val) {
    const num = (val === '' || val === null || val === undefined) ? null : Number(val);
    setScores((s) => ({
      ...s,
      [slot.key]: { ...(s[slot.key] || {}), [`score${team}`]: num },
    }));
    if (result) {
      setResults((r) => ({
        ...r,
        [slot.key]: { ...r[slot.key], [`score${team}`]: num },
      }));
    }
  }

  async function submit() {
    if (!canSave) return;
    setSubmitting(true);
    setError('');

    const allPlayers = [...teamA, ...teamB];
    const preMmr = {};
    allPlayers.forEach((uid) => { preMmr[uid] = playerById[uid]?.mmr ?? 0; });

    try {
      const sessionId = await createSession({
        createdBy: user.uid,
        leagueId: league.leagueId || null,
        teamA,
        teamB,
      });

      let teamAGameWins = 0;
      let teamBGameWins = 0;
      const playerDeltas = {};

      for (const s of SLOTS) {
        const r = results[s.key];
        if (!r) continue;
        const res = await recordMatch({
          sessionId, teamA, teamB,
          winner: r.winner,
          scoreA: r.scoreA,
          scoreB: r.scoreB,
          isWarmup: false,
          loggedBy: user.uid,
        });
        if (r.winner === 'A') teamAGameWins++;
        else teamBGameWins++;
        if (res?.mmrDelta) {
          const winners = r.winner === 'A' ? teamA : teamB;
          const losers  = r.winner === 'A' ? teamB : teamA;
          for (const uid of winners) playerDeltas[uid] = (playerDeltas[uid] || 0) + res.mmrDelta;
          for (const uid of losers)  playerDeltas[uid] = (playerDeltas[uid] || 0) - res.mmrDelta;
        }
      }

      await closeSession({ sessionId, teamA, teamB, teamAGameWins, teamBGameWins });

      const players = allPlayers.map((uid) => {
        const delta  = playerDeltas[uid] || 0;
        const oldMmr = preMmr[uid];
        const newMmr = Math.max(0, oldMmr + delta);
        return {
          uid,
          name: playerById[uid]?.displayName || '…',
          delta, oldMmr, newMmr,
          rankChange: detectRankChange(oldMmr, newMmr),
          team: teamA.includes(uid) ? 'A' : 'B',
        };
      });

      setSavedSessionId(sessionId);
      setMatchSummary(players);
    } catch (err) {
      setError(err.message || 'Failed to save');
    } finally {
      setSubmitting(false);
    }
  }

  function handleDone() {
    const hasRankChanges = (matchSummary || []).some((p) => p.rankChange?.changed);
    if (hasRankChanges) setShowRankModal(true);
    else onDone?.(savedSessionId);
  }

  const slideVariants = {
    enter:  (d) => ({ x: d * 40, opacity: 0 }),
    center: { x: 0, opacity: 1 },
    exit:   (d) => ({ x: -d * 40, opacity: 0 }),
  };

  return (
    <>
      <motion.div
        className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-black/75 backdrop-blur-md"
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        onClick={matchSummary ? undefined : onClose}
      >
        <motion.div
          className="relative w-full sm:max-w-lg glass rounded-t-2xl sm:rounded-2xl flex flex-col overflow-hidden"
          style={{ height: 'min(580px, 93vh)' }}
          initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }}
          transition={{ type: 'spring', stiffness: 300, damping: 30 }}
          onClick={(e) => e.stopPropagation()}
        >
          <AnimatePresence mode="wait">
            {matchSummary ? (
              <motion.div key="results" className="flex flex-col flex-1 min-h-0"
                initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
                <ResultsView players={matchSummary} teamA={teamA} teamB={teamB} onDone={handleDone} />
              </motion.div>
            ) : (
              <motion.div key="wizard" className="flex flex-col flex-1 min-h-0" exit={{ opacity: 0 }}>

                {/* ── Header ── */}
                <div className="px-5 py-4 border-b border-white/[0.06] flex items-center justify-between flex-shrink-0">
                  <div>
                    <h2 className="display text-xl font-black tracking-wide">Log a Match</h2>
                    <div className="flex items-center gap-2 text-xs mt-0.5">
                      <span className="text-rl-orange font-semibold">{aNames}</span>
                      <span className="text-slate-500 font-bold">vs</span>
                      <span className="text-rl-blue font-semibold">{bNames}</span>
                    </div>
                  </div>
                  <button onClick={onClose} className="btn-ghost p-2 rounded-lg"><X size={18} /></button>
                </div>

                {/* ── Progress bar + step label ── */}
                <div className="px-5 pt-4 pb-3 flex-shrink-0">
                  <div className="flex items-center justify-between mb-3">
                    {/* Pill dots */}
                    <div className="flex items-center gap-1.5">
                      {SLOTS.map((s, i) => {
                        const r = results[s.key];
                        const isActive = i === step;
                        const isWin = r?.winner === 'A';
                        return (
                          <motion.div
                            key={s.key}
                            animate={{ width: isActive ? 24 : 10 }}
                            transition={{ type: 'spring', stiffness: 300, damping: 28 }}
                            className={`h-2 rounded-full ${
                              isActive  ? 'bg-white' :
                              r != null ? (isWin ? 'bg-rl-orange' : 'bg-rl-blue') :
                              'bg-white/15'
                            }`}
                          />
                        );
                      })}
                    </div>

                    {/* Series score */}
                    {(aWins > 0 || bWins > 0) && (
                      <motion.span
                        key={`${aWins}-${bWins}`}
                        initial={{ scale: 1.3, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        className={`display text-lg font-black tabular-nums ${matchDecided ? 'text-rl-orange' : 'text-slate-300'}`}
                      >
                        <span className="text-rl-orange">{aWins}</span>
                        <span className="text-slate-600 mx-1">–</span>
                        <span className="text-rl-blue">{bWins}</span>
                        {matchDecided && <span className="text-xs font-normal text-slate-500 ml-2">final</span>}
                      </motion.span>
                    )}
                  </div>

                  {/* Game breadcrumb history */}
                  {SLOTS.some((s) => results[s.key]) && (
                    <div className="flex items-center gap-1 mb-2.5">
                      {SLOTS.map((s) => {
                        const r = results[s.key];
                        if (!r) return null;
                        return (
                          <motion.div
                            key={s.key}
                            initial={{ scale: 0, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            className={`text-[9px] font-black px-1.5 py-0.5 rounded-md tracking-wider ${
                              r.winner === 'A'
                                ? 'bg-rl-orange/20 text-rl-orange border border-rl-orange/20'
                                : 'bg-rl-blue/20 text-rl-blue border border-rl-blue/20'
                            }`}
                          >
                            {r.winner}
                          </motion.div>
                        );
                      })}
                    </div>
                  )}

                  {/* Slot label */}
                  <div className="flex items-center gap-2">
                    <span className="display text-sm font-black tracking-[0.2em] uppercase text-white">
                      {slot.label}
                    </span>
                    {slot.optional && (
                      <span className="text-[9px] uppercase tracking-widest px-1.5 py-0.5 rounded bg-white/5 text-slate-500 border border-white/5 font-bold">Optional</span>
                    )}
                  </div>
                </div>

                {/* ── Team buttons + player stats ── */}
                <div className="flex-1 px-5 pb-2 min-h-0 overflow-hidden flex flex-col gap-2">
                  {/* Team buttons — shrink when stats grid is visible */}
                  <div
                    className="relative overflow-hidden transition-all duration-300 ease-in-out"
                    style={result
                      ? { height: '112px', flexShrink: 0 }
                      : { flex: '1 1 0', minHeight: 0 }}
                  >
                    <AnimatePresence mode="wait" custom={dir}>
                      <motion.div
                        key={step}
                        custom={dir}
                        variants={slideVariants}
                        initial="enter"
                        animate="center"
                        exit="exit"
                        transition={{ duration: 0.18, ease: 'easeInOut' }}
                        className="flex gap-3 h-full relative"
                      >
                        <TeamButton
                          color="orange" label="Team A" names={aNames}
                          won={result?.winner === 'A'} lost={result?.winner === 'B'}
                          advancing={advancing && result?.winner === 'A'}
                          compact={!!result}
                          onClick={() => result?.winner === 'A' ? clearPick() : pickWinner('A')}
                        />
                        {/* VS badge */}
                        <div className="absolute inset-y-0 left-1/2 -translate-x-1/2 flex items-center justify-center z-10 pointer-events-none">
                          <div className="w-7 h-7 rounded-full flex items-center justify-center"
                            style={{ background: '#0a1628', border: '1px solid rgba(255,255,255,0.08)' }}>
                            <span className="text-[9px] font-black tracking-widest text-slate-500">VS</span>
                          </div>
                        </div>
                        <TeamButton
                          color="blue" label="Team B" names={bNames}
                          won={result?.winner === 'B'} lost={result?.winner === 'A'}
                          advancing={advancing && result?.winner === 'B'}
                          compact={!!result}
                          onClick={() => result?.winner === 'B' ? clearPick() : pickWinner('B')}
                        />
                      </motion.div>
                    </AnimatePresence>
                  </div>

                  {/* Player stats grid — appears after winner picked */}
                  <AnimatePresence>
                    {result && (
                      <motion.div
                        key="player-stats"
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: 4 }}
                        transition={{ duration: 0.2 }}
                        className="flex-1 min-h-0 overflow-y-auto"
                      >
                        <PlayerStatsGrid
                          teamA={teamA}
                          teamB={teamB}
                          playerById={playerById}
                          stats={playerStats[slot.key] || {}}
                          onUpdate={(uid, stat, val) => updatePlayerStat(uid, stat, val)}
                        />
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                {/* ── Score steppers ── */}
                <div className="px-5 pb-3 flex items-center gap-2 flex-shrink-0">
                  <span className="text-[11px] text-slate-600 uppercase tracking-widest font-bold mr-1">Score</span>
                  <ScoreStepper
                    color="orange"
                    label="A"
                    value={scores[slot.key]?.scoreA ?? null}
                    onChange={(v) => updateScore('A', v)}
                  />
                  <span className="text-slate-600 font-bold text-sm">–</span>
                  <ScoreStepper
                    color="blue"
                    label="B"
                    value={scores[slot.key]?.scoreB ?? null}
                    onChange={(v) => updateScore('B', v)}
                  />
                  <span className="text-[11px] text-slate-600 ml-1">optional</span>
                </div>

                {/* ── Actions ── */}
                <div className="px-5 py-4 border-t border-white/[0.06] flex items-center justify-between gap-2 flex-shrink-0">
                  <div className="flex gap-2">
                    {step > 0 && (
                      <button onClick={goBack} className="btn-ghost text-sm flex items-center gap-1">
                        <ChevronLeft size={15} /> Back
                      </button>
                    )}
                    {slot.optional && !result && (
                      <button onClick={skipStep} className="btn-ghost text-sm text-slate-500">
                        Skip
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    {error && <p className="text-rl-orange text-xs">{error}</p>}
                    {canSave && (
                      <button
                        onClick={submit}
                        disabled={submitting}
                        className="btn-primary disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        {submitting ? 'Saving…' : <><Check size={15} /> Save match</>}
                      </button>
                    )}
                  </div>
                </div>

              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      </motion.div>

      {/* Full-screen rank change overlay */}
      <AnimatePresence>
        {showRankModal && (
          <RankUpModal
            changes={(matchSummary || []).filter((p) => p.rankChange?.changed)}
            onClose={() => onDone?.(savedSessionId)}
          />
        )}
      </AnimatePresence>
    </>
  );
}

/* ── Large team pick button ── */

function TeamButton({ color, label, names, won, lost, advancing, compact, onClick }) {
  const isOrange = color === 'orange';
  const wonShell  = isOrange ? 'border-rl-orange/50' : 'border-rl-blue/50';
  const wonText   = isOrange ? 'text-rl-orange' : 'text-rl-blue';
  const fillColor = isOrange ? 'bg-rl-orange' : 'bg-rl-blue';
  const glow      = isOrange
    ? 'radial-gradient(70% 80% at 50% 35%, rgba(245,130,32,0.28), transparent)'
    : 'radial-gradient(70% 80% at 50% 35%, rgba(0,191,255,0.22), transparent)';

  return (
    <motion.button
      type="button"
      onClick={onClick}
      whileTap={{ scale: 0.97 }}
      className={`relative flex-1 rounded-2xl border transition-all overflow-hidden flex flex-col items-center justify-center ${
        compact ? 'gap-0.5' : 'gap-2'
      } ${
        won  ? `${wonShell} bg-white/[0.06]` :
        lost ? 'border-white/5 bg-white/[0.02] opacity-30 grayscale' :
               'border-white/10 bg-white/[0.04] hover:bg-white/[0.07] hover:border-white/20'
      }`}
    >
      {won && (
        <div className="absolute inset-0 pointer-events-none" style={{ background: glow }} />
      )}

      <div className="relative text-center px-3 py-1.5">
        <div className={`display font-black tracking-[0.3em] uppercase ${compact ? 'text-[9px] mb-0.5' : 'text-[10px] mb-2'} ${won ? wonText : 'text-slate-600'}`}>
          {label}
        </div>
        <div className={`font-black leading-tight ${compact ? 'text-sm' : 'text-xl sm:text-2xl'} ${won ? 'text-white' : 'text-slate-400'}`}>
          {names.split(' & ').map((n, i, arr) => (
            <span key={i}>{n}{i < arr.length - 1 ? <span className="text-slate-600 font-normal"> & </span> : ''}</span>
          ))}
        </div>

        <AnimatePresence>
          {won && (
            <motion.div
              initial={{ opacity: 0, y: 6, scale: 0.8 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0 }}
              className={`flex items-center justify-center gap-1 ${wonText} ${compact ? 'mt-1' : 'mt-3'}`}
            >
              <Sparkles size={compact ? 10 : 13} />
              <span className={`font-black ${compact ? 'text-xs' : 'text-sm'}`}>Winner</span>
            </motion.div>
          )}
          {!won && !lost && !compact && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="text-[11px] text-slate-500 mt-3"
            >
              Tap to pick
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Auto-advance fill bar */}
      {advancing && (
        <motion.div
          className={`absolute bottom-0 left-0 h-[3px] ${fillColor}`}
          initial={{ width: '0%' }}
          animate={{ width: '100%' }}
          transition={{ duration: 0.4, ease: 'linear' }}
        />
      )}
    </motion.button>
  );
}

/* ── Score stepper (replaces text input) ── */

function ScoreStepper({ color, label, value, onChange }) {
  const isOrange = color === 'orange';
  const accentText  = isOrange ? 'text-rl-orange' : 'text-rl-blue';
  const accentRing  = isOrange ? 'focus:ring-rl-orange/40' : 'focus:ring-rl-blue/40';
  const accentBorder = isOrange ? 'border-rl-orange/30' : 'border-rl-blue/30';

  function decrement() {
    if (value === null || value === 0) { onChange(null); return; }
    onChange(value - 1);
  }
  function increment() {
    onChange((value ?? 0) + 1);
  }

  return (
    <div className="flex items-center gap-0.5">
      <span className={`text-[9px] font-black tracking-widest uppercase mr-0.5 ${accentText}`}>{label}</span>
      <button
        type="button"
        onClick={decrement}
        className="w-6 h-7 rounded-l-lg bg-black/30 border border-white/10 flex items-center justify-center text-slate-500 hover:text-white hover:bg-white/10 transition-colors"
      >
        <Minus size={10} />
      </button>
      <div className={`w-9 h-7 bg-black/30 border-y ${accentBorder} flex items-center justify-center`}>
        <span className={`font-black text-sm tabular-nums ${value !== null ? accentText : 'text-slate-600'}`}>
          {value ?? '–'}
        </span>
      </div>
      <button
        type="button"
        onClick={increment}
        className="w-6 h-7 rounded-r-lg bg-black/30 border border-white/10 flex items-center justify-center text-slate-500 hover:text-white hover:bg-white/10 transition-colors"
      >
        <Plus size={10} />
      </button>
    </div>
  );
}

/* ── Per-player stat grid (Goals / Assists / Saves) ── */

function PlayerStatsGrid({ teamA, teamB, playerById, stats, onUpdate }) {
  const allPlayers = [
    ...teamA.map((uid) => ({ uid, team: 'A' })),
    ...teamB.map((uid) => ({ uid, team: 'B' })),
  ];

  return (
    <div className="pb-1">
      <div className="flex items-center gap-2 mb-2.5">
        <span className="text-[9px] text-slate-500 uppercase tracking-widest font-bold">Player Stats</span>
        <span className="text-[9px] text-slate-700 font-bold">· optional</span>
        <div className="flex items-center gap-2 ml-auto text-[9px] text-slate-600 uppercase tracking-wider font-bold">
          <span className="w-12 text-center">Goals</span>
          <span className="w-12 text-center">Assists</span>
          <span className="w-12 text-center">Saves</span>
        </div>
      </div>

      <div className="space-y-2">
        {allPlayers.map(({ uid, team }, i) => {
          const name = playerById[uid]?.displayName || '…';
          const s = stats[uid] || {};
          const isA = team === 'A';
          const accentText = isA ? 'text-rl-orange' : 'text-rl-blue';

          return (
            <motion.div
              key={uid}
              initial={{ opacity: 0, x: -6 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: i * 0.05 }}
              className="flex items-center gap-2"
            >
              <span className={`text-[9px] font-black w-3 flex-shrink-0 ${accentText}`}>{team}</span>
              <span className="text-xs font-semibold text-slate-300 flex-1 truncate min-w-0">{name}</span>
              <div className="flex items-center gap-1.5">
                <MiniStepper value={s.goals ?? 0}   onChange={(v) => onUpdate(uid, 'goals',   v)} color={isA ? 'orange' : 'blue'} />
                <MiniStepper value={s.assists ?? 0} onChange={(v) => onUpdate(uid, 'assists', v)} color={isA ? 'orange' : 'blue'} />
                <MiniStepper value={s.saves ?? 0}   onChange={(v) => onUpdate(uid, 'saves',   v)} color={isA ? 'orange' : 'blue'} />
              </div>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}

function MiniStepper({ value, onChange, color }) {
  const isOrange = color === 'orange';
  const accentText = isOrange ? 'text-rl-orange' : 'text-rl-blue';

  return (
    <div className="flex items-center w-12">
      <button
        type="button"
        onClick={() => onChange(Math.max(0, value - 1))}
        className="w-5 h-6 rounded-l bg-black/40 border border-white/[0.08] flex items-center justify-center text-slate-600 hover:text-white hover:bg-white/10 transition-colors text-xs leading-none"
      >−</button>
      <div className="flex-1 h-6 bg-black/30 border-y border-white/[0.06] flex items-center justify-center">
        <span className={`text-[11px] font-black tabular-nums ${value > 0 ? accentText : 'text-slate-600'}`}>
          {value}
        </span>
      </div>
      <button
        type="button"
        onClick={() => onChange(value + 1)}
        className="w-5 h-6 rounded-r bg-black/40 border border-white/[0.08] flex items-center justify-center text-slate-600 hover:text-white hover:bg-white/10 transition-colors text-xs leading-none"
      >+</button>
    </div>
  );
}

/* ── Results screen ── */

function ResultsView({ players, teamA, teamB, onDone }) {
  const teamAPlayers = players.filter((p) => teamA.includes(p.uid));
  const teamBPlayers = players.filter((p) => teamB.includes(p.uid));
  const hasRankChanges = players.some((p) => p.rankChange?.changed);

  return (
    <div className="flex flex-col flex-1 min-h-0">
      <div className="px-5 pt-6 pb-5 border-b border-white/[0.06] text-center flex-shrink-0">
        <motion.div
          initial={{ scale: 0.4, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 260, damping: 18 }}
          className="w-14 h-14 rounded-full bg-green-500/20 border border-green-500/30 flex items-center justify-center mx-auto mb-3"
        >
          <Check size={24} className="text-green-400" />
        </motion.div>
        <h2 className="display text-xl font-black tracking-wide">Match Saved!</h2>
        <p className="text-slate-500 text-sm mt-0.5">Here's how the MMR shook out</p>
      </div>

      <div className="flex-1 overflow-y-auto p-5 space-y-4">
        <div className="grid sm:grid-cols-2 gap-3">
          <TeamResultCard label="Team A" color="orange" players={teamAPlayers} />
          <TeamResultCard label="Team B" color="blue"   players={teamBPlayers} />
        </div>
      </div>

      <div className="px-5 pb-5 flex-shrink-0">
        <button onClick={onDone} className="btn-primary w-full justify-center">
          {hasRankChanges
            ? <><Sparkles size={15} /> See rank changes</>
            : <><Check size={15} /> Done</>}
        </button>
      </div>
    </div>
  );
}

function TeamResultCard({ label, color, players }) {
  const accent = color === 'orange' ? 'text-rl-orange' : 'text-rl-blue';
  const border = color === 'orange' ? 'border-rl-orange/20' : 'border-rl-blue/20';
  const bg     = color === 'orange' ? 'bg-rl-orange/[0.04]' : 'bg-rl-blue/[0.04]';
  return (
    <div className={`rounded-xl border ${border} ${bg} p-4 space-y-4`}>
      <div className={`display text-[11px] font-bold tracking-widest uppercase ${accent}`}>{label}</div>
      {players.map((p, i) => <PlayerResult key={p.uid} player={p} delay={i * 0.12} />)}
    </div>
  );
}

function PlayerResult({ player, delay }) {
  const { delta, newMmr, rankChange } = player;
  const hasChange = rankChange?.changed;
  const changeUp  = hasChange && rankChange.kind.includes('up');

  return (
    <motion.div
      initial={{ opacity: 0, x: -8 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ delay, duration: 0.35 }}
      className="flex items-center gap-3"
    >
      <RankBadge mmr={newMmr} size="sm" showLabel={false} animate={false} />
      <div className="flex-1 min-w-0">
        <div className="font-bold text-sm truncate">{player.name}</div>
        {hasChange ? (
          <div className={`text-[10px] font-bold mt-0.5 ${changeUp ? 'text-green-400' : 'text-red-400'}`}>
            {rankChange.kind.includes('tier') ? '★ ' : ''}
            {rankChange.prev.fullName} → {rankChange.next.fullName}
          </div>
        ) : (
          <div className="text-[10px] text-slate-500 mt-0.5">{rankChange.next.fullName}</div>
        )}
      </div>
      <div className="text-right flex-shrink-0">
        <DeltaCounter delta={delta} />
        <div className="text-[10px] text-slate-500 tabular-nums mt-0.5">{Math.round(newMmr)} MMR</div>
      </div>
    </motion.div>
  );
}

function DeltaCounter({ delta }) {
  const [count, setCount] = useState(0);
  const abs   = Math.abs(delta);
  const isPos = delta > 0;

  useEffect(() => {
    if (delta === 0) { setCount(0); return; }
    const duration = 900;
    const t0 = Date.now();
    let raf;
    const tick = () => {
      const elapsed  = Date.now() - t0;
      const progress = Math.min(elapsed / duration, 1);
      const eased    = 1 - Math.pow(1 - progress, 3);
      setCount(Math.round(eased * abs));
      if (progress < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [delta, abs]);

  if (delta === 0) return <span className="text-sm text-slate-600 font-bold">–</span>;

  return (
    <motion.span
      initial={{ scale: 0.5, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ delay: 0.28, type: 'spring', stiffness: 280 }}
      className={`text-xl font-black tabular-nums ${isPos ? 'text-green-400' : 'text-red-400'}`}
    >
      {isPos ? '+' : '–'}{count}
    </motion.span>
  );
}

/* ── Full-screen Rank Up / Down Modal ── */

function RankUpModal({ changes, onClose }) {
  const [idx, setIdx] = useState(0);
  const current = changes[idx];
  const isLast  = idx === changes.length - 1;
  const { rankChange, name, newMmr } = current;
  const isUp   = rankChange.kind.includes('up');
  const isTier = rankChange.kind.includes('tier');

  const particles = useMemo(() =>
    Array.from({ length: isTier ? 30 : 14 }).map((_, i) => ({
      id: i,
      x:     Math.random() * 100,
      y:     Math.random() * 100,
      size:  Math.random() * 5 + 3,
      delay: Math.random() * 0.7,
      dur:   Math.random() * 1.8 + 0.9,
      drift: Math.random() * 45 + 30,
    })),
  [idx, isTier]);

  function next() {
    if (isLast) onClose();
    else setIdx((i) => i + 1);
  }

  return (
    <motion.div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/[0.96] backdrop-blur-xl cursor-pointer"
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      onClick={next}
    >
      {particles.map((p) => (
        <motion.div key={p.id} className="absolute rounded-full pointer-events-none"
          style={{ width: p.size, height: p.size, background: rankChange.next.tier.color, left: `${p.x}%`, top: `${p.y}%` }}
          animate={{ y: isUp ? [0, -p.drift] : [0, p.drift], opacity: [0, 0.85, 0], scale: [0, 1.4, 0] }}
          transition={{ duration: p.dur, delay: p.delay, repeat: Infinity, repeatDelay: p.dur * 0.5, ease: 'easeOut' }}
        />
      ))}

      <div className="relative text-center px-8 max-w-xs w-full" onClick={(e) => e.stopPropagation()}>
        <motion.div key={`lbl-${idx}`} initial={{ opacity: 0, y: -14 }} animate={{ opacity: 1, y: 0 }}
          className="text-[11px] uppercase tracking-[0.4em] font-black mb-5"
          style={{ color: isUp ? '#22c55e' : '#ef4444' }}
        >
          {isTier ? (isUp ? '⬆ Tier Promotion' : '⬇ Tier Demotion') : (isUp ? '▲ Division Up' : '▼ Division Down')}
        </motion.div>

        <motion.p key={`nm-${idx}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }}
          transition={{ delay: 0.08 }} className="text-slate-400 text-sm mb-6">{name}</motion.p>

        <motion.div key={`badge-${idx}`} initial={{ scale: 0, rotate: isUp ? -18 : 18 }} animate={{ scale: 1, rotate: 0 }}
          transition={{ delay: 0.14, type: 'spring', stiffness: 170, damping: 13 }}
          className="flex justify-center mb-7">
          <RankBadge mmr={newMmr} size="xl" showLabel />
        </motion.div>

        <motion.div key={`ranks-${idx}`} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.42 }} className="flex items-center justify-center gap-3 mb-8">
          <span className="text-slate-600 line-through text-sm">{rankChange.prev.fullName}</span>
          <ChevronRight size={14} style={{ color: isUp ? '#22c55e' : '#ef4444' }} />
          <span className="font-black text-base" style={{ color: rankChange.next.tier.color }}>{rankChange.next.fullName}</span>
        </motion.div>

        <motion.button key={`btn-${idx}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }}
          transition={{ delay: 0.75 }} onClick={next} className="btn-primary mx-auto">
          {isLast ? 'Continue' : `Next (${idx + 1}/${changes.length})`}
          <ChevronRight size={16} />
        </motion.button>

        <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.3 }}
          className="text-[11px] text-slate-600 mt-3">Tap anywhere to continue</motion.p>
      </div>
    </motion.div>
  );
}
