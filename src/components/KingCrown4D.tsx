import React from 'react';
import { motion } from 'motion/react';

interface KingCrown4DProps {
  className?: string;
}

export const KingCrown4D: React.FC<KingCrown4DProps> = ({ className = '' }) => {
  return (
    <div
      className={`relative select-none pointer-events-none ${className}`}
      style={{ perspective: 1000 }}
      title="Host - Room King"
    >
      {/* 4D Ground Contact Shadow (pulses counter-phase with elevation) */}
      <motion.div
        className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-6 h-1.5 rounded-full bg-black/45 blur-[2px]"
        animate={{
          scaleX: [1.2, 0.8, 1.2],
          opacity: [0.6, 0.25, 0.6],
        }}
        transition={{
          duration: 3,
          repeat: Infinity,
          ease: 'easeInOut',
        }}
      />

      {/* 4D Golden Hyperspace Radiant Aura Glow */}
      <motion.div
        className="absolute -inset-1.5 rounded-full bg-gradient-to-tr from-amber-500/40 via-yellow-400/50 to-amber-300/20 blur-md pointer-events-none"
        animate={{
          scale: [0.9, 1.28, 0.9],
          opacity: [0.5, 0.95, 0.5],
          rotate: [0, 180, 360],
        }}
        transition={{
          duration: 4,
          repeat: Infinity,
          ease: 'easeInOut',
        }}
      />

      {/* Main 4D Levitation & 3D Spatial Rotation Body */}
      <motion.div
        className="relative z-10 filter drop-shadow-[0_4px_8px_rgba(0,0,0,0.5)] drop-shadow-[0_0_12px_rgba(251,191,36,0.7)]"
        style={{ transformStyle: 'preserve-3d' }}
        animate={{
          y: [-4, 3, -4],
          rotateY: [-16, 16, -16],
          rotateX: [12, -8, 12],
          rotateZ: [-3, 3, -3],
          scale: [1, 1.06, 1],
        }}
        transition={{
          duration: 3.2,
          repeat: Infinity,
          ease: 'easeInOut',
        }}
      >
        {/* Crown SVG with Rich 4D Metallic Gradients & Inset Jewels */}
        <div className="relative w-8 h-7 sm:w-9 sm:h-8 flex items-center justify-center">
          <svg
            viewBox="0 0 48 40"
            className="w-full h-full block overflow-visible"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <defs>
              {/* Metallic Gold Gradient for main crown plate */}
              <linearGradient id="kingGoldBody" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#FFF2A3" />
                <stop offset="25%" stopColor="#FBBF24" />
                <stop offset="50%" stopColor="#F59E0B" />
                <stop offset="75%" stopColor="#D97706" />
                <stop offset="100%" stopColor="#92400E" />
              </linearGradient>

              {/* Bevel rim highlight */}
              <linearGradient id="kingGoldRim" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#FFFBEB" />
                <stop offset="50%" stopColor="#FDE68A" />
                <stop offset="100%" stopColor="#B45309" />
              </linearGradient>

              {/* Ruby / Crimson Velvet Base */}
              <linearGradient id="kingVelvetBase" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#7F1D1D" />
                <stop offset="50%" stopColor="#DC2626" />
                <stop offset="100%" stopColor="#991B1B" />
              </linearGradient>

              {/* Diamond Tip Shimmer */}
              <radialGradient id="gemDiamond" cx="35%" cy="35%" r="65%">
                <stop offset="0%" stopColor="#FFFFFF" />
                <stop offset="60%" stopColor="#93C5FD" />
                <stop offset="100%" stopColor="#2563EB" />
              </radialGradient>

              {/* Ruby Tip Shimmer */}
              <radialGradient id="gemRuby" cx="35%" cy="35%" r="65%">
                <stop offset="0%" stopColor="#FECDD3" />
                <stop offset="50%" stopColor="#F43F5E" />
                <stop offset="100%" stopColor="#881337" />
              </radialGradient>

              {/* Emerald Tip Shimmer */}
              <radialGradient id="gemEmerald" cx="35%" cy="35%" r="65%">
                <stop offset="0%" stopColor="#D1FAE5" />
                <stop offset="50%" stopColor="#10B981" />
                <stop offset="100%" stopColor="#064E3B" />
              </radialGradient>
            </defs>

            {/* Back Ambient Shadow */}
            <path
              d="M 4,32 L 8,15 L 18,22 L 24,6 L 30,22 L 40,15 L 44,32 Z"
              fill="#000"
              opacity="0.35"
              transform="translate(0, 2)"
            />

            {/* Crown Main Solid Base Body */}
            <path
              d="M 4,31 L 8,15 L 18,22 L 24,7 L 30,22 L 40,15 L 44,31 C 36,33 12,33 4,31 Z"
              fill="url(#kingGoldBody)"
              stroke="url(#kingGoldRim)"
              strokeWidth="1.2"
              strokeLinejoin="round"
            />

            {/* Royal Velvet Inner Arch Cushion */}
            <path
              d="M 9,30 C 14,24 34,24 39,30 C 31,31.5 17,31.5 9,30 Z"
              fill="url(#kingVelvetBase)"
              opacity="0.9"
            />

            {/* Crown Bottom Headband / Trim with Inset Gold Studs */}
            <path
              d="M 3,31 C 12,34 36,34 45,31 L 44,36 C 36,38 12,38 4,36 Z"
              fill="url(#kingGoldRim)"
              stroke="#78350F"
              strokeWidth="0.8"
            />

            {/* 3 Royal Gemstones on Headband */}
            <circle cx="14" cy="34" r="1.6" fill="url(#gemRuby)" stroke="#FFF" strokeWidth="0.4" />
            <circle cx="24" cy="34.5" r="2.2" fill="url(#gemDiamond)" stroke="#FFF" strokeWidth="0.5" />
            <circle cx="34" cy="34" r="1.6" fill="url(#gemEmerald)" stroke="#FFF" strokeWidth="0.4" />

            {/* 5 Spire Gem Orbs at Crown Peaks */}
            {/* Leftmost peak */}
            <circle cx="8" cy="14" r="2.4" fill="url(#gemEmerald)" stroke="#FFFBEB" strokeWidth="0.6" />
            <circle cx="7.2" cy="13.2" r="0.8" fill="#FFF" />

            {/* Left mid-tier peak */}
            <circle cx="18" cy="22" r="1.8" fill="url(#gemRuby)" stroke="#FFFBEB" strokeWidth="0.5" />

            {/* King Central Grand Peak (Diamond) */}
            <circle cx="24" cy="6" r="3.2" fill="url(#gemDiamond)" stroke="#FFFBEB" strokeWidth="0.8" />
            <circle cx="23" cy="5" r="1.2" fill="#FFF" />

            {/* Right mid-tier peak */}
            <circle cx="30" cy="22" r="1.8" fill="url(#gemRuby)" stroke="#FFFBEB" strokeWidth="0.5" />

            {/* Rightmost peak */}
            <circle cx="40" cy="14" r="2.4" fill="url(#gemEmerald)" stroke="#FFFBEB" strokeWidth="0.6" />
            <circle cx="39.2" cy="13.2" r="0.8" fill="#FFF" />
          </svg>

          {/* 4D Specular Glint / Shimmer Sweeping Across Crown */}
          <div className="absolute inset-0 overflow-hidden pointer-events-none rounded-lg">
            <motion.div
              className="w-8 h-full bg-gradient-to-r from-transparent via-white/85 to-transparent skew-x-[-25deg] blur-[1px]"
              animate={{
                x: ['-120%', '220%'],
              }}
              transition={{
                duration: 2.2,
                repeat: Infinity,
                repeatDelay: 1.2,
                ease: 'easeInOut',
              }}
            />
          </div>

          {/* Sparkle 1 at King Center Diamond */}
          <motion.div
            className="absolute top-0.5 left-[48%] -translate-x-1/2 pointer-events-none"
            animate={{
              scale: [0, 1.4, 0],
              rotate: [0, 90, 180],
              opacity: [0, 1, 0],
            }}
            transition={{
              duration: 1.8,
              repeat: Infinity,
              repeatDelay: 0.8,
              ease: 'easeInOut',
            }}
          >
            <div className="w-2.5 h-2.5 relative flex items-center justify-center">
              <div className="absolute w-2.5 h-0.5 bg-white rounded-full shadow-[0_0_6px_#fff]" />
              <div className="absolute h-2.5 w-0.5 bg-white rounded-full shadow-[0_0_6px_#fff]" />
            </div>
          </motion.div>

          {/* Sparkle 2 at Right Spire */}
          <motion.div
            className="absolute top-2 right-0.5 pointer-events-none"
            animate={{
              scale: [0, 1.2, 0],
              rotate: [0, -90, -180],
              opacity: [0, 1, 0],
            }}
            transition={{
              duration: 2.1,
              repeat: Infinity,
              repeatDelay: 1.5,
              delay: 0.7,
              ease: 'easeInOut',
            }}
          >
            <div className="w-2 h-2 relative flex items-center justify-center">
              <div className="absolute w-2 h-0.5 bg-amber-200 rounded-full shadow-[0_0_5px_#fde68a]" />
              <div className="absolute h-2 w-0.5 bg-amber-200 rounded-full shadow-[0_0_5px_#fde68a]" />
            </div>
          </motion.div>
        </div>
      </motion.div>
    </div>
  );
};
