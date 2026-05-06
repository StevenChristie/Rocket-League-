import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Swords, UserPlus, X, Check } from 'lucide-react';
import { createManualPlayer } from '../lib/firebase.js';
import { useAuth } from '../context/AuthContext.jsx';

/**
 * Setup modal — appears as soon as you open Log Session.
 * Captures team names + 2 players per side. Lets you add a guest player inline.
 * Submits a single config object back to the parent.
 */
export default function SessionSetupModal({
  initial,
  players,
  onConfirm,
  onClose,
}) {
  const { user } = useAuth();
  const [teamA, setTeamA] = useState(initial?.teamA ?? ['', '']);
  const [teamB, setTeamB] = useState(initial?.teamB ?? ['', '']);
  const [teamAName, setTeamAName] = useState(initial?.teamAName ?? '');
  const [teamBName, setTeamBName] = useState(initial?.teamBName ?? '');
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState('');
  const [error, setError] = useState('');

  const allChosen = teamA.every(Boolean) && teamB.every(Boolean);
  const allUnique = new Set([...teamA, ...teamB].filter(Boolean)).size === 4;
  const ready = allChosen && allUnique;

  function setSlot(team, idx, value) {
    if (team === 'A') setTeamA((t) => t.map((v, i) => (i === idx ? value : v)));
    else setTeamB((t) => t.map((v, i) => (i === idx ? value : v)));
  }

  async function quickAdd(e) {
    e?.preventDefault();
    if (!newName.trim()) return;
    setAdding(true);
    setError('');
    try {
      await createManualPlayer({ displayName: newName, createdBy: user?.uid });
      setNewName('');
    } catch (err) {
      setError(err.message || 'Could not add player');
    } finally {
      setAdding(false);
    }
  }

  function confirm() {
    if (!ready) return;
    onConfirm({
      teamA,
      teamB,
      teamAName: teamAName.trim(),
      teamBName: teamBName.trim(),
    });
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
          className="relative w-full max-w-2xl glass p-6 sm:p-8 max-h-[90vh] overflow-y-auto"
          initial={{ scale: 0.92, y: 20 }}
          animate={{ scale: 1, y: 0 }}
          exit={{ scale: 0.95, y: 10 }}
          transition={{ type: 'spring', stiffness: 240, damping: 22 }}
          onClick={(e) => e.stopPropagation()}
        >
          <button
            onClick={onClose}
            className="absolute top-3 right-3 btn-ghost p-2 rounded-lg"
            aria-label="Close"
          >
            <X size={18} />
          </button>

          <div className="flex items-center gap-3 mb-1">
            <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-rl-orange to-rl-blue flex items-center justify-center text-rl-navyDeep shadow-glow">
              <Swords size={20} />
            </div>
            <div>
              <h2 className="display text-xl sm:text-2xl font-black tracking-wide">
                Set up the matchup
              </h2>
              <p className="text-sm text-slate-400">
                Pick team names and the four players. You can edit this any time.
              </p>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4 mt-6">
            <TeamColumn
              color="orange"
              title="Team A"
              team={teamA}
              teamName={teamAName}
              onTeamNameChange={setTeamAName}
              onChange={(i, v) => setSlot('A', i, v)}
              players={players}
              exclude={teamB}
            />
            <TeamColumn
              color="blue"
              title="Team B"
              team={teamB}
              teamName={teamBName}
              onTeamNameChange={setTeamBName}
              onChange={(i, v) => setSlot('B', i, v)}
              players={players}
              exclude={teamA}
            />
          </div>

          {!allUnique && allChosen && (
            <p className="text-rl-orange text-sm mt-3">
              Each player can only be on one team.
            </p>
          )}

          <div className="mt-5 glass-soft p-3 sm:p-4">
            <div className="flex items-center justify-between mb-2">
              <div className="label flex items-center gap-1.5">
                <UserPlus size={12} /> Add a guest player
              </div>
              <span className="text-[10px] text-slate-500">
                {players.length} in roster
              </span>
            </div>
            <form onSubmit={quickAdd} className="flex gap-2">
              <input
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Friend's name"
                maxLength={32}
                className="input flex-1"
              />
              <button
                type="submit"
                disabled={!newName.trim() || adding}
                className="btn-secondary disabled:opacity-40"
              >
                {adding ? 'Adding…' : 'Add'}
              </button>
            </form>
            {error && <p className="text-rl-orange text-xs mt-2">{error}</p>}
          </div>

          <div className="flex justify-between items-center gap-2 mt-6">
            <button onClick={onClose} className="btn-secondary">
              Cancel
            </button>
            <button
              onClick={confirm}
              disabled={!ready}
              className="btn-primary disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Check size={16} />
              Lock in matchup
            </button>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}

function TeamColumn({
  color,
  title,
  team,
  teamName,
  onTeamNameChange,
  onChange,
  players,
  exclude,
}) {
  const titleClass = color === 'orange' ? 'text-rl-orange' : 'text-rl-blue';
  const placeholder = color === 'orange' ? 'e.g. The Warriors' : 'e.g. Smash Bros';

  return (
    <div className="glass-soft p-4">
      <div className="flex items-center justify-between mb-3">
        <div className={`display font-bold tracking-wide ${titleClass}`}>{title}</div>
        <span className="label">2 players</span>
      </div>

      <label className="label block mb-1.5">
        Team name <span className="text-slate-500 normal-case tracking-normal">(optional)</span>
      </label>
      <input
        value={teamName}
        onChange={(e) => onTeamNameChange(e.target.value)}
        placeholder={placeholder}
        maxLength={32}
        className="input mb-3"
      />

      <label className="label block mb-1.5">Players</label>
      <div className="space-y-2">
        {[0, 1].map((i) => (
          <select
            key={i}
            value={team[i]}
            onChange={(e) => onChange(i, e.target.value)}
            className="input"
          >
            <option value="">— pick a player —</option>
            {players
              .filter(
                (p) => !exclude.includes(p.id) && (team[i] === p.id || !team.includes(p.id))
              )
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.displayName} · {Math.round(p.mmr ?? 0)} MMR
                  {p.kind === 'manual' ? ' · guest' : ''}
                </option>
              ))}
          </select>
        ))}
      </div>
    </div>
  );
}
