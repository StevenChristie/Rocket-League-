import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { Check, Sparkles, Users, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useFriends, useFriendPlayers } from '../hooks/useFriends.js';
import { createSession, recordMatch, closeSession } from '../lib/sessions.js';
import RankUpModal from '../components/RankUpModal.jsx';
import SessionSetupModal from '../components/SessionSetupModal.jsx';
import RankBadge from '../components/RankBadge.jsx';
import { rankFromMmr } from '../lib/ranks.js';

// 1 warmup + first to 3 game-wins takes the match.
const SLOTS = [
  { key: 'warmup', label: 'Game 1 — Warmup', warmup: true },
  { key: 'g1',     label: 'Game 2', warmup: false },
  { key: 'g2',     label: 'Game 3', warmup: false },
  { key: 'g3',     label: 'Game 4', warmup: false },
  { key: 'g4',     label: 'Game 5 (if needed)', warmup: false, optional: true },
  { key: 'g5',     label: 'Game 6 (if needed)', warmup: false, optional: true },
];

export default function LogSession() {
  const { user } = useAuth();
  const { friendUids } = useFriends(user?.uid);
  const { players } = useFriendPlayers(user?.uid, friendUids);
  const navigate = useNavigate();

  const [matchup, setMatchup] = useState(null);
  const [setupOpen, setSetupOpen] = useState(false);
  const [results, setResults] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [rankUp, setRankUp] = useState(null);

  const playerById = useMemo(
    () => Object.fromEntries(players.map((p) => [p.id, p])),
    [players]
  );

  function handleConfirm(config) {
    setMatchup(config);
    setSetupOpen(false);
  }

  async function submit() {
    if (!user || !matchup) return;
    setSubmitting(true);
    try {
      const sessionId = await createSession({ createdBy: user.uid });
      let lastRankChange = null;
      let teamAGameWins = 0;
      let teamBGameWins = 0;

      for (const slot of SLOTS) {
        const r = results[slot.key];
        if (!r) continue;
        const out = await recordMatch({
          sessionId,
          teamA: matchup.teamA,
          teamB: matchup.teamB,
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
        const change = out.rankChanges?.[user.uid];
        if (change?.changed && change.kind === 'tier-up') {
          lastRankChange = {
            player: user.displayName,
            prev: change.prev,
            next: change.next,
          };
        }
      }

      await closeSession({
        sessionId,
        teamA: matchup.teamA,
        teamB: matchup.teamB,
        teamAGameWins,
        teamBGameWins,
      });

      if (lastRankChange) {
        setRankUp(lastRankChange);
      } else {
        navigate('/');
      }
    } catch (err) {
      alert(err.message || 'Failed to log session');
    } finally {
      setSubmitting(false);
    }
  }

  if (!matchup) {
    return (
      <div className="space-y-6 pb-24 md:pb-10 max-w-3xl mx-auto">
        <header>
          <div className="label">New session</div>
          <h1 className="display text-3xl sm:text-4xl font-black tracking-wide mt-1">
            Log tonight's matches
          </h1>
          <p className="text-slate-400 mt-1 text-sm">
            1 warmup + first to 3 wins takes the match. Warmup doesn't affect rank.
          </p>
        </header>

        <ArenaStage onSetup={() => setSetupOpen(true)} />

        {setupOpen && (
          <SessionSetupModal
            players={players}
            onConfirm={handleConfirm}
            onClose={() => navigate('/')}
          />
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-24 md:pb-10 max-w-3xl mx-auto">
      <header>
        <div className="label">New session</div>
        <h1 className="display text-3xl sm:text-4xl font-black tracking-wide mt-1">
          Log tonight's matches
        </h1>
        <p className="text-slate-400 mt-1 text-sm">
          1 warmup + best-of-3. Warmup is logged but doesn't affect rank.
        </p>
      </header>

      <MatchupHero
        matchup={matchup}
        playerById={playerById}
        onEdit={() => setSetupOpen(true)}
      />

      <section className="space-y-3">
        <h2 className="display text-lg font-bold tracking-wide flex items-center gap-2">
          <Sparkles size={16} className="text-rl-orange" />
          Games
        </h2>
        {SLOTS.map((slot) => (
          <GameRow
            key={slot.key}
            slot={slot}
            value={results[slot.key]}
            onChange={(r) => setResults((s) => ({ ...s, [slot.key]: r }))}
            onClear={() =>
              setResults((s) => {
                const n = { ...s };
                delete n[slot.key];
                return n;
              })
            }
          />
        ))}
      </section>

      <div className="flex justify-between pt-2">
        <button onClick={() => navigate('/')} className="btn-secondary">Cancel</button>
        <button
          disabled={Object.keys(results).length === 0 || submitting}
          onClick={submit}
          className="btn-primary disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {submitting ? 'Saving…' : <><Check size={16} /> Save session</>}
        </button>
      </div>

      {setupOpen && (
        <SessionSetupModal
          initial={matchup}
          players={players}
          onConfirm={handleConfirm}
          onClose={() => setSetupOpen(false)}
        />
      )}

      {rankUp && (
        <RankUpModal
          playerName={rankUp.player}
          prev={rankUp.prev}
          next={rankUp.next}
          onClose={() => { setRankUp(null); navigate('/'); }}
        />
      )}
    </div>
  );
}

function ArenaStage({ onSetup }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease: 'easeOut' }}
      className="relative panel overflow-hidden"
    >
      {/* Side glows */}
      <div className="absolute inset-0 pointer-events-none"
        style={{ background: 'radial-gradient(55% 100% at 0% 50%, rgba(245,130,32,0.10), transparent)' }} />
      <div className="absolute inset-0 pointer-events-none"
        style={{ background: 'radial-gradient(55% 100% at 100% 50%, rgba(0,191,255,0.08), transparent)' }} />

      {/* Watermark letters */}
      <span className="absolute -left-6 top-1/2 -translate-y-1/2 display font-black select-none pointer-events-none text-rl-orange"
        style={{ fontSize: '18rem', lineHeight: 1, opacity: 0.04 }}>A</span>
      <span className="absolute -right-6 top-1/2 -translate-y-1/2 display font-black select-none pointer-events-none text-rl-blue"
        style={{ fontSize: '18rem', lineHeight: 1, opacity: 0.04 }}>B</span>

      {/* Ghost two-column layout */}
      <div className="grid grid-cols-2 divide-x divide-white/[0.05] min-h-[300px] sm:min-h-[340px]">
        {/* Team A */}
        <div className="flex flex-col items-center justify-center gap-4 p-8">
          <div className="label text-rl-orange tracking-widest">Team A</div>
          <div className="space-y-2.5 w-full max-w-[150px]">
            {[0, 1].map((i) => (
              <motion.div
                key={i}
                animate={{ opacity: [0.4, 0.7, 0.4] }}
                transition={{ duration: 2.4, repeat: Infinity, delay: i * 0.6 }}
                className="h-11 rounded-xl border border-dashed border-white/[0.10] bg-white/[0.02] flex items-center justify-center"
              >
                <span className="text-[11px] text-slate-600 tracking-widest uppercase">Player {i + 1}</span>
              </motion.div>
            ))}
          </div>
        </div>

        {/* Team B */}
        <div className="flex flex-col items-center justify-center gap-4 p-8">
          <div className="label text-rl-blue tracking-widest">Team B</div>
          <div className="space-y-2.5 w-full max-w-[150px]">
            {[0, 1].map((i) => (
              <motion.div
                key={i}
                animate={{ opacity: [0.4, 0.7, 0.4] }}
                transition={{ duration: 2.4, repeat: Infinity, delay: i * 0.6 + 0.3 }}
                className="h-11 rounded-xl border border-dashed border-white/[0.10] bg-white/[0.02] flex items-center justify-center"
              >
                <span className="text-[11px] text-slate-600 tracking-widest uppercase">Player {i + 1}</span>
              </motion.div>
            ))}
          </div>
        </div>
      </div>

      {/* Centred VS + CTA overlay */}
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-5">
        <motion.div
          initial={{ scale: 0.7, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ delay: 0.15, type: 'spring', stiffness: 260, damping: 18 }}
          className="relative"
        >
          <div className="display text-5xl sm:text-7xl font-black tracking-wider text-white">VS</div>
          <div className="absolute inset-0 display text-5xl sm:text-7xl font-black tracking-wider text-rl-orange blur-xl opacity-40 -z-10">VS</div>
        </motion.div>

        <motion.button
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.28 }}
          onClick={onSetup}
          className="btn-primary px-7 py-3 text-base"
        >
          <Users size={17} />
          Set up matchup
        </motion.button>
      </div>
    </motion.div>
  );
}

function MatchupHero({ matchup, playerById, onEdit }) {
  const aPlayers = matchup.teamA.map((id) => playerById[id]).filter(Boolean);
  const bPlayers = matchup.teamB.map((id) => playerById[id]).filter(Boolean);

  return (
    <motion.section
      className="relative panel poster-split overflow-hidden"
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: 'easeOut' }}
    >
      <div className="absolute inset-0 poster-glow-orange pointer-events-none" />
      <div className="absolute inset-0 poster-glow-blue pointer-events-none" />

      <span
        className="absolute -left-4 top-2 display font-black select-none pointer-events-none neon-orange"
        style={{ fontSize: '10rem', lineHeight: 1, opacity: 0.06 }}
      >
        A
      </span>
      <span
        className="absolute -right-4 bottom-2 display font-black select-none pointer-events-none neon-blue"
        style={{ fontSize: '10rem', lineHeight: 1, opacity: 0.06 }}
      >
        B
      </span>

      <div className="relative px-4 sm:px-8 py-8 sm:py-10">
        <div className="flex items-center justify-center gap-2 mb-6">
          <span className="hairline flex-1 max-w-[60px]" />
          <span className="display text-[10px] tracking-[0.4em] text-slate-400 font-bold uppercase">
            Tonight's Matchup
          </span>
          <span className="hairline flex-1 max-w-[60px]" />
        </div>

        <div className="grid grid-cols-[1fr_auto_1fr] gap-3 sm:gap-8 items-center">
          <PosterSide color="orange" players={aPlayers} align="left" />
          <VsDivider />
          <PosterSide color="blue" players={bPlayers} align="right" />
        </div>

        <div className="flex justify-center mt-6">
          <button onClick={onEdit} className="btn-ghost text-xs">
            <Users size={12} />
            Change players
          </button>
        </div>
      </div>
    </motion.section>
  );
}

function VsDivider() {
  return (
    <div className="flex flex-col items-center gap-2 px-1 sm:px-3">
      <span className="slash-divider w-1 h-12 sm:h-20 rounded-full opacity-50" />
      <motion.div
        initial={{ scale: 0.6, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ delay: 0.2, type: 'spring', stiffness: 220, damping: 14 }}
        className="relative"
      >
        <div className="display text-3xl sm:text-5xl font-black tracking-wider text-white">VS</div>
        <div className="absolute inset-0 display text-3xl sm:text-5xl font-black tracking-wider text-rl-orange blur-md opacity-60 -z-10">VS</div>
      </motion.div>
      <span className="slash-divider w-1 h-12 sm:h-20 rounded-full opacity-50" />
    </div>
  );
}

function PosterSide({ color, players, align }) {
  const isOrange = color === 'orange';
  const neon = isOrange ? 'neon-orange' : 'neon-blue';
  const alignItems = align === 'left' ? 'items-center sm:items-start' : 'items-center sm:items-end';
  const textAlign = align === 'left' ? 'sm:text-left' : 'sm:text-right';

  return (
    <div className={`flex flex-col ${alignItems} gap-3 text-center ${textAlign}`}>
      <div className={`label ${isOrange ? 'text-rl-orange' : 'text-rl-blue'}`}>
        {align === 'left' ? 'Team A' : 'Team B'}
      </div>
      <motion.div
        initial={{ opacity: 0, x: align === 'left' ? -20 : 20 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.5, delay: 0.1 }}
        className={`display font-black tracking-wide ${neon} text-2xl sm:text-4xl leading-tight`}
      >
        {align === 'left' ? 'Team A' : 'Team B'}
      </motion.div>
      <div className={`mt-1 flex flex-col gap-2 ${align === 'right' ? 'sm:items-end' : 'sm:items-start'} items-center w-full`}>
        {players.length === 0 ? (
          <div className="text-slate-500 text-sm">No players selected</div>
        ) : (
          players.map((p, i) => (
            <PosterPlayer key={p.id} player={p} align={align} delay={0.15 + i * 0.05} />
          ))
        )}
      </div>
    </div>
  );
}

function PosterPlayer({ player, align, delay }) {
  const r = rankFromMmr(player.mmr ?? 0);
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay }}
      className={`flex items-center gap-3 ${align === 'right' ? 'flex-row-reverse' : ''}`}
    >
      <RankBadge mmr={player.mmr ?? 0} size="sm" showLabel={false} animate={false} />
      <div className={align === 'right' ? 'text-right' : 'text-left'}>
        <div className="font-bold leading-tight">{player.displayName}</div>
        <div className="text-[11px] leading-tight" style={{ color: r.tier.color }}>
          {r.fullName} · <span className="tabular-nums">{Math.round(player.mmr ?? 0)}</span>
        </div>
      </div>
    </motion.div>
  );
}

function GameRow({ slot, value, onChange, onClear }) {
  const [scoreA, setScoreA] = useState(value?.scoreA ?? '');
  const [scoreB, setScoreB] = useState(value?.scoreB ?? '');
  const winner = value?.winner;

  function pickWinner(w) {
    onChange({
      winner: w,
      scoreA: scoreA === '' ? null : Number(scoreA),
      scoreB: scoreB === '' ? null : Number(scoreB),
    });
  }

  const aWon = winner === 'A';
  const bWon = winner === 'B';

  return (
    <motion.div layout className={`relative panel overflow-hidden ${slot.warmup ? 'border-dashed' : ''}`}>
      {aWon && (
        <motion.div
          className="absolute inset-0 pointer-events-none"
          style={{ background: 'linear-gradient(90deg, rgba(245,130,32,0.18), transparent 55%)' }}
        />
      )}
      {bWon && (
        <motion.div
          className="absolute inset-0 pointer-events-none"
          style={{ background: 'linear-gradient(270deg, rgba(0,191,255,0.18), transparent 55%)' }}
        />
      )}

      <div className="relative px-4 sm:px-5 py-4">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="display text-sm font-bold tracking-widest text-slate-300 uppercase">
              {slot.label}
            </span>
            {slot.warmup && (
              <span className="text-[9px] uppercase tracking-[0.2em] px-2 py-0.5 rounded bg-white/5 text-slate-400 border border-white/5 font-bold">
                No MMR
              </span>
            )}
            {slot.optional && (
              <span className="text-[9px] uppercase tracking-[0.2em] px-2 py-0.5 rounded bg-white/5 text-slate-400 border border-white/5 font-bold">
                Optional
              </span>
            )}
          </div>
          {value && (
            <button onClick={onClear} className="btn-ghost text-xs px-2 py-1">
              <X size={14} />
            </button>
          )}
        </div>

        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-4">
          <ScoreboardSide
            color="orange"
            label="Team A"
            score={scoreA}
            onScoreChange={setScoreA}
            onScoreBlur={() => value && pickWinner(value.winner)}
            won={aWon}
            lost={bWon}
            onClick={() => pickWinner('A')}
            align="left"
          />
          <div className="flex flex-col items-center gap-1 px-1">
            <span className="display text-xs font-bold text-slate-500 tracking-widest">VS</span>
          </div>
          <ScoreboardSide
            color="blue"
            label="Team B"
            score={scoreB}
            onScoreChange={setScoreB}
            onScoreBlur={() => value && pickWinner(value.winner)}
            won={bWon}
            lost={aWon}
            onClick={() => pickWinner('B')}
            align="right"
          />
        </div>
      </div>
    </motion.div>
  );
}

function ScoreboardSide({ color, label, score, onScoreChange, onScoreBlur, won, lost, onClick, align }) {
  const isOrange = color === 'orange';
  const isLeft = align === 'left';

  const wonShellClasses = isOrange
    ? 'bg-rl-orange/20 border-rl-orange/50 shadow-glow'
    : 'bg-rl-blue/20 border-rl-blue/50 shadow-glowBlue';
  const wonAccentTextClasses = isOrange ? 'text-rl-orange' : 'text-rl-blue';
  const wonScoreClasses = isOrange
    ? 'text-rl-orange neon-orange focus:border-rl-orange/60 focus:ring-rl-orange/20'
    : 'text-rl-blue neon-blue focus:border-rl-blue/60 focus:ring-rl-blue/20';
  const idleScoreClasses = isOrange
    ? 'focus:border-rl-orange/60 focus:ring-rl-orange/20'
    : 'focus:border-rl-blue/60 focus:ring-rl-blue/20';

  return (
    <motion.button
      type="button"
      onClick={onClick}
      whileTap={{ scale: 0.985 }}
      className={`group relative rounded-xl border transition-all w-full ${isLeft ? 'text-left' : 'text-right'} ${
        won
          ? wonShellClasses
          : lost
          ? 'bg-white/[0.02] border-white/5 opacity-50 grayscale'
          : 'bg-white/[0.04] border-white/10 hover:bg-white/[0.07] hover:border-white/20'
      }`}
    >
      <div className={`flex items-center gap-2 sm:gap-3 px-3 sm:px-4 py-3 ${isLeft ? '' : 'flex-row-reverse'}`}>
        <input
          type="number"
          min={0}
          placeholder="-"
          value={score}
          onChange={(e) => onScoreChange(e.target.value)}
          onBlur={onScoreBlur}
          onClick={(e) => e.stopPropagation()}
          className={`w-12 sm:w-14 h-10 rounded-md bg-black/30 border border-white/10 text-center font-black display text-2xl tabular-nums focus:outline-none focus:ring-2 ${won ? wonScoreClasses : `text-slate-300 ${idleScoreClasses}`}`}
        />
        <div className={`flex-1 min-w-0 ${isLeft ? '' : 'text-right'}`}>
          <div className={`display text-xs font-bold tracking-[0.18em] uppercase truncate ${won ? wonAccentTextClasses : 'text-slate-400'}`}>
            {label}
          </div>
          <div className={`text-[10px] mt-0.5 font-bold tracking-widest uppercase flex items-center gap-1 ${isLeft ? '' : 'justify-end'}`}>
            {won ? (
              <span className={`flex items-center gap-1 ${wonAccentTextClasses}`}>
                <Sparkles size={10} /> Winner
              </span>
            ) : (
              <span className="text-slate-600 group-hover:text-slate-500">Tap to mark winner</span>
            )}
          </div>
        </div>
      </div>
    </motion.button>
  );
}
