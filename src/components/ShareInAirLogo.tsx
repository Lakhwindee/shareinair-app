import React, { useState, useEffect, useRef } from 'react';
import { Camera, Check, Upload, Trash2 } from 'lucide-react';

interface LogoProps {
  className?: string;
  showText?: boolean;
  size?: 'sm' | 'md' | 'lg';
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
  const iconSize = size === 'sm' ? 46 : size === 'lg' ? 76 : 58;
  const textSize = size === 'sm' ? 'text-base' : size === 'lg' ? 'text-xl' : 'text-lg sm:text-xl';
  const subtitleSize = size === 'sm' ? 'text-[8px]' : size === 'lg' ? 'text-[10px]' : 'text-[8.5px]';

  const [customLogo, setCustomLogo] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [showUploadSuccess, setShowUploadSuccess] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    // 1. First check if static public/logo.png is reachable
    const testImg = new Image();
    testImg.onload = () => {
      setCustomLogo('/logo.png?v=' + Date.now());
    };
    testImg.onerror = () => {
      // 2. Fetch locked permanent deployment logo from backend
      fetch('/api/logo')
        .then((res) => res.json())
        .then((data) => {
          if (data && data.logoDataUrl) {
            setCustomLogo(data.logoDataUrl);
          } else {
            try {
              const saved = localStorage.getItem('airshare_custom_logo');
              if (saved) setCustomLogo(saved);
            } catch {}
          }
        })
        .catch(() => {
          try {
            const saved = localStorage.getItem('airshare_custom_logo');
            if (saved) setCustomLogo(saved);
          } catch {}
        });
    };
    testImg.src = '/logo.png';
  }, []);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = reader.result as string;
      setCustomLogo(dataUrl);
      try {
        localStorage.setItem('airshare_custom_logo', dataUrl);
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
    setCustomLogo(null);
    try {
      localStorage.removeItem('airshare_custom_logo');
    } catch {}
  };

  return (
    <div className={`flex items-center gap-3 select-none relative group ${className}`}>
      {/* Hidden File Input for uploading PNG logo directly from phone or computer */}
      {allowUpload && (
        <input 
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="hidden"
          onChange={handleFileChange}
        />
      )}

      {/* Logo Graphic in Frosted Glass Window Box */}
      <div 
        className={`relative flex items-center justify-center shrink-0 rounded-2xl p-2 shadow-sm group/box overflow-hidden ${
          theme === 'light'
            ? 'bg-slate-900 border border-slate-800 shadow-md shadow-slate-900/10'
            : 'bg-white/[0.08] backdrop-blur-xl border border-white/25 shadow-xl shadow-black/30'
        }`}
      >
        {customLogo ? (
          <img 
            src={customLogo} 
            alt="ShareInAir Official Logo" 
            style={{ height: iconSize, width: iconSize, minWidth: iconSize, maxHeight: iconSize }}
            className="object-contain rounded-xl drop-shadow-[0_8px_20px_rgba(56,189,248,0.5)]"
          />
        ) : (
          /* Aerodynamic 3D Falcon Vector Emblem matching the official ShareInAir brand identity */
          <svg 
            width={iconSize} 
            height={iconSize} 
            viewBox="0 0 160 160" 
            fill="none" 
            xmlns="http://www.w3.org/2000/svg"
            className="drop-shadow-[0_8px_20px_rgba(56,189,248,0.5)]"
          >
            <defs>
              {/* Chrome Silver Gradient for Upper Wings */}
              <linearGradient id="chromeSilverWing" x1="40" y1="20" x2="140" y2="120" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#ffffff" />
                <stop offset="25%" stopColor="#f8fafc" />
                <stop offset="55%" stopColor="#cbd5e1" />
                <stop offset="85%" stopColor="#94a3b8" />
                <stop offset="100%" stopColor="#475569" />
              </linearGradient>

              {/* Electric Blue Gradient for Feathers */}
              <linearGradient id="electricBlueFeathers" x1="20" y1="50" x2="120" y2="130" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#38bdf8" />
                <stop offset="35%" stopColor="#0ea5e9" />
                <stop offset="70%" stopColor="#0284c7" />
                <stop offset="100%" stopColor="#1e3a8a" />
              </linearGradient>

              {/* Cyan Speed Lines Gradient */}
              <linearGradient id="cyanSpeedGrad" x1="0" y1="0" x2="100" y2="0" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#0284c7" stopOpacity="0.4" />
                <stop offset="100%" stopColor="#38bdf8" />
              </linearGradient>

              {/* Silver Speed Line Gradient */}
              <linearGradient id="silverSpeedGrad" x1="0" y1="0" x2="100" y2="0" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#64748b" stopOpacity="0.4" />
                <stop offset="100%" stopColor="#e2e8f0" />
              </linearGradient>

              {/* Beak Gradient */}
              <linearGradient id="beakGrad" x1="130" y1="80" x2="155" y2="95" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#334155" />
                <stop offset="70%" stopColor="#1e293b" />
                <stop offset="100%" stopColor="#0f172a" />
              </linearGradient>
            </defs>

            {/* SPEED LINES (Horizontal trailing wind streaks) */}
            <rect x="12" y="62" width="28" height="5" rx="2.5" fill="url(#cyanSpeedGrad)" />
            <rect x="24" y="74" width="34" height="5" rx="2.5" fill="url(#silverSpeedGrad)" />
            <rect x="6" y="86" width="56" height="5.5" rx="2.75" fill="url(#cyanSpeedGrad)" />
            <rect x="30" y="98" width="40" height="5" rx="2.5" fill="url(#cyanSpeedGrad)" />

            {/* LOWER FEATHER LAYER 1 (Electric Blue Primary Plumes) */}
            <path 
              d="M32 46C46 54 62 82 78 98C70 106 58 112 44 116C36 94 32 68 32 46Z" 
              fill="url(#electricBlueFeathers)" 
              stroke="#7dd3fc"
              strokeWidth="0.8"
            />
            <path 
              d="M44 60C58 70 78 96 98 108C86 118 72 122 56 126C46 104 44 80 44 60Z" 
              fill="url(#electricBlueFeathers)" 
              stroke="#38bdf8"
              strokeWidth="0.8"
            />
            <path 
              d="M58 74C74 86 96 108 116 116C104 126 88 130 68 132C60 114 58 92 58 74Z" 
              fill="url(#electricBlueFeathers)" 
              stroke="#0284c7"
              strokeWidth="0.8"
            />

            {/* MAIN SILVER CHROME WING CREST (Sweeping Aerodynamic Upper Wing) */}
            <path 
              d="M38 34C60 16 100 14 130 42C144 56 150 78 142 96C138 90 128 82 118 78C98 70 74 74 54 62C44 56 38 46 38 34Z" 
              fill="url(#chromeSilverWing)" 
              stroke="#ffffff" 
              strokeWidth="1.2"
              strokeLinejoin="round"
            />

            {/* SECONDARY SILVER WING ACCENT (Center Bevel Layer) */}
            <path 
              d="M56 46C76 34 108 36 134 60C140 68 144 78 138 90C128 78 112 70 94 68C76 66 64 60 56 46Z" 
              fill="#ffffff" 
              fillOpacity="0.85"
            />

            {/* FALCON HEAD & CREST (Facing right with sharp aerodynamic line) */}
            <path 
              d="M110 74C122 72 134 76 144 84C148 88 150 92 144 96C136 100 124 104 114 102C106 94 106 82 110 74Z" 
              fill="url(#chromeSilverWing)" 
              stroke="#cbd5e1"
              strokeWidth="0.8"
            />

            {/* CURVED SHARP BEAK */}
            <path 
              d="M144 86C152 88 156 94 154 99C151 101 146 101 142 98C143 94 144 90 144 86Z" 
              fill="url(#beakGrad)" 
            />

            {/* PIERCING CYAN HAWK EYE */}
            <ellipse cx="132" cy="85" rx="3" ry="2" fill="#00f0ff" />
            <circle cx="132.5" cy="85" r="1.2" fill="#0f172a" />
            <circle cx="133" cy="84.5" r="0.5" fill="#ffffff" />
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
            {customLogo && (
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
                  : 'text-sky-400 drop-shadow-[0_2px_6px_rgba(56,189,248,0.7)]'
              } ${textSize}`}
            >
              Air
            </span>
          </div>
          {showSubtitle && (
            <span
              className={`${subtitleSize} uppercase tracking-[0.2em] font-extrabold mt-1 ${
                theme === 'light' ? 'text-slate-500' : 'text-sky-300/80'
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
