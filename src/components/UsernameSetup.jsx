import { useState } from 'react';
import { motion } from 'framer-motion';
import { AtSign, Check, Loader } from 'lucide-react';
import { claimUsername, checkUsernameAvailable, isValidUsername } from '../lib/firebase.js';
import { useAuth } from '../context/AuthContext.jsx';

export default function UsernameSetup() {
  const { user, setNeedsUsername } = useAuth();
  const [value, setValue] = useState('');
  const [checking, setChecking] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [available, setAvailable] = useState(null); // null | true | false
  const [error, setError] = useState('');

  const lower = value.toLowerCase().trim();
  const formatOk = isValidUsername(lower);

  async function handleChange(raw) {
    const v = raw.toLowerCase().replace(/[^a-z0-9_]/g, '');
    setValue(v);
    setAvailable(null);
    setError('');
    if (!isValidUsername(v)) return;
    setChecking(true);
    try {
      const ok = await checkUsernameAvailable(v);
      setAvailable(ok);
    } finally {
      setChecking(false);
    }
  }

  async function submit(e) {
    e.preventDefault();
    if (!formatOk || !available || submitting) return;
    setSubmitting(true);
    setError('');
    try {
      await claimUsername(user.uid, lower);
      setNeedsUsername(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  const statusColor = available === true
    ? 'text-green-400'
    : available === false
    ? 'text-rl-orange'
    : 'text-slate-400';

  const statusMsg = checking
    ? 'Checking…'
    : available === true
    ? 'Available!'
    : available === false
    ? 'Already taken'
    : formatOk
    ? ''
    : lower.length > 0 && lower.length < 3
    ? 'Too short (min 3 chars)'
    : lower.length > 20
    ? 'Too long (max 20 chars)'
    : '';

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 240, damping: 22 }}
        className="w-full max-w-md glass p-8"
      >
        <div className="w-14 h-14 rounded-2xl mx-auto mb-5 bg-gradient-to-br from-rl-orange to-rl-blue flex items-center justify-center text-rl-navyDeep shadow-glow">
          <AtSign size={24} />
        </div>

        <h1 className="display text-2xl sm:text-3xl font-black text-center tracking-wide mb-1">
          Pick your username
        </h1>
        <p className="text-slate-400 text-center text-sm mb-6">
          Your friends will use this to find and add you. Just letters is fine — e.g. <span className="text-white font-semibold">steve</span>. 3–20 chars, no spaces.
        </p>

        <form onSubmit={submit} className="space-y-4">
          <div className="relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 select-none">@</span>
            <input
              type="text"
              value={value}
              onChange={(e) => handleChange(e.target.value)}
              placeholder="steve"
              maxLength={20}
              className="input pl-7 w-full"
              autoFocus
              autoComplete="off"
            />
            {checking && (
              <Loader size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 animate-spin" />
            )}
            {!checking && available === true && (
              <Check size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-green-400" />
            )}
          </div>

          {statusMsg && (
            <p className={`text-sm ${statusColor}`}>{statusMsg}</p>
          )}
          {error && <p className="text-rl-orange text-sm">{error}</p>}

          <button
            type="submit"
            disabled={!formatOk || !available || submitting}
            className="btn-primary w-full disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {submitting ? 'Saving…' : (
              <>
                <Check size={16} />
                Claim @{lower || 'username'}
              </>
            )}
          </button>
        </form>
      </motion.div>
    </div>
  );
}
