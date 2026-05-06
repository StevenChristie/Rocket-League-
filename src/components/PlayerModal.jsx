import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { UserPlus, Pencil, X, Trash2 } from 'lucide-react';
import { createManualPlayer, renamePlayer } from '../lib/firebase.js';
import { useAuth } from '../context/AuthContext.jsx';
import RankBadge from './RankBadge.jsx';

/**
 * Two modes:
 *  - mode="add"  → enter a name, creates a manual player.
 *  - mode="edit" → edit an existing player's display name.
 */
export default function PlayerModal({ mode, player, onClose }) {
  const { user } = useAuth();
  const [name, setName] = useState(player?.displayName || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e) {
    e?.preventDefault();
    if (!name.trim()) {
      setError('Give them a name first.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      if (mode === 'add') {
        await createManualPlayer({ displayName: name, createdBy: user?.uid });
      } else if (mode === 'edit') {
        await renamePlayer(player.id, name);
      }
      onClose();
    } catch (err) {
      setError(err.message || 'Could not save');
    } finally {
      setSaving(false);
    }
  }

  const title =
    mode === 'add' ? 'Add a guest player' : `Rename ${player?.displayName ?? 'player'}`;
  const Icon = mode === 'add' ? UserPlus : Pencil;

  return (
    <AnimatePresence>
      <motion.div
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
      >
        <motion.form
          onSubmit={handleSubmit}
          className="relative w-full max-w-sm glass p-6"
          initial={{ scale: 0.9, y: 20 }}
          animate={{ scale: 1, y: 0 }}
          exit={{ scale: 0.95, y: 10 }}
          transition={{ type: 'spring', stiffness: 240, damping: 22 }}
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={onClose}
            className="absolute top-3 right-3 btn-ghost"
            aria-label="Close"
          >
            <X size={16} />
          </button>

          <div className="flex items-center gap-3 mb-5">
            <div className="w-10 h-10 rounded-xl bg-rl-orange/20 flex items-center justify-center text-rl-orange">
              <Icon size={18} />
            </div>
            <div>
              <h2 className="display text-lg font-bold tracking-wide">{title}</h2>
              <p className="text-xs text-slate-400">
                {mode === 'add'
                  ? 'For a friend who isn\'t signing in with Google.'
                  : 'Updates everywhere their name appears.'}
              </p>
            </div>
          </div>

          {mode === 'edit' && player && (
            <div className="flex items-center gap-3 glass-soft p-3 mb-4">
              <RankBadge mmr={player.mmr ?? 0} size="sm" showLabel={false} animate={false} />
              <div className="flex-1 min-w-0">
                <div className="text-xs text-slate-400">Currently</div>
                <div className="font-semibold truncate">{player.displayName}</div>
              </div>
            </div>
          )}

          <label className="label block mb-2">Display name</label>
          <input
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Jamie or BoomerKing"
            className="input"
            maxLength={32}
          />

          {error && (
            <p className="text-rl-orange text-sm mt-2">{error}</p>
          )}

          <div className="flex justify-end gap-2 mt-5">
            <button type="button" onClick={onClose} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="btn-primary disabled:opacity-50">
              {saving ? 'Saving…' : mode === 'add' ? 'Add player' : 'Save name'}
            </button>
          </div>
        </motion.form>
      </motion.div>
    </AnimatePresence>
  );
}
