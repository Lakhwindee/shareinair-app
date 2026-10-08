import React from 'react';

interface ShiningPartitionLineProps {
  className?: string;
  glowColor?: string;
}

export const ShiningPartitionLine: React.FC<ShiningPartitionLineProps> = ({
  className = '',
}) => {
  const isAbsolute = className.includes('absolute');
  const positionClass = isAbsolute ? '' : 'relative';

  return (
    <div
      className={`w-full h-[2px] bg-gradient-to-r from-transparent via-sky-400/60 to-transparent overflow-hidden pointer-events-none select-none max-h-[2px] leading-none ${positionClass} ${className}`}
      style={{ clipPath: 'inset(0 0 0 0)' }}
    >
      {/* Base Subtle Ambient Underglow */}
      <div className="absolute inset-0 bg-gradient-to-r from-transparent via-cyan-300/60 to-transparent animate-beam-ambient" />

      {/* 4D Motion VFX: High-Energy Travelling Laser Light Beam */}
      <div className="absolute inset-y-0 w-72 sm:w-96 animate-shining-beam overflow-hidden">
        {/* Intense Core Light strictly within 2px height */}
        <div className="h-full w-full bg-gradient-to-r from-transparent via-cyan-100 via-white via-cyan-100 to-transparent shadow-[0_0_8px_rgba(255,255,255,0.9)]" />
        {/* Subtle Horizontal Flare strictly within line bounds */}
        <div className="absolute inset-0 bg-gradient-to-r from-transparent via-sky-200 to-transparent opacity-80" />
      </div>
    </div>
  );
};
