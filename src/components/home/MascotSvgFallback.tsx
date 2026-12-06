import React from 'react';

interface MascotSvgFallbackProps {
  onCharacterClick: () => void;
  onTerminalClick: () => void;
}

/**
 * Interactive 2D SVG fallback rendered when WebGL is unavailable.
 * Depicts the friendly Kali3977 cartoon hacker mascot at their dual-monitor desk.
 */
export const MascotSvgFallback: React.FC<MascotSvgFallbackProps> = ({
  onCharacterClick,
  onTerminalClick,
}) => {
  return (
    <div
      data-testid="mascot-svg-fallback"
      className="relative flex h-full w-full items-center justify-center overflow-hidden bg-slate-100/90 dark:bg-[#0d1411]"
    >
      <svg
        viewBox="0 0 720 440"
        className="h-full max-h-[460px] w-full max-w-[740px] select-none"
        role="img"
        aria-label="Kali3977 cute hacker mascot working at a cybersecurity desk"
      >
        {/* Subtle studio glow */}
        <defs>
          <radialGradient id="kaliStudioGlow" cx="50%" cy="46%" r="50%">
            <stop offset="0%" stopColor="#5cb88a" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#5cb88a" stopOpacity="0" />
          </radialGradient>
        </defs>
        <ellipse cx="360" cy="210" rx="280" ry="165" fill="url(#kaliStudioGlow)" />
        <ellipse cx="360" cy="390" rx="255" ry="26" fill="#0b120f" opacity="0.28" />

        {/* Left Interactive Kali Terminal Monitor */}
        <g
          onClick={onTerminalClick}
          className="cursor-pointer transition-opacity hover:opacity-95"
          role="button"
          tabIndex={0}
          aria-label="Open Kali Terminal"
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onTerminalClick();
            }
          }}
        >
          <rect x="86" y="138" width="164" height="106" rx="10" fill="#141c21" stroke="#2f423a" strokeWidth="2" />
          <rect x="94" y="146" width="148" height="90" rx="6" fill="#0b1411" />
          <circle cx="104" cy="155" r="2.8" fill="#ef7d85" />
          <circle cx="114" cy="155" r="2.8" fill="#e4b85e" />
          <circle cx="124" cy="155" r="2.8" fill="#5cb88a" />
          <text x="102" y="176" fill="#6ee7b7" fontSize="9.5" fontFamily="monospace">
            $ nmap -sV 10.10.24.8
          </text>
          <text x="102" y="192" fill="#cbd5e1" fontSize="9" fontFamily="monospace">
            22/tcp  open  ssh
          </text>
          <text x="102" y="206" fill="#5cb88a" fontSize="9" fontFamily="monospace">
            443/tcp open  tls1.3
          </text>
          <text x="102" y="222" fill="#7dd3fc" fontSize="9" fontFamily="monospace">
            [OK] lab verified
          </text>
          <rect x="158" y="244" width="20" height="32" fill="#1f282f" />
          <rect x="138" y="274" width="60" height="8" rx="4" fill="#1f282f" />
        </g>

        {/* Right Network Monitor */}
        <g
          onClick={onTerminalClick}
          className="cursor-pointer transition-opacity hover:opacity-95"
        >
          <rect x="470" y="146" width="160" height="98" rx="10" fill="#141c21" stroke="#2f423a" strokeWidth="2" />
          <rect x="478" y="154" width="144" height="82" rx="6" fill="#0c1518" />
          <line x1="508" y1="194" x2="550" y2="176" stroke="#5cb88a" strokeWidth="2" opacity="0.7" />
          <line x1="508" y1="194" x2="550" y2="212" stroke="#38bdf8" strokeWidth="2" opacity="0.7" />
          <line x1="550" y1="176" x2="594" y2="194" stroke="#5cb88a" strokeWidth="2" opacity="0.7" />
          <line x1="550" y1="212" x2="594" y2="194" stroke="#38bdf8" strokeWidth="2" opacity="0.7" />
          <circle cx="508" cy="194" r="9" fill="#13252a" stroke="#38bdf8" strokeWidth="2" />
          <circle cx="550" cy="176" r="9" fill="#13252a" stroke="#5cb88a" strokeWidth="2" />
          <circle cx="550" cy="212" r="9" fill="#13252a" stroke="#7dd3fc" strokeWidth="2" />
          <circle cx="594" cy="194" r="9" fill="#13252a" stroke="#a7f3d0" strokeWidth="2" />
          <rect x="540" y="244" width="20" height="32" fill="#1f282f" />
          <rect x="520" y="274" width="60" height="8" rx="4" fill="#1f282f" />
        </g>

        {/* Cute 3D-style Cartoon Hacker Mascot */}
        <g
          onClick={onCharacterClick}
          className="cursor-pointer"
          role="button"
          tabIndex={0}
          aria-label="Inspect personal progress"
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onCharacterClick();
            }
          }}
        >
          {/* Chair backrest behind character */}
          <rect x="296" y="136" width="128" height="148" rx="22" fill="#171e23" />
          <rect x="322" y="150" width="76" height="6" rx="3" fill="#5cb88a" />

          {/* Cozy Dark Hoodie Torso */}
          <path
            d="M288 278 C292 212 316 196 360 196 C404 196 428 212 432 278 Z"
            fill="#27313a"
          />
          {/* Hood collar */}
          <ellipse cx="360" cy="204" rx="48" ry="18" fill="#1f2830" />
          {/* Drawstrings */}
          <line x1="346" y1="214" x2="344" y2="252" stroke="#cbd5e1" strokeWidth="3" strokeLinecap="round" />
          <line x1="374" y1="214" x2="376" y2="252" stroke="#cbd5e1" strokeWidth="3" strokeLinecap="round" />
          {/* Subtle headphones around neck */}
          <circle cx="322" cy="212" r="14" fill="#141a1f" stroke="#5cb88a" strokeWidth="2.5" />
          <circle cx="398" cy="212" r="14" fill="#141a1f" stroke="#5cb88a" strokeWidth="2.5" />

          {/* Rounded Cute Head */}
          <circle cx="360" cy="144" r="56" fill="#f4ccb2" />
          {/* Ears */}
          <circle cx="304" cy="148" r="11" fill="#f4ccb2" />
          <circle cx="416" cy="148" r="11" fill="#f4ccb2" />

          {/* Layered Natural Dark Hair */}
          <path
            d="M302 140 C302 92 332 76 362 76 C394 76 418 96 418 140 C406 118 392 108 378 116 C368 104 352 104 340 118 C326 108 312 118 302 140 Z"
            fill="#221b1d"
          />

          {/* Expressive Glossy Eyes */}
          <circle cx="338" cy="148" r="12" fill="#fcfbfa" />
          <circle cx="338" cy="148" r="8.5" fill="#2b5752" />
          <circle cx="338" cy="148" r="4.5" fill="#0d1114" />
          <circle cx="334" cy="144" r="2.6" fill="#ffffff" />

          <circle cx="382" cy="148" r="12" fill="#fcfbfa" />
          <circle cx="382" cy="148" r="8.5" fill="#2b5752" />
          <circle cx="382" cy="148" r="4.5" fill="#0d1114" />
          <circle cx="378" cy="144" r="2.6" fill="#ffffff" />

          {/* Cheek Blush & Friendly Smile */}
          <ellipse cx="322" cy="164" rx="8" ry="4.5" fill="#e98b88" opacity="0.45" />
          <ellipse cx="398" cy="164" rx="8" ry="4.5" fill="#e98b88" opacity="0.45" />
          <path
            d="M346 172 Q360 183 374 172"
            fill="none"
            stroke="#8f4c46"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
        </g>

        {/* Warm Walnut Studio Desk */}
        <rect x="74" y="276" width="572" height="22" rx="8" fill="#573f30" />
        <rect x="218" y="272" width="284" height="8" rx="4" fill="#182126" />
        {/* Mechanical Keyboard */}
        <rect x="292" y="264" width="136" height="14" rx="4" fill="#1f2931" stroke="#5cb88a" strokeWidth="1" />
        {/* Hands poised over keyboard */}
        <ellipse cx="330" cy="264" rx="14" ry="8" fill="#f4ccb2" />
        <ellipse cx="390" cy="264" rx="14" ry="8" fill="#f4ccb2" />
        {/* Desk Legs */}
        <rect x="108" y="298" width="14" height="86" rx="4" fill="#1c242a" />
        <rect x="598" y="298" width="14" height="86" rx="4" fill="#1c242a" />
      </svg>
    </div>
  );
};
