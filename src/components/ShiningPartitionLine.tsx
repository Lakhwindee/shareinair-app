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
      className={`relative w-full h-[2px] bg-gradient-to-r from-transparent via-sky-400/60 to-transparent overflow-hidden pointer-events-none ${className}`}
    >
      {/* Base Subtle Ambient Underglow */}
      <div className="absolute inset-0 bg-gradient-to-r from-transparent via-cyan-300/60 to-transparent animate-beam-ambient" />

      {/* 4D Motion VFX: High-Energy Travelling Laser Light Beam */}
      <div className="absolute top-0 bottom-0 w-72 sm:w-96 animate-shining-beam">
        {/* Intense Core Light */}
        <div className="h-full w-full bg-gradient-to-r from-transparent via-cyan-100 via-white via-cyan-100 to-transparent shadow-[0_0_18px_rgba(255,255,255,1)]" />
        {/* Volumetric Glowing Plasma Aura */}
        <div className="absolute -top-2 -bottom-2 inset-x-0 bg-gradient-to-r from-transparent via-sky-200 to-transparent blur-[5px] opacity-100" />
        {/* Outer Spectral 4D Flare */}
        <div className="absolute -top-4 -bottom-4 inset-x-2 bg-gradient-to-r from-transparent via-cyan-400 to-transparent blur-[10px] opacity-90" />
      </div>
    </div>
  );
};
