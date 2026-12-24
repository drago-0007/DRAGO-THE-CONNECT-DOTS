import { ExternalLink, Play, ShieldCheck, Sparkles } from 'lucide-react';
import { GAME_CATALOG, type PublicFounderProfile } from '../../shared/types.ts';
import { FounderProfileCard } from './FounderProfileCard.tsx';

interface AboutViewProps {
  publicFounder?: PublicFounderProfile | null;
  onReplayIntro: () => void;
}

export function AboutView({ publicFounder = null, onReplayIntro }: AboutViewProps) {
  return (
    <div className="space-y-6 animate-paper-settle">
      <FounderProfileCard founder={publicFounder} />

      <section className="paper-card bg-notebook-sheet p-6 sm:p-8">
        <div className="pl-3 sm:pl-6 space-y-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-5 pb-5 border-b border-[#1E242B]/15">
            <div className="space-y-2">
              <div className="text-xs font-bold uppercase tracking-widest text-[#BE123C]">
                Creator &amp; Studio Identity
              </div>
              <h1 className="font-crest text-3xl sm:text-4xl font-extrabold text-[#1E242B]">
                DEMON CASTLE
              </h1>
              <p className="font-signature text-3xl font-bold text-[#1D63B8]">
                Created by DRAGO 🖤
              </p>
            </div>

            {/* Hand-drawn Crown & Castle Crest Emblem */}
            <svg viewBox="0 0 180 90" className="w-44 h-22 shrink-0" fill="none" aria-label="Demon Castle Crown Emblem">
              <rect x="4" y="4" width="172" height="82" rx="10" fill="#FBF6EC" stroke="#1E242B" strokeWidth="1.8" />
              {/* Crown */}
              <path
                d="M28 62 L24 38 L40 48 L50 30 L60 48 L76 38 L72 62 Z"
                fill="#FEF3C7"
                stroke="#1E242B"
                strokeWidth="2.2"
                strokeLinejoin="round"
              />
              <line x1="27" y1="67" x2="73" y2="67" stroke="#B4690E" strokeWidth="2.4" strokeLinecap="round" />
              {/* Small Castle */}
              <path
                d="M94 67 L154 67 L154 44 L142 44 L142 50 L132 50 L132 44 L116 44 L116 50 L106 50 L106 44 L94 44 Z"
                fill="#F1E8D5"
                stroke="#1E242B"
                strokeWidth="2.2"
                strokeLinejoin="round"
              />
              <path
                d="M93 44 L100 28 L107 44 M117 44 L124 23 L131 44 M141 44 L148 28 L155 44"
                stroke="#BE123C"
                strokeWidth="2.2"
                strokeLinejoin="round"
              />
              <path d="M118 67 L118 55 Q124 49 130 55 L130 67" fill="#1E242B" fillOpacity="0.18" stroke="#1E242B" strokeWidth="2" />
            </svg>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="paper-card-soft p-5 space-y-3">
              <div className="font-display text-2xl font-bold text-[#1E242B]">Follow the Creator</div>
              <p className="text-sm text-[#4F5965] leading-relaxed">
                THE CONNECT DOTS is crafted as a traditional pen-and-paper multiplayer tabletop collection under the{' '}
                <strong className="text-[#1E242B]">DEMON CASTLE</strong> banner by{' '}
                <strong className="text-[#1E242B]">DRAGO 🖤</strong>.
              </p>
              <a
                href="https://www.instagram.com/itzzzz_me_drago_game_lover_7"
                target="_blank"
                rel="noopener noreferrer"
                data-glass-surface="approved"
                data-glass-profile="cta-button"
                className="paper-btn inline-flex items-center gap-2 px-4 py-2.5 bg-[#FFFDF9]/26 hover:bg-[#FCE7F3]/50 text-[#1D63B8] hover:text-[#BE123C] text-sm font-bold min-h-[44px]"
              >
                <span>Instagram: @itzzzz_me_drago_game_lover_7</span>
                <ExternalLink className="w-4 h-4 shrink-0" />
              </a>
            </div>

            <div className="paper-card-soft p-5 space-y-3 flex flex-col justify-between">
              <div className="space-y-2">
                <div className="font-display text-2xl font-bold text-[#1E242B] flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-[#1D63B8]" />
                  <span>Notebook Introduction</span>
                </div>
                <p className="text-sm text-[#4F5965] leading-relaxed">
                  Watch the hand-drawn pencil signature sequence drawing DRAGO 🖤, the crown, small castle, and DEMON
                  CASTLE emblem on fresh cream notebook paper.
                </p>
              </div>
              <button
                type="button"
                data-glass-surface="approved"
                data-glass-profile="cta-button"
                onClick={onReplayIntro}
                className="paper-btn self-start inline-flex items-center gap-2 px-4 py-2.5 bg-[#1D63B8] hover:bg-[#175197] text-[#FFFDF9] text-sm font-semibold cursor-pointer min-h-[44px]"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Replay Creator Intro</span>
              </button>
            </div>
          </div>

          <div className="pt-2 space-y-3">
            <div className="flex items-center gap-2 font-display text-2xl font-bold text-[#1E242B]">
              <ShieldCheck className="w-5 h-5 text-[#1E7F6B]" />
              <span>Eight Paper &amp; Pencil Games Included</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs sm:text-sm">
              {GAME_CATALOG.map((g) => (
                <div key={g.id} className="glass-game-card p-3.5">
                  <div className="font-display text-lg font-bold text-[#1E242B]">{g.title}</div>
                  <div className="text-xs text-[#4F5965] mt-0.5">{g.category}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
