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
            <rect x="0" y="0" width="7" height="20" rx="1.5" fill="#1D63B8" stroke="#1E242B" strokeWidth="1.3" />
            <rect x="0" y="-4" width="7" height="4" fill="#F4A3B4" stroke="#1E242B" strokeWidth="1.1" />
            <polygon points="0,20 3.5,27 7,20" fill="#F3D5B5" stroke="#1E242B" strokeWidth="1.3" />
          </g>
        </g>
      </svg>
      <div className="font-display text-lg font-bold text-[#1E242B]">{label}</div>
    </div>
  );
}

export function VictorySketchCelebration({ className = 'w-28 h-16' }: { className?: string }) {
  return (
    <svg viewBox="0 0 148 76" className={className} fill="none" aria-hidden="true">
      {/* Drawn Crown */}
      <path
        d="M38 54 L34 25 L54 38 L74 16 L94 38 L114 25 L110 54 Z"
        pathLength="100"
        fill="#FEF3C7"
        stroke="#B4690E"
        strokeWidth="2.8"
        strokeLinejoin="round"
        className="animate-stroke-draw"
      />
      <line
        x1="38"
        y1="60"
        x2="110"
        y2="60"
        pathLength="100"
        stroke="#1E242B"
        strokeWidth="2.4"
        strokeLinecap="round"
        className="animate-stroke-draw"
        style={{ animationDelay: '160ms' }}
      />
      {/* Celebration Pencil Starbursts & Confetti */}
      <path
        d="M16 18 L24 26 M24 18 L16 26 M124 16 L132 24 M132 16 L124 24"
        pathLength="100"
        stroke="#1D63B8"
        strokeWidth="2.2"
        strokeLinecap="round"
        className="animate-stroke-draw"
        style={{ animationDelay: '220ms' }}
      />
      <path
        d="M14 46 L23 46 M125 44 L134 44 M26 11 Q30 7 35 12 M112 10 Q117 6 122 11"
        pathLength="100"
        stroke="#BE123C"
        strokeWidth="2.2"
        strokeLinecap="round"
        className="animate-stroke-draw"
        style={{ animationDelay: '290ms' }}
      />
    </svg>
  );
}

export function DefeatSketchEncouragement({ className = 'w-28 h-16' }: { className?: string }) {
  return (
    <svg viewBox="0 0 148 76" className={className} fill="none" aria-hidden="true">
      {/* Resilient Paper Airplane & Notebook Rematch Spark */}
      <path
        d="M18 58 Q48 44 74 44"
        pathLength="100"
        stroke="#5B6472"
        strokeWidth="2"
        strokeDasharray="4 4"
        strokeLinecap="round"
        className="animate-stroke-draw"
      />
      <path
        d="M58 38 L120 18 L92 54 L82 42 Z"
        pathLength="100"
        fill="#FCE7F3"
        stroke="#BE123C"
        strokeWidth="2.4"
        strokeLinejoin="round"
        className="animate-stroke-draw"
        style={{ animationDelay: '120ms' }}
      />
      <line
        x1="82"
        y1="42"
        x2="120"
        y2="18"
        pathLength="100"
        stroke="#1E242B"
        strokeWidth="1.8"
        strokeLinecap="round"
        className="animate-stroke-draw"
        style={{ animationDelay: '200ms' }}
      />
      <path
        d="M126 36 L134 36 M130 32 L130 40"
        pathLength="100"
        stroke="#1D63B8"
        strokeWidth="2"
        strokeLinecap="round"
        className="animate-stroke-draw"
        style={{ animationDelay: '280ms' }}
      />
    </svg>
  );
}

export function DrawSketchCelebration({ className = 'w-28 h-16' }: { className?: string }) {
  return (
    <svg viewBox="0 0 148 76" className={className} fill="none" aria-hidden="true">
      {/* Crossed Twin Pencils Sketch */}
      <path
        d="M36 56 L102 18 L110 26 L44 64 Z"
        pathLength="100"
        fill="#DBEAFE"
        stroke="#1D63B8"
        strokeWidth="2.2"
        strokeLinejoin="round"
        className="animate-stroke-draw"
      />
      <path
        d="M112 56 L46 18 L38 26 L104 64 Z"
        pathLength="100"
        fill="#FCE7F3"
        stroke="#BE123C"
        strokeWidth="2.2"
        strokeLinejoin="round"
        className="animate-stroke-draw"
        style={{ animationDelay: '140ms' }}
      />
      <circle cx="74" cy="41" r="6" fill="#FEF3C7" stroke="#1E242B" strokeWidth="2" />
    </svg>
  );
}
