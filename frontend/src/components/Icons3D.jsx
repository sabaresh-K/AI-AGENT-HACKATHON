import React from 'react';

/**
 * Custom 3D Isometric & Glossy SVG Icons + Symbols for Uzhavan Agent.
 */

export function Logo3D({ size = 44 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className="icon-3d-float" aria-hidden="true">
      <defs>
        <linearGradient id="shieldTop" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#34d399" />
          <stop offset="55%" stopColor="#059669" />
          <stop offset="100%" stopColor="#064e3b" />
        </linearGradient>
        <linearGradient id="goldLeaf" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#fde047" />
          <stop offset="100%" stopColor="#d97706" />
        </linearGradient>
        <filter id="drop3d" x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="5" stdDeviation="4" floodColor="#022c22" floodOpacity="0.45" />
        </filter>
      </defs>
      <g filter="url(#drop3d)">
        {/* 3D extruded back plate */}
        <path d="M32 6 L54 16 V34 C54 46 44 55 32 59 C20 55 10 46 10 34 V16 Z" fill="#064e3b" transform="translate(0,3)" />
        <path d="M32 6 L54 16 V34 C54 46 44 55 32 59 C20 55 10 46 10 34 V16 Z" fill="url(#shieldTop)" stroke="#6ee7b7" strokeWidth="1.5" />
        {/* Specular highlight */}
        <path d="M16 18 L32 10 L46 17" fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth="2" strokeLinecap="round" />
        {/* 3D Golden Sprout / Paddy */}
        <path d="M32 46 V22" stroke="#fef08a" strokeWidth="3.5" strokeLinecap="round" />
        <path d="M32 34 C24 34 20 27 21 20 C27 21 32 27 32 34 Z" fill="url(#goldLeaf)" />
        <path d="M32 29 C40 29 44 22 43 15 C37 16 32 22 32 29 Z" fill="url(#goldLeaf)" />
        <circle cx="32" cy="18" r="3.5" fill="#fef08a" />
      </g>
    </svg>
  );
}

export function DecisionOrb3D({ decision = 'SELL', size = 64 }) {
  const palette = {
    SELL: { top: '#6ee7b7', mid: '#10b981', dark: '#065f46', glow: '#10b981', symbol: '✓' },
    WAIT: { top: '#fca5a5', mid: '#ef4444', dark: '#7f1d1d', glow: '#ef4444', symbol: '⏳' },
    'NOT ENOUGH DATA': { top: '#cbd5e1', mid: '#64748b', dark: '#334155', glow: '#64748b', symbol: '?' },
  }[decision] || { top: '#fde68a', mid: '#f59e0b', dark: '#78350f', glow: '#f59e0b', symbol: '!' };

  const uid = `orb_${decision.replace(/\s+/g, '_')}`;
  return (
    <svg width={size} height={size} viewBox="0 0 80 80" className="icon-3d-pulse" aria-hidden="true">
      <defs>
        <radialGradient id={uid} cx="35%" cy="30%" r="68%">
          <stop offset="0%" stopColor={palette.top} />
          <stop offset="55%" stopColor={palette.mid} />
          <stop offset="100%" stopColor={palette.dark} />
        </radialGradient>
        <filter id={`${uid}_shadow`} x="-30%" y="-30%" width="160%" height="160%">
          <feDropShadow dx="0" dy="6" stdDeviation="6" floodColor={palette.glow} floodOpacity="0.45" />
        </filter>
      </defs>
      <ellipse cx="40" cy="69" rx="20" ry="5" fill="rgba(0,0,0,0.22)" />
      <g filter={`url(#${uid}_shadow)`}>
        <circle cx="40" cy="38" r="26" fill={`url(#${uid})`} />
        <ellipse cx="32" cy="27" rx="9" ry="5" transform="rotate(-25 32 27)" fill="rgba(255,255,255,0.45)" />
        <text
          x="40"
          y="46"
          textAnchor="middle"
          fontSize="24"
          fontWeight="800"
          fill="#ffffff"
          style={{ textShadow: '0 2px 4px rgba(0,0,0,0.35)' }}
        >
          {palette.symbol}
        </text>
      </g>
    </svg>
  );
}

export function CropIcon3D({ crop = 'Tomato', size = 32 }) {
  const c = String(crop).toLowerCase();
  const colors = c.includes('tomato')
    ? { a: '#fb7185', b: '#dc2626', c: '#7f1d1d', leaf: '#22c55e' }
    : c.includes('onion')
    ? { a: '#f0abfc', b: '#a855f7', c: '#581c87', leaf: '#4ade80' }
    : c.includes('rice') || c.includes('paddy')
    ? { a: '#fef08a', b: '#eab308', c: '#854d0e', leaf: '#16a34a' }
    : c.includes('banana')
    ? { a: '#fef08a', b: '#facc15', c: '#a16207', leaf: '#22c55e' }
    : c.includes('turmeric')
    ? { a: '#fdba74', b: '#ea580c', c: '#9a3412', leaf: '#16a34a' }
    : c.includes('chilli')
    ? { a: '#86efac', b: '#16a34a', c: '#14532d', leaf: '#22c55e' }
    : c.includes('potato')
    ? { a: '#fde68a', b: '#b45309', c: '#78350f', leaf: '#22c55e' }
    : c.includes('coconut')
    ? { a: '#a8a29e', b: '#57534e', c: '#292524', leaf: '#16a34a' }
    : { a: '#6ee7b7', b: '#10b981', c: '#065f46', leaf: '#22c55e' };

  const gid = `crop_${c.replace(/[^a-z0-9]/g, '')}_${size}`;
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <defs>
        <radialGradient id={gid} cx="35%" cy="30%" r="70%">
          <stop offset="0%" stopColor={colors.a} />
          <stop offset="60%" stopColor={colors.b} />
          <stop offset="100%" stopColor={colors.c} />
        </radialGradient>
      </defs>
      <ellipse cx="24" cy="42" rx="12" ry="3" fill="rgba(0,0,0,0.18)" />
      <circle cx="24" cy="27" r="14" fill={`url(#${gid})`} />
      <ellipse cx="19" cy="21" rx="4.5" ry="2.5" transform="rotate(-25 19 21)" fill="rgba(255,255,255,0.45)" />
      <path d="M24 14 C20 8 15 10 17 15 Z" fill={colors.leaf} />
      <path d="M24 14 C28 8 33 10 31 15 Z" fill={colors.leaf} />
      <path d="M24 15 V9" stroke="#15803d" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

export function MandiPin3D({ size = 34 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <defs>
        <linearGradient id="pinGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#fbbf24" />
          <stop offset="100%" stopColor="#d97706" />
        </linearGradient>
      </defs>
      <ellipse cx="24" cy="43" rx="10" ry="3" fill="rgba(0,0,0,0.22)" />
      <path d="M24 6 C15.7 6 9 12.7 9 21 C9 31.5 24 41 24 41 C24 41 39 31.5 39 21 C39 12.7 32.3 6 24 6 Z" fill="#92400e" transform="translate(1.5,1.5)" />
      <path d="M24 6 C15.7 6 9 12.7 9 21 C9 31.5 24 41 24 41 C24 41 39 31.5 39 21 C39 12.7 32.3 6 24 6 Z" fill="url(#pinGrad)" stroke="#fef3c7" strokeWidth="1.2" />
      <circle cx="24" cy="20" r="6" fill="#ffffff" />
      <circle cx="24" cy="20" r="3" fill="#059669" />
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
        <radialGradient id="sun3d" cx="35%" cy="30%" r="70%">
          <stop offset="0%" stopColor="#fef9c3" />
          <stop offset="55%" stopColor="#facc15" />
          <stop offset="100%" stopColor="#ea580c" />
        </radialGradient>
        <linearGradient id="cloud3d" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="100%" stopColor="#cbd5e1" />
        </linearGradient>
      </defs>
      <circle cx={isCloud || isRain ? 24 : 32} cy={isCloud || isRain ? 22 : 32} r="14" fill="url(#sun3d)" />
      {(isCloud || isRain) && (
        <path
          d="M20 44 H46 C50.4 44 54 40.4 54 36 C54 32 51 28.7 47.1 28.1 C45.8 22.8 41 19 35.3 19 C29 19 23.8 23.7 23.1 29.9 C18.5 30.4 15 34.3 15 39 C15 41.8 17.2 44 20 44 Z"
          fill="url(#cloud3d)"
          stroke="#e2e8f0"
          strokeWidth="1"
        />
      )}
      {isRain && (
        <g stroke="#38bdf8" strokeWidth="2.5" strokeLinecap="round">
          <line x1="25" y1="48" x2="22" y2="55" />
          <line x1="34" y1="48" x2="31" y2="55" />
          <line x1="43" y1="48" x2="40" y2="55" />
        </g>
      )}
    </svg>
  );
}

export function AgentCube3D({ size = 34 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <defs>
        <linearGradient id="cubeTop" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#6ee7b7" />
          <stop offset="100%" stopColor="#10b981" />
        </linearGradient>
      </defs>
      <polygon points="24,4 42,14 24,24 6,14" fill="url(#cubeTop)" />
      <polygon points="6,14 24,24 24,44 6,34" fill="#059669" />
      <polygon points="42,14 24,24 24,44 42,34" fill="#064e3b" />
      <circle cx="24" cy="14" r="3" fill="#fef08a" />
    </svg>
  );
}
