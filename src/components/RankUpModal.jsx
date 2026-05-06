import { motion, AnimatePresence } from 'framer-motion';
import { useEffect, useMemo } from 'react';
import { Sparkles, X } from 'lucide-react';
import RankBadge from './RankBadge.jsx';

/**
 * Big celebratory modal shown when a player crosses a tier boundary.
 * Particles, glow, and a satisfying badge reveal.
 */
export default function RankUpModal({ playerName, prev, next, onClose }) {
  // Auto-close after 6s for a hands-off party flow
  useEffect(() => {
    const t = setTimeout(onClose, 6000);
    return () => clearTimeout(t);
  }, [onClose]);

  const particles = useMemo(
    () =>
      Array.from({ length: 36 }).map((_, i) => ({
        id: i,
        x: (Math.random() - 0.5) * 600,
        y: (Math.random() - 0.5) * 400,
        delay: Math.random() * 0.4,
        size: 4 + Math.random() * 6,
      })),
    []
  );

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
          className="relative max-w-lg w-full glass p-8 sm:p-10 text-center overflow-hidden"
          initial={{ scale: 0.85, y: 30 }}
          animate={{ scale: 1, y: 0 }}
          exit={{ scale: 0.9, y: 20 }}
          transition={{ type: 'spring', stiffness: 220, damping: 22 }}
          onClick={(e) => e.stopPropagation()}
          style={{
            background: `radial-gradient(circle at 50% 0%, ${next.tier.color}22, transparent 60%), rgba(20,43,73,0.85)`,
          }}
        >
          <button
            onClick={onClose}
            className="absolute top-3 right-3 btn-ghost"
            aria-label="Close"
          >
            <X size={16} />
          </button>

          {/* Particles */}
          <div className="absolute inset-0 pointer-events-none">
            {particles.map((p) => (
              <motion.span
                key={p.id}
                className="absolute top-1/2 left-1/2 rounded-full"
                style={{
                  width: p.size,
                  height: p.size,
                  background: next.tier.color,
                }}
                initial={{ x: 0, y: 0, opacity: 0, scale: 0 }}
                animate={{
                  x: p.x,
                  y: p.y,
                  opacity: [0, 1, 0],
                  scale: [0, 1, 0.4],
                }}
                transition={{ duration: 1.4, delay: p.delay, ease: 'easeOut' }}
              />
            ))}
          </div>

          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="display text-rl-orange uppercase tracking-[0.4em] text-xs flex items-center justify-center gap-2"
          >
            <Sparkles size={14} /> Tier up <Sparkles size={14} />
          </motion.div>

          <motion.div
            className="display text-3xl sm:text-4xl font-black tracking-wider mt-2 mb-6"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.2 }}
          >
            {playerName} reached
            <div
              className="text-4xl sm:text-5xl mt-2"
              style={{ color: next.tier.color, textShadow: `0 0 30px ${next.tier.glow}` }}
            >
              {next.fullName}
            </div>
          </motion.div>

          <div className="flex items-center justify-center gap-6 sm:gap-10">
            <div className="opacity-50 scale-90">
              <RankBadge mmr={prev.mmr} size="lg" showLabel={false} animate={false} />
              <div className="text-xs mt-1 text-slate-400">{prev.fullName}</div>
            </div>
            <motion.div
              initial={{ scale: 0.4, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ delay: 0.3, type: 'spring', stiffness: 200, damping: 14 }}
              className="relative"
            >
              <RankBadge mmr={next.mmr} size="xl" showLabel={false} />
              <motion.div
                className="absolute inset-0 rounded-full"
                style={{ boxShadow: `0 0 80px ${next.tier.glow}` }}
                animate={{ opacity: [0.4, 1, 0.4] }}
                transition={{ duration: 2, repeat: Infinity }}
              />
            </motion.div>
          </div>

          <button onClick={onClose} className="btn-primary mt-8">
            Let's go
          </button>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
