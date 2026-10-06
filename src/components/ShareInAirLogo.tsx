import React, { useState, useEffect, useRef } from 'react';
import { Check, Upload, Trash2 } from 'lucide-react';

interface LogoProps {
  className?: string;
  showText?: boolean;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  showSubtitle?: boolean;
  allowUpload?: boolean;
  theme?: 'dark' | 'light';
}

export const ShareInAirLogo: React.FC<LogoProps> = ({ 
  className = '', 
  showText = true, 
  size = 'md',
  showSubtitle = true,
  allowUpload = false,
  theme = 'dark',
}) => {
  const iconSize = size === 'xs' ? 24 : size === 'sm' ? 36 : size === 'lg' ? 76 : 52;
  const textSize = size === 'xs' ? 'text-xs' : size === 'sm' ? 'text-base font-bold' : size === 'lg' ? 'text-xl font-black' : 'text-lg sm:text-xl font-black';
  const subtitleSize = size === 'xs' ? 'text-[9px]' : size === 'sm' ? 'text-[10px]' : size === 'lg' ? 'text-sm' : 'text-xs';
  const shouldShowSubtitle = showSubtitle && (size === 'md' || size === 'lg');

  const [customUserUpload, setCustomUserUpload] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [showUploadSuccess, setShowUploadSuccess] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    // Check if user has explicitly uploaded a manual custom file
    try {
      const savedUserCustom = localStorage.getItem('airshare_user_manual_logo');
      if (savedUserCustom) {
        setCustomUserUpload(savedUserCustom);
      }
    } catch {}
  }, []);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = reader.result as string;
      setCustomUserUpload(dataUrl);
      try {
        localStorage.setItem('airshare_user_manual_logo', dataUrl);
      } catch {}

      try {
        setIsUploading(true);
        const res = await fetch('/api/save-logo', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ logoDataUrl: dataUrl }),
        });
        if (res.ok) {
          setShowUploadSuccess(true);
          setTimeout(() => setShowUploadSuccess(false), 3000);
        }
      } catch (err) {
        console.error('Failed to save custom logo to server:', err);
      } finally {
        setIsUploading(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleResetLogo = (e: React.MouseEvent) => {
    e.stopPropagation();
    setCustomUserUpload(null);
    try {
      localStorage.removeItem('airshare_user_manual_logo');
      localStorage.removeItem('airshare_custom_logo');
    } catch {}
  };

  return (
    <div className={`flex items-center gap-3 select-none relative group ${className}`}>
        {/* Hidden File Input for uploading PNG logo directly if allowed */}
        {allowUpload && (
          <input 
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={handleFileChange}
          />
        )}

        {/* 4D Logo Box Container with Dynamic 3D Perspective Glow */}
        <div 
          className={`relative flex items-center justify-center shrink-0 rounded-2xl group/box transition-transform duration-300 group-hover:scale-105 ${
            theme === 'light'
              ? 'shadow-lg shadow-sky-950/15'
              : 'shadow-xl shadow-cyan-950/40'
          }`}
          style={{ width: iconSize, height: iconSize }}
        >
          {customUserUpload ? (
            <img 
              src={customUserUpload} 
              alt="ShareInAir Custom Logo" 
              style={{ height: iconSize, width: iconSize, minWidth: iconSize, maxHeight: iconSize }}
              className="object-contain rounded-2xl drop-shadow-[0_8px_20px_rgba(56,189,248,0.45)]"
            />
          ) : (
            /* OFFICIAL 4D HYPER-DIMENSIONAL EMBLEM (ULTRA-CLEAR BOLD 'S' IN AIR) */
            <svg 
              width={iconSize} 
              height={iconSize} 
              viewBox="0 0 512 512" 
              fill="none" 
              xmlns="http://www.w3.org/2000/svg"
              className="drop-shadow-[0_8px_24px_rgba(2,132,199,0.6)] transition-all duration-300"
            >
              <defs>
                {/* Background Box Gradient: Vibrant Royal Blue to Deep Space Navy */}
                <linearGradient id={`boxGrad-${iconSize}`} x1="40" y1="30" x2="470" y2="480" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#0284c7" />
                  <stop offset="30%" stopColor="#0369a1" />
                  <stop offset="70%" stopColor="#0c2356" />
                  <stop offset="100%" stopColor="#040b1a" />
                </linearGradient>

                {/* 3D Beveled Box Rim Highlight */}
                <linearGradient id={`rimGrad-${iconSize}`} x1="40" y1="30" x2="470" y2="480" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#ffffff" stopOpacity="0.95" />
                  <stop offset="30%" stopColor="#38bdf8" stopOpacity="0.85" />
                  <stop offset="70%" stopColor="#1d4ed8" stopOpacity="0.4" />
                  <stop offset="100%" stopColor="#7dd3fc" stopOpacity="0.85" />
                </linearGradient>

                {/* Glassmorphic Surface Reflection */}
                <linearGradient id={`glassSheen-${iconSize}`} x1="36" y1="36" x2="260" y2="260" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#ffffff" stopOpacity="0.38" />
                  <stop offset="50%" stopColor="#ffffff" stopOpacity="0.08" />
                  <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
                </linearGradient>

                {/* Wind Stream Gradients */}
                <linearGradient id={`windCyan-${iconSize}`} x1="40" y1="0" x2="470" y2="0" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#00f5ff" stopOpacity="0" />
                  <stop offset="25%" stopColor="#38bdf8" stopOpacity="0.75" />
                  <stop offset="60%" stopColor="#ffffff" stopOpacity="0.95" />
                  <stop offset="85%" stopColor="#38bdf8" stopOpacity="0.65" />
                  <stop offset="100%" stopColor="#0284c7" stopOpacity="0" />
                </linearGradient>

                <linearGradient id={`windBlue-${iconSize}`} x1="40" y1="0" x2="470" y2="0" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#38bdf8" stopOpacity="0" />
                  <stop offset="40%" stopColor="#a5f3fc" stopOpacity="0.85" />
                  <stop offset="70%" stopColor="#ffffff" stopOpacity="0.98" />
                  <stop offset="100%" stopColor="#0284c7" stopOpacity="0" />
                </linearGradient>

                {/* BOLD 'S' MAIN GRADIENT: Pure Brilliant White to Platinum Cyan */}
                <linearGradient id={`sMainGrad-${iconSize}`} x1="140" y1="100" x2="370" y2="470" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#ffffff" />
                  <stop offset="25%" stopColor="#ffffff" />
                  <stop offset="55%" stopColor="#f0f9ff" />
                  <stop offset="80%" stopColor="#e0f2fe" />
                  <stop offset="100%" stopColor="#bae6fd" />
                </linearGradient>

                {/* 3D Extrusion Side Wall Depth Gradient */}
                <linearGradient id={`sExtrude-${iconSize}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#03254c" />
                  <stop offset="50%" stopColor="#01142b" />
                  <stop offset="100%" stopColor="#000814" />
                </linearGradient>

                {/* 4D Deep Drop Shadow */}
                <filter id={`shadow4D-${iconSize}`} x="-20%" y="-20%" width="140%" height="140%">
                  <feDropShadow dx="0" dy="18" stdDeviation="16" floodColor="#010612" floodOpacity="0.85" />
                </filter>

                {/* Ambient Center Air Glow */}
                <radialGradient id={`airGlow-${iconSize}`} cx="256" cy="265" r="210" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#00f5ff" stopOpacity="0.5" />
                  <stop offset="50%" stopColor="#0284c7" stopOpacity="0.22" />
                  <stop offset="85%" stopColor="#000000" stopOpacity="0" />
                </radialGradient>
              </defs>

              {/* 1. 3D Rounded Box Container */}
              <rect x="36" y="36" width="440" height="440" rx="108" fill={`url(#boxGrad-${iconSize})`} />
              <rect x="36" y="36" width="440" height="440" rx="108" fill={`url(#airGlow-${iconSize})`} />

              {/* 2. Glassmorphic Surface Reflection */}
              <path 
                d="M 36 140 C 36 82.63 82.63 36 140 36 L 372 36 C 429.37 36 476 82.63 476 140 L 476 170 C 340 190, 160 260, 36 370 Z" 
                fill={`url(#glassSheen-${iconSize})`} 
              />

              {/* 3. Chamfered 3D Rim */}
              <rect x="36" y="36" width="440" height="440" rx="108" stroke={`url(#rimGrad-${iconSize})`} strokeWidth="6" />
              <rect x="46" y="46" width="420" height="420" rx="98" stroke="#ffffff" strokeWidth="1.5" strokeOpacity="0.25" />

              {/* 4. HAWA / WIND CURRENTS IN BACKGROUND */}
              <g opacity="0.85">
                <path 
                  d="M 50 145 C 130 115, 200 140, 275 130 C 350 120, 405 140, 465 125" 
                  stroke={`url(#windCyan-${iconSize})`} 
                  strokeWidth="7" 
                  strokeLinecap="round" 
                />
                <line x1="80" y1="120" x2="180" y2="120" stroke="#ffffff" strokeWidth="2.5" strokeLinecap="round" strokeOpacity="0.6" strokeDasharray="12 18" />
                <line x1="330" y1="110" x2="430" y2="110" stroke="#38bdf8" strokeWidth="2" strokeLinecap="round" strokeOpacity="0.5" strokeDasharray="8 14" />
              </g>

              <g opacity="0.9">
                <path 
                  d="M 45 285 C 120 305, 195 270, 270 285 C 345 300, 410 275, 468 290" 
                  stroke={`url(#windBlue-${iconSize})`} 
                  strokeWidth="8" 
                  strokeLinecap="round" 
                />
                <line x1="60" y1="265" x2="160" y2="265" stroke="#ffffff" strokeWidth="2.5" strokeLinecap="round" strokeOpacity="0.5" strokeDasharray="10 16" />
                <line x1="360" y1="310" x2="455" y2="310" stroke="#38bdf8" strokeWidth="2" strokeLinecap="round" strokeOpacity="0.6" strokeDasharray="14 14" />
              </g>

              <g opacity="0.8">
                <path 
                  d="M 55 405 C 135 385, 215 415, 295 395 C 375 375, 420 405, 460 390" 
                  stroke={`url(#windCyan-${iconSize})`} 
                  strokeWidth="7" 
                  strokeLinecap="round" 
                />
              </g>

              {/* 5. 3D PHYSICAL EXTRUSION (DEPTH UNDERLAY OF THE 'S') */}
              <g transform="translate(0, 16)">
                <path 
                  d="M 362 170 C 356 114, 314 98, 256 98 C 182 98, 138 138, 138 194 C 138 258, 212 276, 256 290 C 306 304, 368 322, 368 390 C 368 448, 316 476, 256 476 C 188 476, 140 438, 134 380" 
                  stroke={`url(#sExtrude-${iconSize})`} 
                  strokeWidth="60" 
                  strokeLinecap="round" 
                  strokeLinejoin="round" 
                  fill="none" 
                  opacity="0.95" 
                />
              </g>

              {/* 6. THE BOLD, ICONIC 'S' (CRYSTAL CLEAR, RAZOR SHARP, UNMISTAKABLE) */}
              <g filter={`url(#shadow4D-${iconSize})`}>
                {/* Main S Body: Ultra-thick, bold, bright white & platinum */}
                <path 
                  d="M 362 170 C 356 114, 314 98, 256 98 C 182 98, 138 138, 138 194 C 138 258, 212 276, 256 290 C 306 304, 368 322, 368 390 C 368 448, 316 476, 256 476 C 188 476, 140 438, 134 380" 
                  stroke={`url(#sMainGrad-${iconSize})`} 
                  strokeWidth="56" 
                  strokeLinecap="round" 
                  strokeLinejoin="round" 
                  fill="none" 
                />

                {/* Specular Chrome Ridge (Top-Edge Sunlight Glint on 'S') */}
                <path 
                  d="M 346 160 C 342 122, 308 108, 256 108 C 196 108, 152 142, 152 190" 
                  stroke="#ffffff" 
                  strokeWidth="12" 
                  strokeLinecap="round" 
                  fill="none" 
                />

                {/* Lower Loop Chrome Ridge */}
                <path 
                  d="M 240 286 C 290 300, 350 318, 350 384 C 350 432, 308 460, 256 460 C 206 460, 162 432, 150 388" 
                  stroke="#ffffff" 
                  strokeWidth="8" 
                  strokeLinecap="round" 
                  fill="none" 
                  strokeOpacity="0.8" 
                />
              </g>

              {/* 7. AERODYNAMIC AIR SPEED TRAILS ON TERMINALS */}
              <g opacity="0.95">
                <line x1="362" y1="150" x2="425" y2="150" stroke="#38bdf8" strokeWidth="5" strokeLinecap="round" />
                <line x1="375" y1="166" x2="445" y2="166" stroke="#ffffff" strokeWidth="4" strokeLinecap="round" />
                <line x1="362" y1="182" x2="415" y2="182" stroke="#00f5ff" strokeWidth="3" strokeLinecap="round" />
                <line x1="75" y1="368" x2="134" y2="368" stroke="#00f5ff" strokeWidth="3.5" strokeLinecap="round" />
                <line x1="60" y1="384" x2="134" y2="384" stroke="#ffffff" strokeWidth="4.5" strokeLinecap="round" />
                <line x1="85" y1="400" x2="134" y2="400" stroke="#38bdf8" strokeWidth="3" strokeLinecap="round" />
              </g>

              {/* 8. AIR PHOTONS & SPARKS */}
              <polygon points="410,135 414,142 422,142 415,147 418,154 411,150 404,154 407,147 400,142 408,142" fill="#ffffff" />
              <circle cx="411" cy="147" r="3" fill="#00f5ff" />
              <polygon points="105,350 108,355 114,355 109,358 111,364 106,360 101,364 103,358 98,355 104,355" fill="#ffffff" />
              <circle cx="106" cy="360" r="2.5" fill="#00f5ff" />
              <circle cx="256" cy="288" r="4.5" fill="#ffffff" opacity="0.9" />
              <circle cx="280" cy="130" r="3.5" fill="#a5f3fc" opacity="0.8" />
              <circle cx="390" cy="240" r="3" fill="#ffffff" opacity="0.75" />
              <circle cx="120" cy="220" r="3" fill="#38bdf8" opacity="0.8" />
            </svg>
          )}

          {/* Action button overlay: Upload PNG Logo */}
          {allowUpload && (
            <div className="absolute inset-0 bg-slate-950/75 backdrop-blur-sm opacity-0 group-hover/box:opacity-100 transition-opacity flex items-center justify-center gap-1.5 rounded-2xl cursor-pointer">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                title="Upload PNG Logo"
                className="p-1.5 bg-sky-500 hover:bg-sky-400 text-white rounded-lg shadow-md transition-transform hover:scale-110 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
              </button>
              {customUserUpload && (
                <button
                  type="button"
                  onClick={handleResetLogo}
                  title="Reset to Default Vector Emblem"
                  className="p-1.5 bg-rose-600 hover:bg-rose-500 text-white rounded-lg shadow-md transition-transform hover:scale-110 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}

          {/* Upload Success Indicator */}
          {showUploadSuccess && (
            <div className="absolute top-1 right-1 bg-emerald-500 text-white p-1 rounded-full shadow-lg animate-bounce">
              <Check className="w-3 h-3" />
            </div>
          )}
        </div>

        {/* Text and Subtitle */}
        {showText && (
          <div className="flex flex-col">
            <div className="flex items-center tracking-tight font-black leading-none">
              <span
                className={`${
                  theme === 'light'
                    ? 'text-slate-900'
                    : 'text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.8)]'
                } ${textSize}`}
              >
                ShareIn
              </span>
              <span
                className={`${
                  theme === 'light'
                    ? 'text-sky-600'
                    : 'text-sky-400 drop-shadow-[0_2px_8px_rgba(56,189,248,0.7)]'
                } ${textSize}`}
              >
                Air
              </span>
            </div>
            {shouldShowSubtitle && (
              <span
                className={`${subtitleSize} uppercase tracking-wider font-bold mt-0.5 ${
                  theme === 'light' ? 'text-slate-600' : 'text-sky-300'
                }`}
              >
                Your World. In The Cloud.
              </span>
            )}
          </div>
        )}
      </div>
  );
};
