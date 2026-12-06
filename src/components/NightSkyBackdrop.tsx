import React, { useEffect, useRef } from 'react';
import deepSpaceDarkMobile from '../assets/images/deep_space_dark_mobile_1796593596610.jpg';
import deepSpaceDarkDesktop from '../assets/images/deep_space_dark_desktop_1796593597635.jpg';

interface MicroStar {
  x: number;
  y: number;
  radius: number;
  baseAlpha: number;
  twinkleAmp: number;
  twinkleSpeed: number;
  phase: number;
  color: string;
}

const SPECTRAL_TINTS = [
  '255, 255, 255', // Pure starlight
  '255, 255, 255',
  '219, 234, 254', // Subtle ice-blue
  '254, 243, 199', // Faint warm starlight
];

export const NightSkyBackdrop: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const motionQuery =
      typeof window !== 'undefined' && window.matchMedia
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;
    let prefersReducedMotion = Boolean(motionQuery?.matches);

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const createMicroStars = (w: number, h: number): MicroStar[] => {
      const area = w * h;
      const count = Math.max(70, Math.min(150, Math.round(area / 7500)));
      const stars: MicroStar[] = [];

      for (let i = 0; i < count; i++) {
        const radius = 0.35 + Math.random() * 0.5;
        stars.push({
          x: Math.random(),
          y: Math.random(),
          radius,
          baseAlpha: 0.16 + Math.random() * 0.42,
          twinkleAmp: 0.25 + Math.random() * 0.45,
          twinkleSpeed: 0.35 + Math.random() * 0.9,
          phase: Math.random() * Math.PI * 2,
          color: SPECTRAL_TINTS[Math.floor(Math.random() * SPECTRAL_TINTS.length)],
        });
      }

      return stars;
    };

    let stars = createMicroStars(width, height);
    let rafId = 0;

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      stars = createMicroStars(width, height);
    };

    const drawFrame = (now: number, staticOnly: boolean) => {
      const t = now * 0.001;
      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < stars.length; i++) {
        const s = stars[i];
        const twinkle = staticOnly
          ? 1
          : 1 - s.twinkleAmp * 0.5 + Math.sin(t * s.twinkleSpeed + s.phase) * (s.twinkleAmp * 0.5);
        const alpha = Math.max(0.05, Math.min(0.65, s.baseAlpha * twinkle));

        ctx.fillStyle = `rgba(${s.color}, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(s.x * width, s.y * height, s.radius, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    const tick = (now: number) => {
      if (!document.hidden && !prefersReducedMotion) {
        drawFrame(now, false);
      }
      if (!prefersReducedMotion) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const handleMotionChange = (e: MediaQueryListEvent) => {
      prefersReducedMotion = e.matches;
      window.cancelAnimationFrame(rafId);
      if (prefersReducedMotion) {
        drawFrame(performance.now(), true);
      } else {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    resize();
    if (prefersReducedMotion) {
      drawFrame(performance.now(), true);
    } else {
      rafId = window.requestAnimationFrame(tick);
    }

    window.addEventListener('resize', resize);
    motionQuery?.addEventListener?.('change', handleMotionChange);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      motionQuery?.removeEventListener?.('change', handleMotionChange);
    };
  }, []);

  return (
    <div
      id="night-sky-backdrop"
      aria-hidden="true"
      className="fixed inset-0 z-0 overflow-hidden pointer-events-none select-none bg-[#010206]"
    >
      {/* Mobile Minimalist Deep Space Telescope View */}
      <img
        src={deepSpaceDarkMobile}
        alt=""
        decoding="async"
        className="sm:hidden absolute inset-0 w-full h-full object-cover object-center opacity-90"
      />

      {/* Desktop / Tablet Minimalist Deep Space Telescope View */}
      <img
        src={deepSpaceDarkDesktop}
        alt=""
        decoding="async"
        className="hidden sm:block absolute inset-0 w-full h-full object-cover object-center opacity-90"
      />

      {/* Subtle Micro-Star Shimmer Layer */}
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full block opacity-75" />

      {/* Subtle Deep Darkness & Edge Readability Vignette */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, rgba(1, 2, 6, 0.45) 0%, rgba(1, 2, 6, 0.14) 22%, rgba(1, 2, 6, 0.14) 78%, rgba(1, 2, 6, 0.58) 100%)',
        }}
      />
    </div>
  );
};
