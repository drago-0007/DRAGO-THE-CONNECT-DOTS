export function PaperDoodleBackdrop() {
  return (
    <div
      className="pointer-events-none fixed inset-0 overflow-hidden z-0 select-none opacity-45"
      aria-hidden="true"
    >
      {/* Subtle static corner graph margin sketch (non-distracting) */}
      <svg
        viewBox="0 0 120 120"
        className="absolute top-16 left-4 w-24 h-24 text-[#5B6472]/18"
        fill="none"
      >
        <path d="M18 20 L102 18 M20 50 L100 52 M22 82 L98 80" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
        <path d="M35 12 L33 96 M70 14 L72 94" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
        <circle cx="34" cy="51" r="2.8" fill="#1D63B8" fillOpacity="0.3" />
        <circle cx="71" cy="51" r="2.8" fill="#BE123C" fillOpacity="0.3" />
      </svg>

      {/* Subtle corner crest star doodle */}
      <svg
        viewBox="0 0 120 120"
        className="hidden sm:block absolute top-24 right-6 w-16 h-16 text-[#1D63B8]/16"
        fill="none"
      >
        <polygon
          points="60,18 66,42 90,44 70,58 76,82 58,68 40,82 46,58 28,44 52,42"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
      </svg>

      {/* Subtle bottom-right margin arrow */}
      <svg
        viewBox="0 0 140 100"
        className="hidden lg:block absolute bottom-10 right-8 w-24 h-16 text-[#1E7F6B]/18"
        fill="none"
      >
        <path d="M18 70 Q56 22 110 44" stroke="currentColor" strokeWidth="1.8" strokeDasharray="4 4" strokeLinecap="round" />
        <path d="M100 35 L112 45 L98 52" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="18" cy="70" r="2.6" fill="currentColor" />
      </svg>
    </div>
  );
}
