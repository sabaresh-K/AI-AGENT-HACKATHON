import React from 'react';

/**
 * Custom 3D Isometric & High-Contrast Red / Green / Black SVG Icons & Symbols.
 */

export function Logo3D({ size = 40 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className="icon-3d-float" aria-hidden="true">
      <defs>
        <linearGradient id="rgbShield" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#181b22" />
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
      <rect x="6" y="8" width="52" height="50" rx="14" fill="#ef4444" opacity="0.28" transform="translate(2,3)" />
      <rect x="6" y="6" width="52" height="50" rx="14" fill="url(#rgbShield)" stroke="url(#crimsonEdge)" strokeWidth="1.8" />
      <path d="M32 45 V20" stroke="#22c55e" strokeWidth="3.2" strokeLinecap="round" />
      <path d="M32 34 C22 34 19 25 22 19 C28 20 32 27 32 34 Z" fill="url(#emeraldLeaf)" />
      <path d="M32 28 C42 28 45 19 42 13 C36 14 32 21 32 28 Z" fill="url(#crimsonEdge)" />
      <circle cx="32" cy="17" r="3.4" fill="#4ade80" />
    </svg>
  );
}

export function DecisionOrb3D({ decision = 'SELL', size = 68 }) {
  const palette = {
    SELL: { top: '#86efac', mid: '#22c55e', dark: '#052e16', glow: '#22c55e', symbol: '✓' },
    WAIT: { top: '#fca5a5', mid: '#ef4444', dark: '#450a0a', glow: '#ef4444', symbol: '!' },
    'NOT ENOUGH DATA': { top: '#cbd5e1', mid: '#475569', dark: '#0f172a', glow: '#64748b', symbol: '?' },
  }[decision] || { top: '#fca5a5', mid: '#ef4444', dark: '#450a0a', glow: '#ef4444', symbol: '!' };

  const uid = `rgb_orb_${decision.replace(/\s+/g, '_')}`;
  return (
    <svg width={size} height={size} viewBox="0 0 80 80" aria-hidden="true">
      <defs>
        <radialGradient id={uid} cx="32%" cy="28%" r="70%">
          <stop offset="0%" stopColor={palette.top} />
          <stop offset="55%" stopColor={palette.mid} />
          <stop offset="100%" stopColor={palette.dark} />
        </radialGradient>
        <filter id={`${uid}_g`} x="-35%" y="-35%" width="170%" height="170%">
          <feDropShadow dx="0" dy="0" stdDeviation="6" floodColor={palette.glow} floodOpacity="0.55" />
        </filter>
      </defs>
      <circle cx="40" cy="40" r="31" fill="none" stroke={palette.mid} strokeOpacity="0.35" strokeWidth="1.5" strokeDasharray="4 4" />
      <g filter={`url(#${uid}_g)`}>
        <circle cx="40" cy="40" r="25" fill={`url(#${uid})`} />
        <ellipse cx="32" cy="29" rx="8.5" ry="4.5" transform="rotate(-24 32 29)" fill="rgba(255,255,255,0.45)" />
        <text x="40" y="48" textAnchor="middle" fontSize="24" fontWeight="800" fill="#ffffff">
          {palette.symbol}
        </text>
      </g>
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
