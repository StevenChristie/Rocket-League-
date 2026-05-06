import { motion } from 'framer-motion';
import { rankFromMmr } from '../lib/ranks.js';

/**
 * Animated MMR progress bar showing progression through the current division.
 * Animates from `previousMmr` to `mmr` when the prop updates.
 */
export default function MmrBar({ mmr, previousMmr, label = 'Division progress' }) {
  const rank = rankFromMmr(mmr);
  const prevRank = previousMmr != null ? rankFromMmr(previousMmr) : rank;

  return (
    <div className="w-full">
      <div className="flex items-center justify-between mb-2">
        <span className="label">{label}</span>
        <span className="text-xs text-slate-400 tabular-nums">
          {Math.round(rank.mmr - rank.divisionMin)} / {Math.round(rank.divisionMax - rank.divisionMin)}
        </span>
      </div>
      <div className="relative h-3 rounded-full bg-white/5 overflow-hidden border border-white/5">
        <motion.div
          className="absolute inset-y-0 left-0 rounded-full"
          style={{
            background: `linear-gradient(90deg, ${rank.tier.color}, ${rank.tier.color}cc)`,
            boxShadow: `0 0 12px ${rank.tier.glow}`,
          }}
          initial={{ width: `${prevRank.progressInDivision * 100}%` }}
          animate={{ width: `${rank.progressInDivision * 100}%` }}
          transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
        />
        {/* Shimmer overlay */}
        <div className="absolute inset-0 pointer-events-none animate-shimmer opacity-40"
          style={{
            background:
              'linear-gradient(90deg, transparent, rgba(255,255,255,0.18), transparent)',
            backgroundSize: '1000px 100%',
          }}
        />
      </div>
    </div>
  );
}
