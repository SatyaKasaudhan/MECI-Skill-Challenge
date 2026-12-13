import { motion } from 'motion/react';

/**
 * Custom animated SVG icons crafted for the MECI Skill Challenge Leaderboard.
 * All animations strictly use GPU-composited properties (transform & opacity)
 * and automatically pause under prefers-reduced-motion.
 */

export function AnimatedCrownTrophy({ className = 'w-14 h-14' }: { className?: string }) {
  return (
    <motion.div
      className={`relative inline-flex items-center justify-center ${className}`}
      whileHover={{ scale: 1.08 }}
      transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
      aria-hidden="true"
    >
      <svg viewBox="0 0 64 64" className="w-full h-full overflow-visible" fill="none">
        <defs>
          <linearGradient id="meciGoldGrad" x1="12" y1="8" x2="52" y2="56" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FDE68A" />
            <stop offset="45%" stopColor="#D4AF37" />
            <stop offset="100%" stopColor="#9A6B12" />
          </linearGradient>
          <linearGradient id="meciGoldRim" x1="16" y1="16" x2="48" y2="44" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFBEB" />
            <stop offset="100%" stopColor="#D4AF37" />
          </linearGradient>
        </defs>

        {/* Subtle golden halo ring */}
        <motion.circle
          cx="32"
          cy="34"
          r="25"
          stroke="#D4AF37"
          strokeWidth="1.25"
          strokeDasharray="4 4"
          opacity="0.45"
          animate={{ rotate: 360 }}
          transition={{ duration: 24, repeat: Infinity, ease: 'linear' }}
          style={{ transformOrigin: '32px 34px' }}
        />

        {/* Floating Crown above trophy */}
        <g className="animate-meci-float">
          <path
            d="M22 14L25.5 8.5L32 13L38.5 8.5L42 14H22Z"
            fill="url(#meciGoldGrad)"
            stroke="#9A6B12"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
          <circle cx="25.5" cy="7.5" r="1.4" fill="#DC2626" />
          <circle cx="32" cy="7" r="1.6" fill="#FDE68A" />
          <circle cx="38.5" cy="7.5" r="1.4" fill="#DC2626" />
        </g>

        {/* Trophy Handles */}
        <path
          d="M19 22H13.5C13.5 29.5 16.5 34 22 35"
          stroke="url(#meciGoldGrad)"
          strokeWidth="2.8"
          strokeLinecap="round"
        />
        <path
          d="M45 22H50.5C50.5 29.5 47.5 34 42 35"
          stroke="url(#meciGoldGrad)"
          strokeWidth="2.8"
          strokeLinecap="round"
        />

        {/* Trophy Cup Body */}
        <path
          d="M19 19H45V28C45 35.8 39.2 42 32 42C24.8 42 19 35.8 19 28V19Z"
          fill="url(#meciGoldGrad)"
          stroke="#8A5E0F"
          strokeWidth="1.4"
        />

        {/* Gloss highlight on cup */}
        <path
          d="M23 22V28C23 32.5 25.5 36.2 29 37.8"
          stroke="url(#meciGoldRim)"
          strokeWidth="2"
          strokeLinecap="round"
          opacity="0.7"
        />

        {/* Center star emblem */}
        <motion.path
          d="M32 23.5L33.6 27.1L37.5 27.5L34.5 30L35.4 33.8L32 31.8L28.6 33.8L29.5 30L26.5 27.5L30.4 27.1L32 23.5Z"
          fill="#FFFBEB"
          animate={{ scale: [1, 1.14, 1], opacity: [0.85, 1, 0.85] }}
          transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
          style={{ transformOrigin: '32px 29px' }}
        />

        {/* Stem & Pedestal */}
        <rect x="29" y="42" width="6" height="7" rx="1" fill="#B48A1E" />
        <path d="M22 49H42L44.5 55H19.5L22 49Z" fill="#101014" stroke="#D4AF37" strokeWidth="1.3" />
        <rect x="26" y="51.3" width="12" height="1.6" rx="0.8" fill="#D4AF37" />

        {/* Subtle geometric sparkle dots */}
        <motion.path
          d="M11 16L12 13L13 16L16 17L13 18L12 21L11 18L8 17L11 16Z"
          fill="#D4AF37"
          animate={{ opacity: [0.25, 1, 0.25], scale: [0.85, 1.15, 0.85] }}
          transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
          style={{ transformOrigin: '12px 17px' }}
        />
        <motion.path
          d="M52 13L52.8 10.5L53.6 13L56 13.8L53.6 14.6L52.8 17L52 14.6L49.5 13.8L52 13Z"
          fill="#DC2626"
          animate={{ opacity: [0.2, 0.95, 0.2], scale: [0.8, 1.1, 0.8] }}
          transition={{ duration: 2.6, delay: 0.7, repeat: Infinity, ease: 'easeInOut' }}
          style={{ transformOrigin: '52.8px 13.8px' }}
        />
      </svg>
    </motion.div>
  );
}

export function AnimatedSilverMedal({ className = 'w-12 h-12' }: { className?: string }) {
  return (
    <motion.div
      className={`relative inline-flex items-center justify-center ${className}`}
      whileHover={{ scale: 1.08 }}
      transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
      aria-hidden="true"
    >
      <svg viewBox="0 0 64 64" className="w-full h-full overflow-visible" fill="none">
        <defs>
          <linearGradient id="meciSilverGrad" x1="16" y1="22" x2="48" y2="54" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#F8FAFC" />
            <stop offset="50%" stopColor="#CBD5E1" />
            <stop offset="100%" stopColor="#64748B" />
          </linearGradient>
        </defs>
        <g className="animate-meci-swing">
          {/* Ribbon */}
          <path d="M21 8H31L33 24H26L21 8Z" fill="#DC2626" />
          <path d="M43 8H33L31 24H38L43 8Z" fill="#1E293B" />
          {/* Medal Disc */}
          <circle cx="32" cy="39" r="16" fill="url(#meciSilverGrad)" stroke="#475569" strokeWidth="1.5" />
          <circle cx="32" cy="39" r="12" stroke="#FFFFFF" strokeWidth="1.2" strokeDasharray="3 2" opacity="0.8" />
          {/* Number 2 */}
          <text
            x="32"
            y="44"
            textAnchor="middle"
            fontSize="15"
            fontWeight="800"
            fill="#1E293B"
            fontFamily="JetBrains Mono, monospace"
          >
            2
          </text>
        </g>
      </svg>
    </motion.div>
  );
}

export function AnimatedBronzeShield({ className = 'w-12 h-12' }: { className?: string }) {
  return (
    <motion.div
      className={`relative inline-flex items-center justify-center ${className}`}
      whileHover={{ scale: 1.08 }}
      transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
      aria-hidden="true"
    >
      <svg viewBox="0 0 64 64" className="w-full h-full overflow-visible" fill="none">
        <defs>
          <linearGradient id="meciBronzeGrad" x1="16" y1="14" x2="48" y2="54" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FDBA74" />
            <stop offset="50%" stopColor="#D97706" />
            <stop offset="100%" stopColor="#7C2D12" />
          </linearGradient>
        </defs>
        <g className="animate-meci-breathe" style={{ transformOrigin: '32px 34px' }}>
          {/* Ribbon tails */}
          <path d="M23 44L19 56L26 52L29 56L30 45" fill="#DC2626" opacity="0.9" />
          <path d="M41 44L45 56L38 52L35 56L34 45" fill="#991B1B" opacity="0.9" />
          {/* Shield Crest */}
          <path
            d="M32 10L48 16.5V31.5C48 41.2 41.2 48.2 32 52C22.8 48.2 16 41.2 16 31.5V16.5L32 10Z"
            fill="url(#meciBronzeGrad)"
            stroke="#7C2D12"
            strokeWidth="1.5"
          />
          <path
            d="M32 15L43.5 19.8V31C43.5 38.2 38.5 43.6 32 46.6C25.5 43.6 20.5 38.2 20.5 31V19.8L32 15Z"
            stroke="#FFEDD5"
            strokeWidth="1.1"
            opacity="0.7"
          />
          <text
            x="32"
            y="36.5"
            textAnchor="middle"
            fontSize="15"
            fontWeight="800"
            fill="#FFFBEB"
            fontFamily="JetBrains Mono, monospace"
          >
            3
          </text>
        </g>
      </svg>
    </motion.div>
  );
}

export function AnimatedKpiIcon({
  variant,
}: {
  variant: 'participants' | 'submissions' | 'accuracy' | 'peak';
}) {
  if (variant === 'participants') {
    return (
      <svg viewBox="0 0 36 36" className="w-9 h-9 shrink-0" fill="none" aria-hidden="true">
        <rect width="36" height="36" rx="10" className="fill-slate-100 dark:fill-zinc-900" />
        <motion.g
          animate={{ y: [0, -1.5, 0] }}
          transition={{ duration: 2.8, repeat: Infinity, ease: 'easeInOut' }}
        >
          <circle cx="15" cy="14" r="3.5" stroke="#DC2626" strokeWidth="1.8" />
          <path d="M9.5 24.5C9.5 21.4 12 19.5 15 19.5C18 19.5 20.5 21.4 20.5 24.5" stroke="#DC2626" strokeWidth="1.8" strokeLinecap="round" />
        </motion.g>
        <motion.g
          animate={{ y: [0, -1.5, 0] }}
          transition={{ duration: 2.8, delay: 0.45, repeat: Infinity, ease: 'easeInOut' }}
        >
          <circle cx="23" cy="15.5" r="2.6" className="stroke-slate-600 dark:stroke-zinc-400" strokeWidth="1.6" />
          <path d="M21 24C21.6 21.9 23.1 20.8 25 20.8C26.7 20.8 28 22 28.4 24" className="stroke-slate-600 dark:stroke-zinc-400" strokeWidth="1.6" strokeLinecap="round" />
        </motion.g>
      </svg>
    );
  }

  if (variant === 'submissions') {
    return (
      <svg viewBox="0 0 36 36" className="w-9 h-9 shrink-0" fill="none" aria-hidden="true">
        <rect width="36" height="36" rx="10" className="fill-emerald-50 dark:fill-emerald-950/40" />
        <rect x="10" y="9" width="16" height="18" rx="3" stroke="#16A34A" strokeWidth="1.7" />
        <motion.path
          d="M14 18.5L17 21.5L22.5 15"
          stroke="#16A34A"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={{ pathLength: 0.2, opacity: 0.6 }}
          animate={{ pathLength: [0.2, 1, 1], opacity: [0.6, 1, 1] }}
          transition={{ duration: 2.4, repeat: Infinity, repeatDelay: 1.5, ease: 'easeOut' }}
        />
      </svg>
    );
  }

  if (variant === 'accuracy') {
    return (
      <svg viewBox="0 0 36 36" className="w-9 h-9 shrink-0" fill="none" aria-hidden="true">
        <rect width="36" height="36" rx="10" className="fill-blue-50 dark:fill-blue-950/40" />
        <circle cx="18" cy="18" r="8.5" className="stroke-slate-300 dark:stroke-zinc-700" strokeWidth="2.2" />
        <motion.circle
          cx="18"
          cy="18"
          r="8.5"
          stroke="#2563EB"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeDasharray="36 54"
          animate={{ rotate: [0, 360] }}
          transition={{ duration: 8, repeat: Infinity, ease: 'linear' }}
          style={{ transformOrigin: '18px 18px' }}
        />
        <circle cx="18" cy="18" r="2.2" fill="#2563EB" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 36 36" className="w-9 h-9 shrink-0" fill="none" aria-hidden="true">
      <rect width="36" height="36" rx="10" className="fill-amber-50 dark:fill-amber-950/40" />
      <motion.path
        d="M19.5 8.5L12 19.5H17.8L16.5 27.5L24 16.5H18.2L19.5 8.5Z"
        fill="#D4AF37"
        stroke="#B45309"
        strokeWidth="1.2"
        strokeLinejoin="round"
        animate={{ scale: [1, 1.1, 1] }}
        transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
        style={{ transformOrigin: '18px 18px' }}
      />
    </svg>
  );
}

export function AnimatedRankIcon({ rank }: { rank: number }) {
  if (rank === 1) {
    return (
      <motion.svg
        viewBox="0 0 20 20"
        className="w-4 h-4 shrink-0 inline-block"
        fill="none"
        animate={{ y: [0, -1.5, 0] }}
        transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
        aria-hidden="true"
      >
        <path
          d="M3 14.5L4.5 6.5L8.2 10L10 5L11.8 10L15.5 6.5L17 14.5H3Z"
          fill="#D4AF37"
          stroke="#9A6B12"
          strokeWidth="1.1"
          strokeLinejoin="round"
        />
      </motion.svg>
    );
  }
  if (rank === 2) {
    return (
      <svg viewBox="0 0 20 20" className="w-4 h-4 shrink-0 inline-block" fill="none" aria-hidden="true">
        <circle cx="10" cy="10" r="6.5" fill="#CBD5E1" stroke="#64748B" strokeWidth="1.2" />
        <path d="M10 6.5L11.1 8.8L13.6 9.1L11.8 10.8L12.2 13.3L10 12.1L7.8 13.3L8.2 10.8L6.4 9.1L8.9 8.8L10 6.5Z" fill="#334155" />
      </svg>
    );
  }
  if (rank === 3) {
    return (
      <svg viewBox="0 0 20 20" className="w-4 h-4 shrink-0 inline-block" fill="none" aria-hidden="true">
        <path
          d="M10 3.5L15.5 6V10.8C15.5 14 13.1 16.3 10 17.5C6.9 16.3 4.5 14 4.5 10.8V6L10 3.5Z"
          fill="#D97706"
          stroke="#92400E"
          strokeWidth="1.1"
        />
      </svg>
    );
  }
  return null;
}
