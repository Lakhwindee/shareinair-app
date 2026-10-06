import React from 'react';

interface ShiningPartitionLineProps {
  className?: string;
  glowColor?: string;
}

export const ShiningPartitionLine: React.FC<ShiningPartitionLineProps> = ({
  className = '',
}) => {
  return (
    <div
      className={`relative w-full h-[2px] bg-gradient-to-r from-transparent via-sky-400/40 to-transparent overflow-hidden pointer-events-none ${className}`}
    >
      {/* Base Subtle Ambient Underglow */}
      <div className="absolute inset-0 bg-gradient-to-r from-transparent via-cyan-400/40 to-transparent animate-beam-ambient" />

      {/* 4D Motion VFX: High-Energy Travelling Laser Light Beam */}
      <div className="absolute top-0 bottom-0 w-64 sm:w-96 animate-shining-beam">
        {/* Intense Core Light */}
        <div className="h-full w-full bg-gradient-to-r from-transparent via-cyan-200 via-white via-cyan-200 to-transparent shadow-[0_0_12px_rgba(255,255,255,0.9)]" />
        {/* Volumetric Glowing Plasma Aura */}
        <div className="absolute -top-1.5 -bottom-1.5 inset-x-0 bg-gradient-to-r from-transparent via-sky-300 to-transparent blur-[4px] opacity-95" />
        {/* Outer Spectral 4D Flare */}
        <div className="absolute -top-3 -bottom-3 inset-x-2 bg-gradient-to-r from-transparent via-cyan-400 to-transparent blur-[8px] opacity-75" />
      </div>
    </div>
  );
};
