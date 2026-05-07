import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Check, Sparkles, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { createSession, recordMatch, closeSession } from '../lib/sessions.js';

const SLOTS = [
  { key: 'warmup', label: 'Warmup',              warmup: true,  optional: false },
  { key: 'g1',     label: 'Game 1',              warmup: false, optional: false },
  { key: 'g2',     label: 'Game 2',              warmup: false, optional: false },
  { key: 'g3',     label: 'Game 3',              warmup: false, optional: false },
  { key: 'g4',     label: 'Game 4 (if needed)',  warmup: false, optional: true  },
  { key: 'g5',     label: 'Game 5 (if needed)',  warmup: false, optional: true  },
];

export default function LogMatchModal({ league, playerById, onClose, onDone }) {
  const { user } = useAuth();
  const [results, setResults] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const teamA = league.teamA || [];
  const teamB = league.teamB || [];
  const aNames = teamA.map((id) => playerById[id]?.displayName || '…').join(' & ');
  const bNames = teamB.map((id) => playerById[id]?.displayName || '…').join(' & ');

  const nonWarmup = SLOTS.filter((s) => !s.warmup);
  const aWins = nonWarmup.filter((s) => results[s.key]?.winner === 'A').length;
  const bWins = nonWarmup.filter((s) => results[s.key]?.winner === 'B').length;
  const matchDecided = aWins >= 3 || bWins >= 3;

  async function submit() {
    if (Object.keys(results).length === 0) return;
    setSubmitting(true);
    setError('');
    try {
      const sessionId = await createSession({ createdBy: user.uid });
      let teamAGameWins = 0;
      let teamBGameWins = 0;
      for (const slot of SLOTS) {
        const r = results[slot.key];
        if (!r) continue;
        await recordMatch({
          sessionId, teamA, teamB,
          winner: r.winner,
          scoreA: r.scoreA,
          scoreB: r.scoreB,
          isWarmup: slot.warmup,
          loggedBy: user.uid,
        });
        if (!slot.warmup) {
          if (r.winner === 'A') teamAGameWins++;
          else teamBGameWins++;
        }
      }
      await closeSession({ sessionId, teamA, teamB, teamAGameWins, teamBGameWins });
      onDone?.();
    } catch (err) {
      setError(err.message || 'Failed to save');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <motion.div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-black/75 backdrop-blur-md"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
    >
      <motion.div
        className="relative w-full sm:max-w-2xl glass rounded-t-2xl sm:rounded-2xl max-h-[92vh] overflow-y-auto"
        initial={{ y: '100%' }}
        animate={{ y: 0 }}
        exit={{ y: '100%' }}
        transition={{ type: 'spring', stiffness: 300, damping: 30 }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="sticky top-0 z-10 bg-rl-navyDeep/95 backdrop-blur px-5 py-4 border-b border-white/[0.06] flex items-center justify-between">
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

        <div className="p-5 space-y-3">
          {/* Score banner */}
          <div className="flex items-center justify-between text-xs mb-1">
            <span className="text-slate-500">First to 3 wins takes the match</span>
            {(aWins > 0 || bWins > 0) && (
              <span className={`font-bold tabular-nums ${matchDecided ? 'text-rl-orange' : 'text-slate-300'}`}>
                {aWins}–{bWins}{matchDecided ? ' · Match decided' : ''}
              </span>
            )}
          </div>

          {SLOTS.map((slot) => {
            if (slot.optional && matchDecided && !results[slot.key]) return null;
            return (
              <GameRow
                key={slot.key}
                slot={slot}
                value={results[slot.key]}
                onChange={(r) => setResults((s) => ({ ...s, [slot.key]: r }))}
                onClear={() => setResults((s) => { const n = { ...s }; delete n[slot.key]; return n; })}
              />
            );
          })}

          {error && <p className="text-rl-orange text-sm pt-1">{error}</p>}

          <div className="flex justify-between pt-3 border-t border-white/[0.06]">
            <button onClick={onClose} className="btn-secondary">Cancel</button>
            <button
              disabled={Object.keys(results).length === 0 || submitting}
              onClick={submit}
              className="btn-primary disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {submitting ? 'Saving…' : <><Check size={16} /> Save match</>}
            </button>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}

function GameRow({ slot, value, onChange, onClear }) {
  const [scoreA, setScoreA] = useState(value?.scoreA ?? '');
  const [scoreB, setScoreB] = useState(value?.scoreB ?? '');
  const winner = value?.winner;
  const aWon = winner === 'A';
  const bWon = winner === 'B';

  function pick(w) {
    onChange({ winner: w, scoreA: scoreA === '' ? null : Number(scoreA), scoreB: scoreB === '' ? null : Number(scoreB) });
  }

  return (
    <div className={`relative panel overflow-hidden ${slot.warmup ? 'border-dashed opacity-80' : ''}`}>
      {aWon && <div className="absolute inset-0 pointer-events-none" style={{ background: 'linear-gradient(90deg,rgba(245,130,32,0.15),transparent 55%)' }} />}
      {bWon && <div className="absolute inset-0 pointer-events-none" style={{ background: 'linear-gradient(270deg,rgba(0,191,255,0.15),transparent 55%)' }} />}
      <div className="relative px-4 py-3.5">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <span className="display text-xs font-bold tracking-widest text-slate-400 uppercase">{slot.label}</span>
            {slot.warmup && <span className="text-[9px] uppercase tracking-widest px-1.5 py-0.5 rounded bg-white/5 text-slate-500 border border-white/5 font-bold">No MMR</span>}
            {slot.optional && <span className="text-[9px] uppercase tracking-widest px-1.5 py-0.5 rounded bg-white/5 text-slate-500 border border-white/5 font-bold">Optional</span>}
          </div>
          {value && <button onClick={onClear} className="btn-ghost text-xs px-1.5 py-1"><X size={12} /></button>}
        </div>
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
          <ScoreboardSide color="orange" label="Team A" score={scoreA} onScoreChange={setScoreA}
            onScoreBlur={() => value && pick(value.winner)} won={aWon} lost={bWon}
            onClick={() => pick('A')} align="left" />
          <span className="display text-xs font-bold text-slate-600 tracking-widest text-center">VS</span>
          <ScoreboardSide color="blue" label="Team B" score={scoreB} onScoreChange={setScoreB}
            onScoreBlur={() => value && pick(value.winner)} won={bWon} lost={aWon}
            onClick={() => pick('B')} align="right" />
        </div>
      </div>
    </div>
  );
}

function ScoreboardSide({ color, label, score, onScoreChange, onScoreBlur, won, lost, onClick, align }) {
  const isOrange = color === 'orange';
  const isLeft = align === 'left';
  const wonShell = isOrange ? 'bg-rl-orange/20 border-rl-orange/50' : 'bg-rl-blue/20 border-rl-blue/50';
  const wonAccent = isOrange ? 'text-rl-orange' : 'text-rl-blue';
  const wonScore = isOrange ? 'text-rl-orange focus:border-rl-orange/60 focus:ring-rl-orange/20' : 'text-rl-blue focus:border-rl-blue/60 focus:ring-rl-blue/20';

  return (
    <motion.button type="button" onClick={onClick} whileTap={{ scale: 0.985 }}
      className={`group relative rounded-xl border transition-all w-full ${
        won ? wonShell : lost ? 'bg-white/[0.02] border-white/5 opacity-50 grayscale' : 'bg-white/[0.04] border-white/10 hover:bg-white/[0.07] hover:border-white/20'
      }`}
    >
      <div className={`flex items-center gap-2 px-3 py-3 ${isLeft ? '' : 'flex-row-reverse'}`}>
        <input type="number" min={0} placeholder="–" value={score}
          onChange={(e) => onScoreChange(e.target.value)}
          onBlur={onScoreBlur}
          onClick={(e) => e.stopPropagation()}
          className={`w-11 h-9 rounded-md bg-black/30 border border-white/10 text-center font-black display text-xl tabular-nums focus:outline-none focus:ring-2 ${won ? wonScore : 'text-slate-300 focus:border-white/30 focus:ring-white/10'}`}
        />
        <div className={`flex-1 min-w-0 ${isLeft ? '' : 'text-right'}`}>
          <div className={`display text-xs font-bold tracking-widest uppercase ${won ? wonAccent : 'text-slate-400'}`}>{label}</div>
          <div className={`text-[10px] mt-0.5 ${won ? wonAccent : 'text-slate-600 group-hover:text-slate-500'}`}>
            {won ? <span className="flex items-center gap-0.5 justify-inherit"><Sparkles size={9} /> Winner</span> : 'Tap to mark'}
          </div>
        </div>
      </div>
    </motion.button>
  );
}
