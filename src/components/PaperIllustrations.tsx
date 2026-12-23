import { memo } from 'react';
import type { GameId } from '../../shared/types.ts';

interface IllustrationProps {
  className?: string;
}

export const LogoConnectDotsMark = memo(function LogoConnectDotsMark({ className = 'w-8 h-8' }: IllustrationProps) {
  return (
    <svg viewBox="0 0 40 40" className={className} fill="none" aria-hidden="true">
      <rect
        x="2.5"
        y="2.5"
        width="35"
        height="35"
        rx="6"
        fill="#FFFDF9"
        stroke="#1E242B"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path d="M10 11 L29 10.5" stroke="#1D63B8" strokeWidth="2.6" strokeLinecap="round" />
      <path d="M29 10.5 L29.5 29.5" stroke="#BE123C" strokeWidth="2.6" strokeLinecap="round" />
      <path d="M10.5 29 L29.5 29.5" stroke="#1D63B8" strokeWidth="2.6" strokeLinecap="round" />
      <path d="M10 11 L10.5 29" stroke="#1E7F6B" strokeWidth="2.2" strokeDasharray="3 3" strokeLinecap="round" />
      <path d="M13.5 14 L25.5 26 M25.5 14 L13.5 26" stroke="#1D63B8" strokeWidth="1.5" strokeOpacity="0.45" strokeLinecap="round" />
      <circle cx="10" cy="11" r="3" fill="#1E242B" />
      <circle cx="29" cy="10.5" r="3" fill="#1E242B" />
      <circle cx="10.5" cy="29" r="3" fill="#1E242B" />
      <circle cx="29.5" cy="29.5" r="3" fill="#1E242B" />
    </svg>
  );
});

export const NotebookHeroIllustration = memo(function NotebookHeroIllustration({ className = 'w-full h-auto' }: IllustrationProps) {
  return (
    <svg viewBox="0 0 420 270" className={className} fill="none" aria-hidden="true">
      {/* Main Open Sketchbook Page */}
      <g transform="rotate(-1.2 210 135)">
        <rect x="22" y="18" width="376" height="232" rx="10" fill="#E8DEC8" />
        <rect x="18" y="14" width="376" height="232" rx="10" fill="#FFFDF9" stroke="#1E242B" strokeWidth="2.2" />
        <line x1="18" y1="54" x2="394" y2="54" stroke="#3B82F6" strokeOpacity="0.16" strokeWidth="1.2" />
        <line x1="18" y1="82" x2="394" y2="82" stroke="#3B82F6" strokeOpacity="0.16" strokeWidth="1.2" />
        <line x1="18" y1="110" x2="394" y2="110" stroke="#3B82F6" strokeOpacity="0.16" strokeWidth="1.2" />
        <line x1="18" y1="138" x2="394" y2="138" stroke="#3B82F6" strokeOpacity="0.16" strokeWidth="1.2" />
        <line x1="18" y1="166" x2="394" y2="166" stroke="#3B82F6" strokeOpacity="0.16" strokeWidth="1.2" />
        <line x1="18" y1="194" x2="394" y2="194" stroke="#3B82F6" strokeOpacity="0.16" strokeWidth="1.2" />
        <line x1="18" y1="222" x2="394" y2="222" stroke="#3B82F6" strokeOpacity="0.16" strokeWidth="1.2" />
        <line x1="56" y1="14" x2="56" y2="246" stroke="#E11D48" strokeOpacity="0.24" strokeWidth="1.6" />
        <circle cx="37" cy="52" r="5" fill="#FBF6EC" stroke="#1E242B" strokeWidth="1.5" />
        <circle cx="37" cy="130" r="5" fill="#FBF6EC" stroke="#1E242B" strokeWidth="1.5" />
        <circle cx="37" cy="208" r="5" fill="#FBF6EC" stroke="#1E242B" strokeWidth="1.5" />

        {/* Dots and Boxes Sketch Matrix with progressive stroke draw */}
        <g transform="translate(82, 46)">
          <rect x="0" y="0" width="52" height="52" fill="#1D63B8" fillOpacity="0.13" />
          <path d="M8 44 L44 8 M18 46 L46 18 M6 30 L30 6" stroke="#1D63B8" strokeOpacity="0.32" strokeWidth="1.4" strokeLinecap="round" />
          <text x="26" y="33" textAnchor="middle" fill="#1D63B8" fontFamily="'Patrick Hand', cursive" fontSize="22" fontWeight="700">
            P1
          </text>

          <rect x="52" y="52" width="52" height="52" fill="#BE123C" fillOpacity="0.12" />
          <path d="M60 96 L96 60 M70 98 L98 70 M58 82 L82 58" stroke="#BE123C" strokeOpacity="0.32" strokeWidth="1.4" strokeLinecap="round" />
          <text x="78" y="85" textAnchor="middle" fill="#BE123C" fontFamily="'Patrick Hand', cursive" fontSize="22" fontWeight="700">
            AI
          </text>

          <path
            d="M0 0 L52 0 L52 52 L0 52 Z"
            pathLength="100"
            stroke="#1D63B8"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="animate-stroke-draw"
          />
          <path
            d="M52 0 L104 0"
            pathLength="100"
            stroke="#1D63B8"
            strokeWidth="3.2"
            strokeLinecap="round"
            className="animate-stroke-draw"
            style={{ animationDelay: '150ms' }}
          />
          <path
            d="M52 52 L104 52 L104 104 L52 104 Z"
            pathLength="100"
            stroke="#BE123C"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="animate-stroke-draw"
            style={{ animationDelay: '240ms' }}
          />
          <path d="M104 0 L104 52" stroke="#BE123C" strokeWidth="3" strokeDasharray="5 5" strokeLinecap="round" />
          <path
            d="M0 104 L52 104"
            pathLength="100"
            stroke="#1E7F6B"
            strokeWidth="3"
            strokeLinecap="round"
            className="animate-stroke-draw"
            style={{ animationDelay: '340ms' }}
          />

          {[0, 52, 104, 156].map((x) =>
            [0, 52, 104, 156].map((y) => (
              <circle
                key={`${x}-${y}`}
                cx={x}
                cy={y}
                r={x <= 104 && y <= 104 ? 4.4 : 3.4}
                fill={x <= 104 && y <= 104 ? '#1E242B' : '#7C8594'}
              />
            ))
          )}
        </g>

        <g transform="translate(274, 48) rotate(3)">
          <rect x="-8" y="-8" width="94" height="94" rx="6" fill="#FBF6EC" stroke="#1E242B" strokeWidth="1.6" />
          <path d="M24 2 L24 76 M54 2 L54 76 M2 26 L76 26 M2 54 L76 54" stroke="#1E242B" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M7 7 L19 19 M19 7 L7 19" stroke="#1D63B8" strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="39" cy="40" r="8" stroke="#BE123C" strokeWidth="2.4" />
          <path d="M59 59 L71 71 M71 59 L59 71" stroke="#1D63B8" strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="65" cy="14" r="7.5" stroke="#BE123C" strokeWidth="2.4" />
        </g>

        <g transform="translate(268, 162)">
          <rect x="0" y="0" width="102" height="58" rx="6" fill="#FEF3C7" stroke="#1E242B" strokeWidth="1.6" />
          <text x="12" y="23" fill="#1E242B" fontFamily="'Patrick Hand', cursive" fontSize="16" fontWeight="700">
            Score Sheet
          </text>
          <path d="M12 31 L88 31" stroke="#1E242B" strokeOpacity="0.3" strokeWidth="1.2" />
          <text x="12" y="49" fill="#1D63B8" fontFamily="'Patrick Hand', cursive" fontSize="16" fontWeight="700">
            You 12 · AI 9
          </text>
        </g>
      </g>

      <g transform="translate(250, 224) rotate(-14)">
        <rect x="0" y="0" width="128" height="14" rx="2" fill="#1D63B8" stroke="#1E242B" strokeWidth="1.8" />
        <rect x="0" y="4.5" width="128" height="4.5" fill="#60A5FA" fillOpacity="0.45" />
        <polygon points="128,0 146,7 128,14" fill="#F3D5B5" stroke="#1E242B" strokeWidth="1.8" strokeLinejoin="round" />
        <polygon points="140,4.7 146,7 140,9.3" fill="#1D63B8" />
        <rect x="-12" y="0" width="12" height="14" rx="2" fill="#F4A3B4" stroke="#1E242B" strokeWidth="1.8" />
      </g>
    </svg>
  );
});

/* 1. Tic-Tac-Toe: X and O symbols appear and move gently */
export function IllustrationTicTacToe({ className = 'w-full h-full' }: IllustrationProps) {
  return (
    <svg viewBox="0 0 180 120" className={className} fill="none" aria-hidden="true">
      <rect x="4" y="4" width="172" height="112" rx="10" fill="#FFFDF9" fillOpacity="0.03" stroke="#1E242B" strokeOpacity="0.14" strokeWidth="1.2" />
      <line x1="4" y1="28" x2="176" y2="28" stroke="#3B82F6" strokeOpacity="0.16" strokeWidth="1" />
      <line x1="4" y1="54" x2="176" y2="54" stroke="#3B82F6" strokeOpacity="0.16" strokeWidth="1" />
      <line x1="4" y1="80" x2="176" y2="80" stroke="#3B82F6" strokeOpacity="0.16" strokeWidth="1" />
      <line x1="4" y1="106" x2="176" y2="106" stroke="#3B82F6" strokeOpacity="0.16" strokeWidth="1" />
      <line x1="24" y1="4" x2="24" y2="116" stroke="#E11D48" strokeOpacity="0.2" strokeWidth="1.2" />

      <g transform="translate(46, 14)">
        <path d="M29 2 L28 90 M60 2 L61 90 M2 31 L88 30 M2 61 L88 62" stroke="#1E242B" strokeWidth="2.4" strokeLinecap="round" />
        <g className="card-gentle-float">
          <path d="M8 8 L22 22 M22 8 L8 22" pathLength="100" stroke="#1D63B8" strokeWidth="3" strokeLinecap="round" className="card-sketch-stroke" style={{ animationDelay: '0ms' }} />
        </g>
        <g className="card-gentle-float" style={{ animationDelay: '-0.8s' }}>
          <circle cx="75" cy="15" r="8.5" pathLength="100" stroke="#BE123C" strokeWidth="2.8" className="card-sketch-stroke" style={{ animationDelay: '240ms' }} />
        </g>
        <g className="card-gentle-float" style={{ animationDelay: '-1.4s' }}>
          <path d="M38 38 L52 52 M52 38 L38 52" pathLength="100" stroke="#1D63B8" strokeWidth="3" strokeLinecap="round" className="card-sketch-stroke" style={{ animationDelay: '460ms' }} />
        </g>
        <g className="card-gentle-float" style={{ animationDelay: '-2.1s' }}>
          <circle cx="15" cy="75" r="8.5" pathLength="100" stroke="#BE123C" strokeWidth="2.8" className="card-sketch-stroke" style={{ animationDelay: '660ms' }} />
        </g>
        <g className="card-gentle-float" style={{ animationDelay: '-2.6s' }}>
          <path d="M68 68 L82 82 M82 68 L68 82" pathLength="100" stroke="#1D63B8" strokeWidth="3" strokeLinecap="round" className="card-sketch-stroke" style={{ animationDelay: '840ms' }} />
        </g>
        <path d="M5 5 L86 86" pathLength="100" stroke="#1E7F6B" strokeWidth="3.2" strokeLinecap="round" className="card-sketch-stroke" style={{ animationDelay: '1080ms' }} />
      </g>
    </svg>
  );
}

/* 2. Six-Digit Number Battle: digits float gently inside their clipped boxes */
export function IllustrationSixDigit({ className = 'w-full h-full' }: IllustrationProps) {
  const tiles = [
    { digit: '4', delay: '0s', accent: false },
    { digit: '8', delay: '-0.4s', accent: true },
    { digit: '2', delay: '-0.8s', accent: false },
    { digit: '9', delay: '-1.2s', accent: false },
    { digit: '1', delay: '-1.6s', accent: true },
    { digit: '5', delay: '-2.0s', accent: false },
  ];

  return (
    <svg viewBox="0 0 180 120" className={className} fill="none" aria-hidden="true">
      <defs>
        <clipPath id="sixdigit-box-clip">
          <rect x="0" y="1" width="21" height="24" rx="3" />
        </clipPath>
      </defs>
      <rect x="4" y="4" width="172" height="112" rx="10" fill="#FFFDF9" fillOpacity="0.03" stroke="#1E242B" strokeOpacity="0.14" strokeWidth="1.2" />
      <line x1="16" y1="30" x2="164" y2="30" stroke="#3B82F6" strokeOpacity="0.16" strokeWidth="1" />
      <line x1="16" y1="98" x2="164" y2="98" stroke="#3B82F6" strokeOpacity="0.16" strokeWidth="1" />

      <text x="18" y="23" fill="#4F5965" fontFamily="'Patrick Hand', cursive" fontSize="13">
        SECRET CODE GUESS
      </text>
      {tiles.map((t, i) => (
        <g key={`${t.digit}-${i}`} transform={`translate(${16 + i * 25}, 35)`}>
          <rect x="0" y="0" width="21" height="28" rx="4" fill="#FFFDF9" fillOpacity="0.72" stroke="#1E242B" strokeWidth="1.6" />
          <g clipPath="url(#sixdigit-box-clip)">
            <g className="card-digit-wave" style={{ animationDelay: t.delay }}>
              <text
                x="10.5"
                y="19"
                textAnchor="middle"
                fill={t.accent ? '#1D63B8' : '#1E242B'}
                fontFamily="'Patrick Hand', cursive"
                fontSize="17"
                fontWeight="700"
              >
                {t.digit}
              </text>
            </g>
          </g>
          <line x1="3" y1="25" x2="18" y2="25" stroke={t.accent ? '#1D63B8' : '#5B6472'} strokeWidth="1.6" strokeLinecap="round" />
        </g>
      ))}

      <g transform="translate(18, 74)">
        <rect x="0" y="0" width="66" height="28" rx="5" fill="#ECFDF5" fillOpacity="0.8" stroke="#1E7F6B" strokeWidth="1.5" />
        <path
          d="M9 15 L14 20 L23 9"
          pathLength="100"
          stroke="#1E7F6B"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="card-sketch-stroke"
        />
        <text x="30" y="19" fill="#1E7F6B" fontFamily="'Patrick Hand', cursive" fontSize="14" fontWeight="700">
          4 DIGITS
        </text>
      </g>
      <g transform="translate(94, 74)">
        <rect x="0" y="0" width="68" height="28" rx="5" fill="#EFF6FF" fillOpacity="0.8" stroke="#1D63B8" strokeWidth="1.5" />
        <circle cx="14" cy="14" r="5" fill="#1D63B8" className="card-dot-anim" />
        <text x="25" y="19" fill="#1D63B8" fontFamily="'Patrick Hand', cursive" fontSize="14" fontWeight="700">
          2 EXACT
        </text>
      </g>
    </svg>
  );
}

/* 3. Memory Challenge: miniature cards flip smoothly */
export function IllustrationMemory({ className = 'w-full h-full' }: IllustrationProps) {
  return (
    <svg viewBox="0 0 180 120" className={className} fill="none" aria-hidden="true">
      <rect x="4" y="4" width="172" height="112" rx="10" fill="#FFFDF9" fillOpacity="0.03" stroke="#1E242B" strokeOpacity="0.14" strokeWidth="1.2" />
      <g transform="translate(22, 20) rotate(-6)">
        <rect x="0" y="0" width="54" height="74" rx="7" fill="#F1E8D5" fillOpacity="0.82" stroke="#1E242B" strokeWidth="2" />
        <rect x="6" y="6" width="42" height="62" rx="4" stroke="#1E242B" strokeWidth="1.2" strokeDasharray="3 3" />
        <path d="M14 24 L40 50 M40 24 L14 50" stroke="#5B6472" strokeWidth="1.6" strokeLinecap="round" />
      </g>
      <g transform="translate(66, 15) rotate(2)">
        <g className="card-flip-anim">
          <rect x="0" y="0" width="54" height="74" rx="7" fill="#FFFDF9" fillOpacity="0.88" stroke="#1E242B" strokeWidth="2" />
          <polygon
            points="27,18 31,29 43,29 33,36 37,48 27,41 17,48 21,36 11,29 23,29"
            fill="#FDE68A"
            stroke="#B4690E"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <text x="27" y="64" textAnchor="middle" fill="#1E242B" fontFamily="'Patrick Hand', cursive" fontSize="11">
            STAR
          </text>
        </g>
      </g>
      <g transform="translate(108, 26) rotate(7)">
        <g className="card-flip-anim" style={{ animationDelay: '-1.4s' }}>
          <rect x="0" y="0" width="54" height="74" rx="7" fill="#FFFDF9" fillOpacity="0.9" stroke="#1D63B8" strokeWidth="2.2" />
          <polygon
            points="27,18 31,29 43,29 33,36 37,48 27,41 17,48 21,36 11,29 23,29"
            fill="#DBEAFE"
            stroke="#1D63B8"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <text x="27" y="64" textAnchor="middle" fill="#1D63B8" fontFamily="'Patrick Hand', cursive" fontSize="11">
            MATCH!
          </text>
        </g>
      </g>
    </svg>
  );
}

/* 4. 2048 Battle: number tiles move and combine */
export function Illustration2048({ className = 'w-full h-full' }: IllustrationProps) {
  return (
    <svg viewBox="0 0 180 120" className={className} fill="none" aria-hidden="true">
      <rect x="4" y="4" width="172" height="112" rx="10" fill="#FFFDF9" fillOpacity="0.03" stroke="#1E242B" strokeOpacity="0.14" strokeWidth="1.2" />
      {[28, 52, 76, 100, 124, 148].map((x) => (
        <line key={x} x1={x} y1="4" x2={x} y2="116" stroke="#1E7F6B" strokeOpacity="0.14" strokeWidth="1" />
      ))}
      {[24, 48, 72, 96].map((y) => (
        <line key={y} x1="4" y1={y} x2="176" y2={y} stroke="#1E7F6B" strokeOpacity="0.14" strokeWidth="1" />
      ))}

      <g transform="translate(26, 16)">
        <g className="card-slide-anim">
          <rect x="0" y="0" width="38" height="38" rx="5" fill="#DBEAFE" fillOpacity="0.88" stroke="#1D63B8" strokeWidth="1.8" />
          <text x="19" y="25" textAnchor="middle" fill="#1D63B8" fontFamily="'Patrick Hand', cursive" fontSize="20" fontWeight="700">
            4
          </text>
        </g>

        <rect x="45" y="0" width="38" height="38" rx="5" fill="#DBEAFE" fillOpacity="0.88" stroke="#1D63B8" strokeWidth="1.8" />
        <text x="64" y="25" textAnchor="middle" fill="#1D63B8" fontFamily="'Patrick Hand', cursive" fontSize="20" fontWeight="700">
          4
        </text>

        <g className="card-merge-pop">
          <rect x="90" y="0" width="38" height="38" rx="5" fill="#FEF3C7" stroke="#B4690E" strokeWidth="2" />
          <text x="109" y="25" textAnchor="middle" fill="#B4690E" fontFamily="'Patrick Hand', cursive" fontSize="20" fontWeight="700">
            8
          </text>
        </g>

        <rect x="0" y="46" width="38" height="38" rx="5" fill="#FCE7F3" fillOpacity="0.88" stroke="#BE123C" strokeWidth="1.8" />
        <text x="19" y="71" textAnchor="middle" fill="#BE123C" fontFamily="'Patrick Hand', cursive" fontSize="20" fontWeight="700">
          16
        </text>

        <g className="card-merge-pop" style={{ animationDelay: '-1.5s' }}>
          <rect x="45" y="46" width="83" height="38" rx="5" fill="#FDE68A" stroke="#1E242B" strokeWidth="2.2" />
          <text x="86.5" y="72" textAnchor="middle" fill="#1E242B" fontFamily="'Patrick Hand', cursive" fontSize="22" fontWeight="700">
            2048!
          </text>
        </g>
      </g>
    </svg>
  );
}

/* 5. Rock Paper Scissors: small hand gestures animate */
export function IllustrationRps({ className = 'w-full h-full' }: IllustrationProps) {
  return (
    <svg viewBox="0 0 180 120" className={className} fill="none" aria-hidden="true">
      <rect x="4" y="4" width="172" height="112" rx="10" fill="#FFFDF9" fillOpacity="0.03" stroke="#1E242B" strokeOpacity="0.14" strokeWidth="1.2" />
      <g transform="translate(14, 30)">
        <g className="card-rps-gesture">
          <path
            d="M12 36 C4 30, 5 14, 18 9 C28 5, 42 10, 44 23 C46 36, 32 42, 12 36 Z"
            fill="#E5E0D5"
            stroke="#1E242B"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path d="M16 18 L24 14 M18 28 L31 24" stroke="#5B6472" strokeWidth="1.4" strokeLinecap="round" />
        </g>
        <text x="24" y="57" textAnchor="middle" fill="#1E242B" fontFamily="'Patrick Hand', cursive" fontSize="13">
          ROCK
        </text>
      </g>

      <g transform="translate(68, 22)">
        <g className="card-rps-gesture" style={{ animationDelay: '-0.9s' }}>
          <path
            d="M4 2 L34 2 L44 12 L44 50 L4 50 Z"
            fill="#EFF6FF"
            stroke="#1D63B8"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path d="M34 2 L34 12 L44 12" stroke="#1D63B8" strokeWidth="1.8" strokeLinejoin="round" />
          <line x1="11" y1="22" x2="36" y2="22" stroke="#1D63B8" strokeWidth="1.6" strokeLinecap="round" />
          <line x1="11" y1="30" x2="36" y2="30" stroke="#1D63B8" strokeWidth="1.6" strokeLinecap="round" />
          <line x1="11" y1="38" x2="27" y2="38" stroke="#1D63B8" strokeWidth="1.6" strokeLinecap="round" />
        </g>
        <text x="24" y="66" textAnchor="middle" fill="#1D63B8" fontFamily="'Patrick Hand', cursive" fontSize="13">
          PAPER
        </text>
      </g>

      <g transform="translate(120, 26)">
        <g className="card-rps-gesture" style={{ animationDelay: '-1.8s' }}>
          <path
            d="M10 10 L36 32 M36 10 L10 32"
            stroke="#BE123C"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
          <circle cx="11" cy="36" r="7" fill="#FFFDF9" stroke="#BE123C" strokeWidth="2.2" />
          <circle cx="35" cy="36" r="7" fill="#FFFDF9" stroke="#BE123C" strokeWidth="2.2" />
        </g>
        <text x="23" y="61" textAnchor="middle" fill="#BE123C" fontFamily="'Patrick Hand', cursive" fontSize="13">
          SCISSORS
        </text>
      </g>
    </svg>
  );
}

/* 6. Dots and Boxes: lines draw between dots */
export function IllustrationDotsAndBoxes({ className = 'w-full h-full' }: IllustrationProps) {
  return (
    <svg viewBox="0 0 180 120" className={className} fill="none" aria-hidden="true">
      <rect x="4" y="4" width="172" height="112" rx="10" fill="#FFFDF9" fillOpacity="0.03" stroke="#1E242B" strokeOpacity="0.14" strokeWidth="1.2" />
      <g transform="translate(26, 18)">
        <rect x="0" y="0" width="42" height="42" fill="#1D63B8" fillOpacity="0.14" />
        <path d="M6 36 L36 6 M16 38 L38 16" stroke="#1D63B8" strokeOpacity="0.35" strokeWidth="1.4" strokeLinecap="round" />
        <rect x="42" y="42" width="42" height="42" fill="#BE123C" fillOpacity="0.13" />
        <path d="M48 78 L78 48 M58 80 L80 58" stroke="#BE123C" strokeOpacity="0.35" strokeWidth="1.4" strokeLinecap="round" />

        <path
          d="M0 0 L42 0 L42 42 L0 42 Z"
          pathLength="100"
          stroke="#1D63B8"
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="card-sketch-stroke"
          style={{ animationDelay: '350ms' }}
        />
        <path
          d="M42 42 L84 42 L84 84 L42 84 Z"
          pathLength="100"
          stroke="#BE123C"
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="card-sketch-stroke"
          style={{ animationDelay: '700ms' }}
        />
        <path
          d="M42 0 L84 0"
          pathLength="100"
          stroke="#1D63B8"
          strokeWidth="3"
          strokeLinecap="round"
          className="card-sketch-stroke"
          style={{ animationDelay: '550ms' }}
        />
        <path
          d="M0 84 L42 84"
          pathLength="100"
          stroke="#1E7F6B"
          strokeWidth="2.8"
          strokeLinecap="round"
          className="card-sketch-stroke"
          style={{ animationDelay: '900ms' }}
        />

        {[0, 42, 84].map((x, xi) =>
          [0, 42, 84].map((y, yi) => (
            <circle
              key={`${x}-${y}`}
              cx={x}
              cy={y}
              r="3.8"
              fill="#1E242B"
              className="card-dot-anim"
              style={{ animationDelay: `${(xi + yi) * 65}ms` }}
            />
          ))
        )}
      </g>

      <g transform="translate(132, 16) rotate(12)">
        <rect x="0" y="0" width="9" height="62" rx="2" fill="#1D63B8" stroke="#1E242B" strokeWidth="1.5" />
        <polygon points="0,62 4.5,74 9,62" fill="#F3D5B5" stroke="#1E242B" strokeWidth="1.5" />
      </g>
      <g transform="translate(148, 22) rotate(18)">
        <rect x="0" y="0" width="9" height="62" rx="2" fill="#BE123C" stroke="#1E242B" strokeWidth="1.5" />
        <polygon points="0,62 4.5,74 9,62" fill="#F3D5B5" stroke="#1E242B" strokeWidth="1.5" />
      </g>
    </svg>
  );
}

/* 7. Kollywood Movie Battle: tiny film reel rotates beside clapperboard & clues */
export function IllustrationMovieBattle({ className = 'w-full h-full' }: IllustrationProps) {
  return (
    <svg viewBox="0 0 180 120" className={className} fill="none" aria-hidden="true">
      <rect x="4" y="4" width="172" height="112" rx="10" fill="#FFFDF9" fillOpacity="0.03" stroke="#1E242B" strokeOpacity="0.14" strokeWidth="1.2" />

      {/* Rotating Tiny Film Reel */}
      <g transform="translate(36, 46)">
        <g className="card-reel-spin">
          <circle cx="0" cy="0" r="22" fill="#F1E8D5" stroke="#1E242B" strokeWidth="2.2" />
          <circle cx="0" cy="0" r="5" fill="#BE123C" stroke="#1E242B" strokeWidth="1.6" />
          <circle cx="0" cy="-13" r="4.2" fill="#FFFDF9" stroke="#1E242B" strokeWidth="1.5" />
          <circle cx="13" cy="0" r="4.2" fill="#FFFDF9" stroke="#1E242B" strokeWidth="1.5" />
          <circle cx="0" cy="13" r="4.2" fill="#FFFDF9" stroke="#1E242B" strokeWidth="1.5" />
          <circle cx="-13" cy="0" r="4.2" fill="#FFFDF9" stroke="#1E242B" strokeWidth="1.5" />
        </g>
        <path d="M12 18 Q28 24 40 20" stroke="#1E242B" strokeWidth="1.8" strokeDasharray="3 2" strokeLinecap="round" />
      </g>

      {/* Clapperboard + Clue Slip */}
      <g transform="translate(78, 22)">
        <rect x="0" y="0" width="84" height="76" rx="7" fill="#FEF3C7" fillOpacity="0.82" stroke="#1E242B" strokeWidth="1.8" />
        <rect x="0" y="0" width="84" height="16" rx="5" fill="#1E242B" />
        <path d="M12 0 L20 16 M32 0 L40 16 M52 0 L60 16 M72 0 L79 14" stroke="#FFFDF9" strokeWidth="3.2" />
        <text x="10" y="34" fill="#1E242B" fontFamily="'Patrick Hand', cursive" fontSize="13" fontWeight="700">
          CLUES:
        </text>
        <text x="10" y="52" fill="#1D63B8" fontFamily="'Patrick Hand', cursive" fontSize="14" fontWeight="700">
          T _ _ _ _ _ _
        </text>
        <text x="10" y="68" fill="#5B6472" fontFamily="'Patrick Hand', cursive" fontSize="12">
          Hero · 1997
        </text>
      </g>
    </svg>
  );
}

/* 8. Bingo: small numbered balls bounce gently beside mini card */
export function IllustrationBingo({ className = 'w-full h-full' }: IllustrationProps) {
  return (
    <svg viewBox="0 0 180 120" className={className} fill="none" aria-hidden="true">
      <rect x="4" y="4" width="172" height="112" rx="10" fill="#FFFDF9" fillOpacity="0.03" stroke="#1E242B" strokeOpacity="0.14" strokeWidth="1.2" />

      {/* Mini Bingo Sheet */}
      <g transform="translate(14, 14)">
        <rect x="0" y="0" width="94" height="92" rx="6" fill="#FBF6EC" fillOpacity="0.88" stroke="#1E242B" strokeWidth="2" />
        <rect x="0" y="0" width="94" height="20" rx="5" fill="#BE123C" />
        <text x="47" y="14.5" textAnchor="middle" fill="#FFFDF9" fontFamily="'Patrick Hand', cursive" fontSize="13" fontWeight="700" letterSpacing="3">
          BINGO
        </text>

        <path d="M31 20 L31 92 M63 20 L63 92 M0 44 L94 44 M0 68 L94 68" stroke="#1E242B" strokeWidth="1.3" />
        <text x="15.5" y="37" textAnchor="middle" fill="#1E242B" fontFamily="'Patrick Hand', cursive" fontSize="13">07</text>
        <text x="47" y="37" textAnchor="middle" fill="#1E242B" fontFamily="'Patrick Hand', cursive" fontSize="13">22</text>
        <text x="78.5" y="37" textAnchor="middle" fill="#1E242B" fontFamily="'Patrick Hand', cursive" fontSize="13">41</text>

        <text x="15.5" y="61" textAnchor="middle" fill="#1E242B" fontFamily="'Patrick Hand', cursive" fontSize="13">12</text>
        <text x="47" y="61" textAnchor="middle" fill="#1D63B8" fontFamily="'Patrick Hand', cursive" fontSize="11" fontWeight="700">FREE</text>
        <text x="78.5" y="61" textAnchor="middle" fill="#1E242B" fontFamily="'Patrick Hand', cursive" fontSize="13">39</text>

        <text x="15.5" y="84" textAnchor="middle" fill="#1E242B" fontFamily="'Patrick Hand', cursive" fontSize="13">15</text>
        <text x="47" y="84" textAnchor="middle" fill="#1E242B" fontFamily="'Patrick Hand', cursive" fontSize="13">29</text>
        <text x="78.5" y="84" textAnchor="middle" fill="#1E242B" fontFamily="'Patrick Hand', cursive" fontSize="13">64</text>

        <circle cx="15.5" cy="32.5" r="9.2" stroke="#1D63B8" strokeWidth="2.2" />
        <circle cx="47" cy="56.5" r="9.2" stroke="#BE123C" strokeWidth="2.2" />
        <circle cx="78.5" cy="80" r="9.2" stroke="#1D63B8" strokeWidth="2.2" />
      </g>

      {/* Bouncing Numbered Bingo Balls */}
      <g transform="translate(132, 32)">
        <g className="card-bingo-ball">
          <circle cx="0" cy="0" r="13" fill="#DBEAFE" stroke="#1D63B8" strokeWidth="2" />
          <circle cx="0" cy="0" r="7.5" fill="#FFFDF9" />
          <text x="0" y="4" textAnchor="middle" fill="#1E242B" fontFamily="'Patrick Hand', cursive" fontSize="11" fontWeight="700">
            14
          </text>
        </g>
      </g>

      <g transform="translate(154, 62)">
        <g className="card-bingo-ball" style={{ animationDelay: '-0.7s' }}>
          <circle cx="0" cy="0" r="12.5" fill="#FCE7F3" stroke="#BE123C" strokeWidth="2" />
          <circle cx="0" cy="0" r="7.2" fill="#FFFDF9" />
          <text x="0" y="4" textAnchor="middle" fill="#1E242B" fontFamily="'Patrick Hand', cursive" fontSize="11" fontWeight="700">
            29
          </text>
        </g>
      </g>

      <g transform="translate(128, 88)">
        <g className="card-bingo-ball" style={{ animationDelay: '-1.4s' }}>
          <circle cx="0" cy="0" r="12" fill="#FEF3C7" stroke="#B4690E" strokeWidth="2" />
          <circle cx="0" cy="0" r="7" fill="#FFFDF9" />
          <text x="0" y="3.8" textAnchor="middle" fill="#1E242B" fontFamily="'Patrick Hand', cursive" fontSize="10.5" fontWeight="700">
            63
          </text>
        </g>
      </g>
    </svg>
  );
}

export const GameIllustration = memo(function GameIllustration({
  type,
  className,
}: {
  type: GameId;
  className?: string;
}) {
  switch (type) {
    case 'tictactoe':
      return <IllustrationTicTacToe className={className} />;
    case 'sixdigit':
      return <IllustrationSixDigit className={className} />;
    case 'memory':
      return <IllustrationMemory className={className} />;
    case '2048':
      return <Illustration2048 className={className} />;
    case 'rps':
      return <IllustrationRps className={className} />;
    case 'dotsandboxes':
      return <IllustrationDotsAndBoxes className={className} />;
    case 'movies':
      return <IllustrationMovieBattle className={className} />;
    case 'bingo':
      return <IllustrationBingo className={className} />;
  }
});

export function RpsHandDrawing({
  move,
  className = 'w-16 h-16',
}: {
  move: 'rock' | 'paper' | 'scissors';
  className?: string;
}) {
  if (move === 'rock') {
    return (
      <svg viewBox="0 0 80 80" className={className} fill="none" aria-hidden="true">
        <path
          d="M19 52 C11 42, 13 22, 29 16 C45 10, 65 18, 67 36 C69 54, 49 65, 19 52 Z"
          fill="#E5DEC9"
          stroke="#1E242B"
          strokeWidth="2.8"
          strokeLinejoin="round"
        />
        <path d="M26 27 L39 22 M28 41 L49 35 M36 52 L53 47" stroke="#5B6472" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    );
  }
  if (move === 'paper') {
    return (
      <svg viewBox="0 0 80 80" className={className} fill="none" aria-hidden="true">
        <path
          d="M16 12 L52 12 L64 24 L64 68 L16 68 Z"
          fill="#FFFDF9"
          stroke="#1D63B8"
          strokeWidth="2.8"
          strokeLinejoin="round"
        />
        <path d="M52 12 L52 24 L64 24" stroke="#1D63B8" strokeWidth="2.2" strokeLinejoin="round" />
        <line x1="24" y1="33" x2="54" y2="33" stroke="#1D63B8" strokeWidth="2" strokeLinecap="round" />
        <line x1="24" y1="44" x2="54" y2="44" stroke="#1D63B8" strokeWidth="2" strokeLinecap="round" />
        <line x1="24" y1="55" x2="43" y2="55" stroke="#1D63B8" strokeWidth="2" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 80 80" className={className} fill="none" aria-hidden="true">
      <path d="M21 15 L56 49 M59 15 L24 49" stroke="#BE123C" strokeWidth="3.5" strokeLinecap="round" />
      <circle cx="24" cy="57" r="10" fill="#FFFDF9" stroke="#BE123C" strokeWidth="2.8" />
      <circle cx="56" cy="57" r="10" fill="#FFFDF9" stroke="#BE123C" strokeWidth="2.8" />
      <circle cx="40" cy="34" r="2.5" fill="#1E242B" />
    </svg>
  );
}

export function MemoryDoodleIcon({ token, className = 'w-8 h-8' }: { token: string; className?: string }) {
  switch (token) {
    case 'ATOM':
      return (
        <svg viewBox="0 0 40 40" className={className} fill="none" aria-hidden="true">
          <ellipse cx="20" cy="20" rx="14" ry="6" transform="rotate(30 20 20)" stroke="#1D63B8" strokeWidth="2" />
          <ellipse cx="20" cy="20" rx="14" ry="6" transform="rotate(-30 20 20)" stroke="#BE123C" strokeWidth="2" />
          <circle cx="20" cy="20" r="3" fill="#1E242B" />
        </svg>
      );
    case 'BOLT':
      return (
        <svg viewBox="0 0 40 40" className={className} fill="none" aria-hidden="true">
          <polygon points="22,6 10,22 19,22 17,34 30,18 21,18" fill="#FDE68A" stroke="#B4690E" strokeWidth="2" strokeLinejoin="round" />
        </svg>
      );
    case 'COMET':
      return (
        <svg viewBox="0 0 40 40" className={className} fill="none" aria-hidden="true">
          <circle cx="27" cy="13" r="6" fill="#DBEAFE" stroke="#1D63B8" strokeWidth="2" />
          <path d="M21 17 L8 30 M24 21 L14 32 M17 14 L7 23" stroke="#1D63B8" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'DELTA':
      return (
        <svg viewBox="0 0 40 40" className={className} fill="none" aria-hidden="true">
          <polygon points="20,7 33,31 7,31" fill="#ECFDF5" stroke="#1E7F6B" strokeWidth="2.2" strokeLinejoin="round" />
          <line x1="14" y1="25" x2="26" y2="25" stroke="#1E7F6B" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );
    case 'ECHO':
      return (
        <svg viewBox="0 0 40 40" className={className} fill="none" aria-hidden="true">
          <path d="M8 20 C12 12, 16 28, 20 20 C24 12, 28 28, 32 20" stroke="#1D63B8" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M10 27 C14 21, 18 33, 22 27 C26 21, 29 31, 32 27" stroke="#5B6472" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );
    case 'FLARE':
      return (
        <svg viewBox="0 0 40 40" className={className} fill="none" aria-hidden="true">
          <circle cx="20" cy="20" r="6.5" fill="#FEF3C7" stroke="#B4690E" strokeWidth="2" />
          <path d="M20 6 L20 10 M20 30 L20 34 M6 20 L10 20 M30 20 L34 20 M10 10 L13 13 M27 27 L30 30 M30 10 L27 13 M13 27 L10 30" stroke="#B4690E" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'GLYPH':
      return (
        <svg viewBox="0 0 40 40" className={className} fill="none" aria-hidden="true">
          <rect x="9" y="9" width="22" height="22" rx="3" stroke="#1E242B" strokeWidth="2" />
          <path d="M14 20 L20 14 L26 20 L20 26 Z" fill="#FCE7F3" stroke="#BE123C" strokeWidth="1.8" />
        </svg>
      );
    case 'HELIX':
      return (
        <svg viewBox="0 0 40 40" className={className} fill="none" aria-hidden="true">
          <path d="M20 20 C20 16, 25 16, 25 20 C25 26, 14 26, 14 19 C14 11, 29 11, 29 21 C29 30, 12 31, 10 22" stroke="#1E7F6B" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );
    case 'ION':
      return (
        <svg viewBox="0 0 40 40" className={className} fill="none" aria-hidden="true">
          <circle cx="14" cy="14" r="5" fill="#DBEAFE" stroke="#1D63B8" strokeWidth="2" />
          <circle cx="27" cy="26" r="5" fill="#FCE7F3" stroke="#BE123C" strokeWidth="2" />
          <path d="M18 17 L23 22" stroke="#1E242B" strokeWidth="2" strokeDasharray="2 2" strokeLinecap="round" />
        </svg>
      );
    case 'NOVA':
      return (
        <svg viewBox="0 0 40 40" className={className} fill="none" aria-hidden="true">
          <polygon points="20,6 23,16 33,20 23,24 20,34 17,24 7,20 17,16" fill="#FCE7F3" stroke="#BE123C" strokeWidth="2" strokeLinejoin="round" />
        </svg>
      );
    case 'ORBIT':
      return (
        <svg viewBox="0 0 40 40" className={className} fill="none" aria-hidden="true">
          <circle cx="20" cy="20" r="11" stroke="#1E242B" strokeWidth="1.8" strokeDasharray="4 3" />
          <circle cx="20" cy="20" r="4" fill="#1D63B8" />
          <circle cx="30" cy="15" r="3" fill="#BE123C" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 40 40" className={className} fill="none" aria-hidden="true">
          <polygon points="20,7 33,20 20,33 7,20" fill="#DBEAFE" stroke="#1D63B8" strokeWidth="2" strokeLinejoin="round" />
          <circle cx="20" cy="20" r="3" fill="#1E242B" />
        </svg>
      );
  }
}
