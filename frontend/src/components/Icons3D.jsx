import React from 'react';

/**
 * Custom 3D Isometric & High-Contrast Red / Green / Black SVG Icons & Animated 3D Symbols.
 */

export function Logo3D({ size = 40 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className="icon-3d-float" aria-hidden="true">
      <defs>
        <linearGradient id="rgbShield" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#1b2029" />
          <stop offset="100%" stopColor="#050608" />
        </linearGradient>
        <linearGradient id="emeraldLeaf" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#4ade80" />
          <stop offset="100%" stopColor="#16a34a" />
        </linearGradient>
        <linearGradient id="crimsonEdge" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#f87171" />
          <stop offset="100%" stopColor="#dc2626" />
        </linearGradient>
      </defs>
      <rect x="7" y="9" width="52" height="50" rx="14" fill="#ef4444" opacity="0.32" transform="translate(2,3)" />
      <rect x="6" y="6" width="52" height="50" rx="14" fill="url(#rgbShield)" stroke="url(#crimsonEdge)" strokeWidth="1.8" />
      <path d="M16 12 H48" stroke="rgba(255,255,255,0.25)" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M32 45 V20" stroke="#22c55e" strokeWidth="3.2" strokeLinecap="round" />
      <path d="M32 34 C22 34 19 25 22 19 C28 20 32 27 32 34 Z" fill="url(#emeraldLeaf)" />
      <path d="M32 28 C42 28 45 19 42 13 C36 14 32 21 32 28 Z" fill="url(#crimsonEdge)" />
      <circle cx="32" cy="17" r="3.4" fill="#4ade80" />
    </svg>
  );
}

export function DecisionOrb3D({ decision = 'SELL', size = 76 }) {
  const palette = {
    SELL: { top: '#86efac', mid: '#22c55e', dark: '#052e16', glow: '#22c55e', symbol: '✓' },
    WAIT: { top: '#fca5a5', mid: '#ef4444', dark: '#450a0a', glow: '#ef4444', symbol: '!' },
    'NOT ENOUGH DATA': { top: '#cbd5e1', mid: '#475569', dark: '#0f172a', glow: '#64748b', symbol: '?' },
  }[decision] || { top: '#fca5a5', mid: '#ef4444', dark: '#450a0a', glow: '#ef4444', symbol: '!' };

  const uid = `rgb_orb_${decision.replace(/\s+/g, '_')}`;
  return (
    <svg width={size} height={size} viewBox="0 0 88 88" className="orb-3d-spin-wrap" aria-hidden="true">
      <defs>
        <radialGradient id={uid} cx="32%" cy="28%" r="70%">
          <stop offset="0%" stopColor={palette.top} />
          <stop offset="55%" stopColor={palette.mid} />
          <stop offset="100%" stopColor={palette.dark} />
        </radialGradient>
        <filter id={`${uid}_g`} x="-35%" y="-35%" width="170%" height="170%">
          <feDropShadow dx="0" dy="0" stdDeviation="7" floodColor={palette.glow} floodOpacity="0.6" />
        </filter>
      </defs>
      {/* 3D Orbiting Rings */}
      <ellipse cx="44" cy="44" rx="38" ry="14" transform="rotate(-18 44 44)" fill="none" stroke={palette.mid} strokeOpacity="0.45" strokeWidth="1.6" />
      <ellipse cx="44" cy="44" rx="38" ry="14" transform="rotate(24 44 44)" fill="none" stroke="#ef4444" strokeOpacity="0.35" strokeWidth="1.2" strokeDasharray="4 4" />
      <g filter={`url(#${uid}_g)`}>
        <circle cx="44" cy="44" r="24" fill={`url(#${uid})`} />
        <ellipse cx="36" cy="33" rx="8.5" ry="4.5" transform="rotate(-24 36 33)" fill="rgba(255,255,255,0.48)" />
        <text x="44" y="52" textAnchor="middle" fontSize="24" fontWeight="800" fill="#ffffff">
          {palette.symbol}
        </text>
      </g>
    </svg>
  );
}

export function HeroRadar3D({ size = 56, verdict = 'SELL' }) {
  const accent = verdict === 'WAIT' ? '#ef4444' : '#22c55e';
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className="radar-3d" aria-hidden="true">
      <circle cx="32" cy="32" r="28" fill="#060709" stroke="#1f2430" strokeWidth="1.5" />
      <circle cx="32" cy="32" r="20" fill="none" stroke={accent} strokeOpacity="0.3" strokeWidth="1.2" />
      <circle cx="32" cy="32" r="11" fill="none" stroke="#ef4444" strokeOpacity="0.35" strokeWidth="1.2" />
      <line x1="32" y1="4" x2="32" y2="60" stroke="#1f2430" strokeWidth="1" />
      <line x1="4" y1="32" x2="60" y2="32" stroke="#1f2430" strokeWidth="1" />
      <path d="M32 32 L54 18 A26 26 0 0 1 58 32 Z" fill={accent} fillOpacity="0.28" className="radar-sweep" />
      <circle cx="43" cy="21" r="3" fill={accent} />
      <circle cx="22" cy="41" r="2.5" fill="#ef4444" />
    </svg>
  );
}

export function BarChart3D({ size = 28 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      {/* 3D Isometric Bars */}
      <polygon points="8,36 14,33 14,21 8,24" fill="#15803d" />
      <polygon points="14,33 18,35 18,23 14,21" fill="#22c55e" />
      <polygon points="8,24 14,21 18,23 12,26" fill="#86efac" />

      <polygon points="20,36 26,33 26,14 20,17" fill="#991b1b" />
      <polygon points="26,33 30,35 30,16 26,14" fill="#ef4444" />
      <polygon points="20,17 26,14 30,16 24,19" fill="#fca5a5" />

      <polygon points="32,36 38,33 38,8 32,11" fill="#15803d" />
      <polygon points="38,33 42,35 42,10 38,8" fill="#22c55e" />
      <polygon points="32,11 38,8 42,10 36,13" fill="#86efac" />
    </svg>
  );
}

export function SoilBeaker3D({ size = 28 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <path d="M16 8 H32 L38 38 C38.5 40.5 36.5 42 34 42 H14 C11.5 42 9.5 40.5 10 38 Z" fill="#0d1117" stroke="#22c55e" strokeWidth="1.8" />
      <path d="M12 28 H36 L37.5 37 C37.8 39 36.4 40 34 40 H14 C11.6 40 10.2 39 10.5 37 Z" fill="#16a34a" fillOpacity="0.65" />
      <circle cx="20" cy="33" r="2.2" fill="#86efac" />
      <circle cx="28" cy="35" r="1.8" fill="#ef4444" />
      <rect x="14" y="6" width="20" height="4" rx="2" fill="#ef4444" />
    </svg>
  );
}

export function ScannerLens3D({ size = 28 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <rect x="6" y="10" width="36" height="28" rx="7" fill="#0e1116" stroke="#ef4444" strokeWidth="1.8" />
      <circle cx="24" cy="24" r="9" fill="#050608" stroke="#22c55e" strokeWidth="2" />
      <circle cx="24" cy="24" r="4.5" fill="#22c55e" fillOpacity="0.45" />
      <circle cx="21.5" cy="21.5" r="1.5" fill="#ffffff" />
      <line x1="10" y1="24" x2="38" y2="24" stroke="#ef4444" strokeOpacity="0.55" strokeWidth="1.4" />
    </svg>
  );
}

export function CropIcon3D({ crop = 'Tomato', size = 26 }) {
  const c = String(crop).toLowerCase();
  const isRed = c.includes('tomato') || c.includes('onion') || c.includes('chilli') || c.includes('beet') || c.includes('garlic');
  const colors = isRed
    ? { a: '#fca5a5', b: '#ef4444', c: '#7f1d1d', leaf: '#22c55e' }
    : { a: '#86efac', b: '#22c55e', c: '#14532d', leaf: '#ef4444' };

  const gid = `rgbc_${c.replace(/[^a-z0-9]/g, '')}_${size}`;
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <defs>
        <radialGradient id={gid} cx="35%" cy="30%" r="70%">
          <stop offset="0%" stopColor={colors.a} />
          <stop offset="60%" stopColor={colors.b} />
          <stop offset="100%" stopColor={colors.c} />
        </radialGradient>
      </defs>
      <circle cx="24" cy="27" r="13" fill={`url(#${gid})`} />
      <ellipse cx="19" cy="21" rx="4.2" ry="2.2" transform="rotate(-25 19 21)" fill="rgba(255,255,255,0.45)" />
      <path d="M24 14 C20 8 15 10 17 15 Z" fill={colors.leaf} />
      <path d="M24 14 C28 8 33 10 31 15 Z" fill={colors.leaf} />
      <path d="M24 15 V9" stroke="#22c55e" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

export function MandiPin3D({ size = 24 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <defs>
        <linearGradient id="rgbPin" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#ef4444" />
          <stop offset="100%" stopColor="#991b1b" />
        </linearGradient>
      </defs>
      <path d="M24 6 C15.7 6 9 12.7 9 21 C9 31.5 24 42 24 42 C24 42 39 31.5 39 21 C39 12.7 32.3 6 24 6 Z" fill="url(#rgbPin)" stroke="#fca5a5" strokeWidth="1.2" />
      <circle cx="24" cy="20" r="6" fill="#090b0f" />
      <circle cx="24" cy="20" r="3.2" fill="#22c55e" />
    </svg>
  );
}

export function WeatherOrb3D({ condition = 'clear', size = 54 }) {
  const txt = String(condition).toLowerCase();
  const isRain = txt.includes('rain') || txt.includes('drizzle') || txt.includes('shower');
  const isCloud = txt.includes('cloud') || txt.includes('overcast') || txt.includes('fog');

  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className="icon-3d-float" aria-hidden="true">
      <defs>
        <radialGradient id="rgbSun" cx="35%" cy="30%" r="70%">
          <stop offset="0%" stopColor="#fca5a5" />
          <stop offset="55%" stopColor="#ef4444" />
          <stop offset="100%" stopColor="#7f1d1d" />
        </radialGradient>
        <linearGradient id="rgbCloud" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#e2e8f0" />
          <stop offset="100%" stopColor="#64748b" />
        </linearGradient>
      </defs>
      <circle cx={isCloud || isRain ? 24 : 32} cy={isCloud || isRain ? 22 : 32} r="13.5" fill="url(#rgbSun)" />
      {(isCloud || isRain) && (
        <path
          d="M20 44 H46 C50.4 44 54 40.4 54 36 C54 32 51 28.7 47.1 28.1 C45.8 22.8 41 19 35.3 19 C29 19 23.8 23.7 23.1 29.9 C18.5 30.4 15 34.3 15 39 C15 41.8 17.2 44 20 44 Z"
          fill="url(#rgbCloud)"
        />
      )}
      {isRain && (
        <g stroke="#22c55e" strokeWidth="2.5" strokeLinecap="round">
          <line x1="25" y1="48" x2="22" y2="55" />
          <line x1="34" y1="48" x2="31" y2="55" />
          <line x1="43" y1="48" x2="40" y2="55" />
        </g>
      )}
    </svg>
  );
}

export function AgentCube3D({ size = 24 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <polygon points="24,4 42,14 24,24 6,14" fill="#22c55e" />
      <polygon points="6,14 24,24 24,44 6,34" fill="#15803d" />
      <polygon points="42,14 24,24 24,44 42,34" fill="#dc2626" />
      <circle cx="24" cy="14" r="3" fill="#050608" />
    </svg>
  );
}

export function SchemeCrest3D({ size = 26 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <rect x="6" y="18" width="36" height="22" rx="4" fill="#111318" stroke="#22c55e" strokeWidth="2" />
      <polygon points="24,6 44,18 4,18" fill="#ef4444" />
      <rect x="13" y="23" width="4" height="12" rx="1.5" fill="#22c55e" />
      <rect x="22" y="23" width="4" height="12" rx="1.5" fill="#ef4444" />
      <rect x="31" y="23" width="4" height="12" rx="1.5" fill="#22c55e" />
    </svg>
  );
}

export function MicSvg({ size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="9" y="2" width="6" height="11" rx="3" />
      <path d="M5 10a7 7 0 0 0 14 0" />
      <line x1="12" y1="17" x2="12" y2="22" />
      <line x1="8" y1="22" x2="16" y2="22" />
    </svg>
  );
}

export function BellSvg({ size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
      <path d="M13.73 21a2 2 0 0 1-3.46 0" />
    </svg>
  );
}
