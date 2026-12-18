export function PencilProgressIndicator({ label = 'Sketching notebook...' }: { label?: string }) {
  return (
    <div className="paper-card p-6 max-w-xs mx-auto text-center space-y-3 animate-paper-settle">
      <svg viewBox="0 0 200 44" className="w-48 h-11 mx-auto" fill="none" aria-hidden="true">
        <line x1="16" y1="30" x2="184" y2="30" stroke="#1E242B" strokeOpacity="0.2" strokeWidth="2" strokeLinecap="round" />
        <path
          d="M16 30 Q58 27 100 30 T184 30"
          pathLength="100"
          stroke="#1D63B8"
          strokeWidth="3.2"
          strokeLinecap="round"
          className="card-sketch-stroke"
          style={{ animation: 'card-draw-loop 1.8s ease-in-out infinite' }}
        />
        <g style={{ animation: 'card-2048-slide 1.8s ease-in-out infinite' }}>
          <g transform="translate(88, 4) rotate(24)">
            <rect x="0" y="0" width="7" height="22" rx="1.5" fill="#1D63B8" stroke="#1E242B" strokeWidth="1.3" />
            <polygon points="0,22 3.5,28 7,22" fill="#F3D5B5" stroke="#1E242B" strokeWidth="1.3" />
          </g>
        </g>
      </svg>
      <div className="font-display text-lg font-bold text-[#1E242B]">{label}</div>
    </div>
  );
}

export function VictorySketchCelebration({ className = 'w-28 h-16' }: { className?: string }) {
  return (
    <svg viewBox="0 0 140 72" className={className} fill="none" aria-hidden="true">
      {/* Drawn Crown */}
      <path
        d="M36 52 L32 24 L52 37 L70 16 L88 37 L108 24 L104 52 Z"
        pathLength="100"
        fill="#FEF3C7"
        stroke="#B4690E"
        strokeWidth="2.8"
        strokeLinejoin="round"
        className="animate-stroke-draw"
      />
      <line
        x1="36"
        y1="57"
        x2="104"
        y2="57"
        pathLength="100"
        stroke="#1E242B"
        strokeWidth="2.4"
        strokeLinecap="round"
        className="animate-stroke-draw"
        style={{ animationDelay: '180ms' }}
      />
      {/* Celebration Pencil Starbursts */}
      <path
        d="M18 18 L24 24 M24 18 L18 24 M118 16 L124 22 M124 16 L118 22"
        pathLength="100"
        stroke="#1D63B8"
        strokeWidth="2.2"
        strokeLinecap="round"
        className="animate-stroke-draw"
        style={{ animationDelay: '250ms' }}
      />
      <path
        d="M14 44 L22 44 M118 42 L126 42"
        pathLength="100"
        stroke="#BE123C"
        strokeWidth="2.2"
        strokeLinecap="round"
        className="animate-stroke-draw"
        style={{ animationDelay: '310ms' }}
      />
    </svg>
  );
}
