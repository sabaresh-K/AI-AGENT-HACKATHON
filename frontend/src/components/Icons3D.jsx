import React from 'react';

/**
 * Custom 3D Isometric & Glossy SVG Icons + Symbols for Uzhavan Agent.
 */

export function Logo3D({ size = 42 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className="icon-3d-float" aria-hidden="true">
      <defs>
        <linearGradient id="shieldFace" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#22c55e" />
          <stop offset="55%" stopColor="#15803d" />
          <stop offset="100%" stopColor="#14532d" />
        </linearGradient>
        <linearGradient id="goldGrain" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#fde047" />
          <stop offset="100%" stopColor="#d97706" />
        </linearGradient>
        <filter id="logoShadow" x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="4" stdDeviation="3.5" floodColor="#14532d" floodOpacity="0.28" />
        </filter>
      </defs>
      <g filter="url(#logoShadow)">
        <rect x="8" y="8" width="48" height="48" rx="16" fill="#0f3f24" transform="translate(0,3)" />
        <rect x="8" y="8" width="48" height="48" rx="16" fill="url(#shieldFace)" stroke="#86efac" strokeWidth="1.5" />
        <path d="M16 14 H48" stroke="rgba(255,255,255,0.35)" strokeWidth="2.2" strokeLinecap="round" />
        <path d="M32 45 V21" stroke="#fef08a" strokeWidth="3.2" strokeLinecap="round" />
        <path d="M32 34 C23 34 20 26 22 20 C28 21 32 27 32 34 Z" fill="url(#goldGrain)" />
        <path d="M32 29 C41 29 44 21 42 15 C36 16 32 22 32 29 Z" fill="url(#goldGrain)" />
        <circle cx="32" cy="17" r="3.4" fill="#fef08a" />
      </g>
    </svg>
  );
}

export function DecisionOrb3D({ decision = 'SELL', size = 68 }) {
  const palette = {
    SELL: { top: '#86efac', mid: '#16a34a', dark: '#14532d', glow: '#16a34a', symbol: '✓' },
    WAIT: { top: '#fde68a', mid: '#d97706', dark: '#78350f', glow: '#d97706', symbol: '⏳' },
    'NOT ENOUGH DATA': { top: '#e2e8f0', mid: '#64748b', dark: '#334155', glow: '#64748b', symbol: '?' },
  }[decision] || { top: '#fca5a5', mid: '#dc2626', dark: '#7f1d1d', glow: '#dc2626', symbol: '!' };

  const uid = `orb_${decision.replace(/\s+/g, '_')}`;
  return (
    <svg width={size} height={size} viewBox="0 0 80 80" aria-hidden="true">
      <defs>
        <radialGradient id={uid} cx="32%" cy="28%" r="70%">
          <stop offset="0%" stopColor={palette.top} />
          <stop offset="55%" stopColor={palette.mid} />
          <stop offset="100%" stopColor={palette.dark} />
        </radialGradient>
        <filter id={`${uid}_s`} x="-30%" y="-30%" width="160%" height="160%">
          <feDropShadow dx="0" dy="6" stdDeviation="5" floodColor={palette.glow} floodOpacity="0.32" />
        </filter>
      </defs>
      <ellipse cx="40" cy="69" rx="20" ry="4.5" fill="rgba(15,23,42,0.12)" />
      <g filter={`url(#${uid}_s)`}>
        <circle cx="40" cy="38" r="27" fill={`url(#${uid})`} />
        <ellipse cx="31" cy="26" rx="9" ry="4.8" transform="rotate(-24 31 26)" fill="rgba(255,255,255,0.52)" />
        <text x="40" y="46" textAnchor="middle" fontSize="23" fontWeight="800" fill="#ffffff">
          {palette.symbol}
        </text>
      </g>
    </svg>
  );
}

export function CropIcon3D({ crop = 'Tomato', size = 28 }) {
  const c = String(crop).toLowerCase();
  const colors = c.includes('tomato')
    ? { a: '#fda4af', b: '#e11d48', c: '#881337', leaf: '#16a34a' }
    : c.includes('onion')
    ? { a: '#f5d0fe', b: '#a855f7', c: '#581c87', leaf: '#22c55e' }
    : c.includes('rice') || c.includes('paddy')
    ? { a: '#fef08a', b: '#eab308', c: '#854d0e', leaf: '#15803d' }
    : c.includes('banana')
    ? { a: '#fef9c3', b: '#facc15', c: '#a16207', leaf: '#16a34a' }
    : c.includes('turmeric')
    ? { a: '#fed7aa', b: '#ea580c', c: '#9a3412', leaf: '#15803d' }
    : c.includes('chilli')
    ? { a: '#bbf7d0', b: '#16a34a', c: '#14532d', leaf: '#15803d' }
    : c.includes('potato')
    ? { a: '#fde68a', b: '#b45309', c: '#78350f', leaf: '#16a34a' }
    : c.includes('coconut')
    ? { a: '#d6d3d1', b: '#78716c', c: '#292524', leaf: '#16a34a' }
    : { a: '#86efac', b: '#15803d', c: '#14532d', leaf: '#22c55e' };

  const gid = `c_${c.replace(/[^a-z0-9]/g, '')}_${size}`;
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <defs>
        <radialGradient id={gid} cx="35%" cy="30%" r="70%">
          <stop offset="0%" stopColor={colors.a} />
          <stop offset="60%" stopColor={colors.b} />
          <stop offset="100%" stopColor={colors.c} />
        </radialGradient>
      </defs>
      <ellipse cx="24" cy="42" rx="11" ry="2.8" fill="rgba(15,23,42,0.12)" />
      <circle cx="24" cy="27" r="13.5" fill={`url(#${gid})`} />
      <ellipse cx="19" cy="21" rx="4.5" ry="2.4" transform="rotate(-25 19 21)" fill="rgba(255,255,255,0.5)" />
      <path d="M24 14 C20 8 15 10 17 15 Z" fill={colors.leaf} />
      <path d="M24 14 C28 8 33 10 31 15 Z" fill={colors.leaf} />
      <path d="M24 15 V9" stroke="#15803d" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

export function MandiPin3D({ size = 28 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <defs>
        <linearGradient id="pinG" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#fbbf24" />
          <stop offset="100%" stopColor="#d97706" />
        </linearGradient>
      </defs>
      <ellipse cx="24" cy="43" rx="9" ry="2.8" fill="rgba(15,23,42,0.14)" />
      <path d="M24 6 C15.7 6 9 12.7 9 21 C9 31.5 24 41 24 41 C24 41 39 31.5 39 21 C39 12.7 32.3 6 24 6 Z" fill="#92400e" transform="translate(1.5,1.5)" />
      <path d="M24 6 C15.7 6 9 12.7 9 21 C9 31.5 24 41 24 41 C24 41 39 31.5 39 21 C39 12.7 32.3 6 24 6 Z" fill="url(#pinG)" stroke="#fef3c7" strokeWidth="1.2" />
      <circle cx="24" cy="20" r="6" fill="#ffffff" />
      <circle cx="24" cy="20" r="3" fill="#15803d" />
    </svg>
  );
}

export function WeatherOrb3D({ condition = 'clear', size = 56 }) {
  const txt = String(condition).toLowerCase();
  const isRain = txt.includes('rain') || txt.includes('drizzle') || txt.includes('shower');
  const isCloud = txt.includes('cloud') || txt.includes('overcast') || txt.includes('fog');

  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className="icon-3d-float" aria-hidden="true">
      <defs>
        <radialGradient id="sunOrb" cx="35%" cy="30%" r="70%">
          <stop offset="0%" stopColor="#fef9c3" />
          <stop offset="55%" stopColor="#facc15" />
          <stop offset="100%" stopColor="#ea580c" />
        </radialGradient>
        <linearGradient id="cloudOrb" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="100%" stopColor="#cbd5e1" />
        </linearGradient>
      </defs>
      <circle cx={isCloud || isRain ? 24 : 32} cy={isCloud || isRain ? 22 : 32} r="14" fill="url(#sunOrb)" />
      {(isCloud || isRain) && (
        <path
          d="M20 44 H46 C50.4 44 54 40.4 54 36 C54 32 51 28.7 47.1 28.1 C45.8 22.8 41 19 35.3 19 C29 19 23.8 23.7 23.1 29.9 C18.5 30.4 15 34.3 15 39 C15 41.8 17.2 44 20 44 Z"
          fill="url(#cloudOrb)"
          stroke="#e2e8f0"
          strokeWidth="1"
        />
      )}
      {isRain && (
        <g stroke="#0284c7" strokeWidth="2.5" strokeLinecap="round">
          <line x1="25" y1="48" x2="22" y2="55" />
          <line x1="34" y1="48" x2="31" y2="55" />
          <line x1="43" y1="48" x2="40" y2="55" />
        </g>
      )}
    </svg>
  );
}

export function AgentCube3D({ size = 28 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <defs>
        <linearGradient id="cTop" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#86efac" />
          <stop offset="100%" stopColor="#22c55e" />
        </linearGradient>
      </defs>
      <polygon points="24,4 42,14 24,24 6,14" fill="url(#cTop)" />
      <polygon points="6,14 24,24 24,44 6,34" fill="#15803d" />
      <polygon points="42,14 24,24 24,44 42,34" fill="#14532d" />
      <circle cx="24" cy="14" r="3" fill="#fef08a" />
    </svg>
  );
}

export function SchemeCrest3D({ size = 30 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <defs>
        <linearGradient id="crestG" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#fcd34d" />
          <stop offset="100%" stopColor="#d97706" />
        </linearGradient>
      </defs>
      <rect x="6" y="18" width="36" height="22" rx="4" fill="#fef3c7" stroke="#d97706" strokeWidth="2" />
      <polygon points="24,6 44,18 4,18" fill="url(#crestG)" />
      <rect x="13" y="23" width="4" height="12" rx="1.5" fill="#d97706" />
      <rect x="22" y="23" width="4" height="12" rx="1.5" fill="#d97706" />
      <rect x="31" y="23" width="4" height="12" rx="1.5" fill="#d97706" />
    </svg>
  );
}
