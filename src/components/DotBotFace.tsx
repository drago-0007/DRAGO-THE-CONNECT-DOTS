import type { DotBotDifficulty, DotBotMood } from '../../shared/types.ts';

interface DotBotFaceProps {
  mood: DotBotMood;
  difficulty: DotBotDifficulty;
  message?: string;
  compact?: boolean;
}

const MOOD_META: Record<DotBotMood, { label: string; eyeColor: string }> = {
  idle: { label: 'Ready at the Desk', eyeColor: '#1D63B8' },
  thinking: { label: 'Sketching Next Line', eyeColor: '#B4690E' },
  happy: { label: 'Box Claimed!', eyeColor: '#1E7F6B' },
  surprised: { label: 'Nice Counter!', eyeColor: '#BE123C' },
  smug: { label: 'Chain Trap Set', eyeColor: '#1D63B8' },
  focused: { label: 'Calculating End-Game', eyeColor: '#1D63B8' },
  gg: { label: 'Good Game!', eyeColor: '#1E7F6B' },
};

export function DotBotFace({ mood, difficulty, message, compact = false }: DotBotFaceProps) {
  const meta = MOOD_META[mood] || MOOD_META.idle;

  return (
    <div
      className={`flex items-center gap-3 rounded-xl bg-[#FFFDF9] border border-[#1E242B] shadow-[2px_3px_0px_rgba(30,36,43,0.12)] ${
        compact ? 'px-3 py-2' : 'p-3.5'
      }`}
    >
      <div className={`relative shrink-0 ${compact ? 'w-11 h-11' : 'w-14 h-14'}`}>
        <svg viewBox="0 0 80 80" className="w-full h-full" fill="none" aria-label="DotBot sketchbook mascot">
          {/* Paper backing circle */}
          <circle cx="40" cy="40" r="36" fill="#FBF6EC" stroke="#1E242B" strokeWidth="2.2" />
          {/* Sketch antenna */}
          <path d="M40 16 L40 8" stroke="#1E242B" strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="40" cy="6.5" r="3.5" fill={meta.eyeColor} stroke="#1E242B" strokeWidth="1.5" />
          {/* Bot head box with pencil hatch */}
          <rect x="17" y="18" width="46" height="40" rx="10" fill="#FFFDF9" stroke="#1E242B" strokeWidth="2.4" />
          <path d="M21 51 L27 57 M53 57 L59 51" stroke="#1E242B" strokeOpacity="0.25" strokeWidth="1.4" strokeLinecap="round" />

          {/* Expressive Eyes by Mood */}
          {mood === 'happy' || mood === 'gg' ? (
            <>
              <path d="M26 36 Q30 30 34 36" stroke={meta.eyeColor} strokeWidth="2.8" strokeLinecap="round" />
              <path d="M46 36 Q50 30 54 36" stroke={meta.eyeColor} strokeWidth="2.8" strokeLinecap="round" />
            </>
          ) : mood === 'surprised' ? (
            <>
              <circle cx="30" cy="35" r="4.5" stroke={meta.eyeColor} strokeWidth="2.4" fill="#FFFDF9" />
              <circle cx="50" cy="35" r="4.5" stroke={meta.eyeColor} strokeWidth="2.4" fill="#FFFDF9" />
              <circle cx="30" cy="35" r="1.5" fill="#1E242B" />
              <circle cx="50" cy="35" r="1.5" fill="#1E242B" />
            </>
          ) : mood === 'focused' || mood === 'smug' ? (
            <>
              <path d="M25 32 L34 34" stroke="#1E242B" strokeWidth="2.2" strokeLinecap="round" />
              <path d="M55 32 L46 34" stroke="#1E242B" strokeWidth="2.2" strokeLinecap="round" />
              <circle cx="30" cy="37" r="3" fill={meta.eyeColor} />
              <circle cx="50" cy="37" r="3" fill={meta.eyeColor} />
            </>
          ) : (
            <>
              <circle cx="30" cy="35" r="3.4" fill={meta.eyeColor} />
              <circle cx="50" cy="35" r="3.4" fill={meta.eyeColor} />
            </>
          )}

          {/* Mouth Line */}
          {mood === 'happy' || mood === 'gg' ? (
            <path d="M32 45 Q40 52 48 45" stroke="#1E242B" strokeWidth="2.4" strokeLinecap="round" />
          ) : mood === 'surprised' ? (
            <circle cx="40" cy="47" r="3" stroke="#1E242B" strokeWidth="2.2" />
          ) : mood === 'thinking' ? (
            <path d="M33 47 Q38 45 47 47" stroke="#1E242B" strokeWidth="2.2" strokeLinecap="round" />
          ) : mood === 'smug' ? (
            <path d="M33 46 Q41 50 48 43" stroke="#1E242B" strokeWidth="2.2" strokeLinecap="round" />
          ) : (
            <path d="M33 46 L47 46" stroke="#1E242B" strokeWidth="2.2" strokeLinecap="round" />
          )}

          {/* Mini corner dot doodles */}
          <circle cx="14" cy="64" r="2.2" fill="#1D63B8" />
          <circle cx="66" cy="64" r="2.2" fill="#BE123C" />
        </svg>
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="font-display text-base font-bold text-[#1E242B]">DotBot</span>
          <span className="text-xs font-semibold text-[#5B6472] uppercase tracking-wider">
            · {difficulty}
          </span>
          <span className="text-xs font-semibold" style={{ color: meta.eyeColor }}>
            · {meta.label}
          </span>
        </div>
        {message && (
          <p className="text-xs sm:text-sm text-[#4F5965] mt-0.5 leading-snug line-clamp-2 italic">
            &ldquo;{message}&rdquo;
          </p>
        )}
      </div>
    </div>
  );
}
