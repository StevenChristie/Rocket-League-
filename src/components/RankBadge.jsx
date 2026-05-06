import { motion } from 'framer-motion';
import { rankFromMmr } from '../lib/ranks.js';

/**
 * Animated rank badge — chevron stack with the tier color.
 * Sizes: 'sm' | 'md' | 'lg' | 'xl'
 */
export default function RankBadge({ mmr, size = 'md', showLabel = true, animate = true }) {
  const rank = rankFromMmr(mmr);
  const sizeMap = {
    sm: { box: 'w-10 h-10', stroke: 2.5, label: 'text-[10px]' },
    md: { box: 'w-16 h-16', stroke: 3, label: 'text-xs' },
    lg: { box: 'w-24 h-24', stroke: 3.5, label: 'text-sm' },
    xl: { box: 'w-40 h-40', stroke: 4, label: 'text-base' },
  };
  const s = sizeMap[size] || sizeMap.md;

  const chevronCount = rank.range.divisions > 1 ? rank.division : 3;
  const isSSL = rank.tier.key === 'ssl';

  return (
    <div className="flex flex-col items-center gap-2">
      <motion.div
        className={`relative ${s.box}`}
        initial={animate ? { scale: 0.6, opacity: 0, rotate: -20 } : false}
        animate={{ scale: 1, opacity: 1, rotate: 0 }}
        transition={{ type: 'spring', stiffness: 220, damping: 18 }}
      >
        <svg viewBox="0 0 100 100" className="w-full h-full drop-shadow-lg">
          <defs>
            <radialGradient id={`grad-${rank.tier.key}`} cx="50%" cy="40%" r="60%">
              <stop offset="0%" stopColor={rank.tier.color} stopOpacity="0.9" />
              <stop offset="100%" stopColor={rank.tier.color} stopOpacity="0.35" />
            </radialGradient>
            <linearGradient id={`shine-${rank.tier.key}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fff" stopOpacity="0.5" />
              <stop offset="100%" stopColor="#fff" stopOpacity="0" />
            </linearGradient>
          </defs>

          {/* Hexagonal shield */}
          <polygon
            points="50,4 92,26 92,74 50,96 8,74 8,26"
            fill={`url(#grad-${rank.tier.key})`}
            stroke={rank.tier.color}
            strokeWidth={s.stroke}
            strokeLinejoin="round"
          />
          {/* Inner highlight */}
          <polygon
            points="50,12 84,30 84,52 50,42 16,52 16,30"
            fill={`url(#shine-${rank.tier.key})`}
            opacity="0.6"
          />

          {/* Chevron stack representing division */}
          {Array.from({ length: chevronCount }).map((_, i) => (
            <polyline
              key={i}
              points={`30,${52 + i * 10} 50,${62 + i * 10} 70,${52 + i * 10}`}
              fill="none"
              stroke="#fff"
              strokeOpacity={0.95 - i * 0.18}
              strokeWidth={s.stroke + 1}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ))}

          {/* SSL gets a star instead */}
          {isSSL && (
            <polygon
              points="50,30 56,46 73,46 59,56 64,72 50,62 36,72 41,56 27,46 44,46"
              fill="#fff"
              opacity="0.95"
            />
          )}
        </svg>

        {/* Pulsing glow */}
        <motion.div
          className="absolute inset-0 rounded-full"
          style={{ boxShadow: `0 0 28px ${rank.tier.glow}` }}
          animate={animate ? { opacity: [0.5, 0.9, 0.5] } : false}
          transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
        />
      </motion.div>

      {showLabel && (
        <div className="flex flex-col items-center">
          <span
            className={`display font-bold ${s.label} uppercase tracking-widest`}
            style={{ color: rank.tier.color }}
          >
            {rank.fullName}
          </span>
          <span className="text-[10px] text-slate-400 tabular-nums">
            {Math.round(rank.mmr)} MMR
          </span>
        </div>
      )}
    </div>
  );
}
