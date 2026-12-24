import { memo } from 'react';
import { Crown, History, Home, Info, Play, Settings, User, Users } from 'lucide-react';
import { FounderBadge } from './FounderBadge.tsx';
import { LogoConnectDotsMark } from './PaperIllustrations.tsx';
import { TierBadge } from './TierIdentityBadges.tsx';

export type NavTab = 'dashboard' | 'rooms' | 'history' | 'profile' | 'founder' | 'about' | 'settings';

interface TopBarProps {
  activeTab: NavTab;
  inActiveMatch: boolean;
  isFounder?: boolean;
  founderBadge?: string | null;
  isVip?: boolean;
  onSelectTab: (tab: NavTab) => void;
  onQuickMatch: () => void;
  onOpenPublicFounder?: () => void;
}

const NAV_ITEMS: { id: NavTab; label: string; mobileLabel: string; icon: typeof Home }[] = [
  { id: 'dashboard', label: 'Games', mobileLabel: 'Games', icon: Home },
  { id: 'rooms', label: 'Rooms', mobileLabel: 'Rooms', icon: Users },
  { id: 'history', label: 'History', mobileLabel: 'Log', icon: History },
  { id: 'profile', label: 'Profile', mobileLabel: 'Me', icon: User },
  { id: 'founder', label: 'Vault', mobileLabel: 'VIP', icon: Crown },
  { id: 'about', label: 'About', mobileLabel: 'About', icon: Info },
  { id: 'settings', label: 'Settings', mobileLabel: 'Prefs', icon: Settings },
];

export const TopBar = memo(function TopBar({
  activeTab,
  inActiveMatch,
  isFounder = false,
  founderBadge,
  isVip = false,
  onSelectTab,
  onQuickMatch,
  onOpenPublicFounder,
}: TopBarProps) {
  return (
    <>
      <header
        data-glass-crack-ignore={inActiveMatch ? 'true' : undefined}
        className="topbar-glass sticky top-0 z-40 bg-[#FFFDF9]/26 backdrop-blur-[5px] border-b border-white/45 shadow-[0_2px_14px_rgba(30,36,43,0.06)] pt-[env(safe-area-inset-top)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]"
      >
        <div className="max-w-7xl mx-auto h-16 px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-4">
          <button
            type="button"
            onClick={() => onSelectTab('dashboard')}
            className="flex items-center gap-2 sm:gap-2.5 text-left whitespace-nowrap shrink min-w-0 group cursor-pointer"
          >
            <LogoConnectDotsMark className="w-8 h-8 sm:w-9 sm:h-9 shrink-0 transition-transform group-hover:-rotate-3" />
            <span className="font-display text-base min-[400px]:text-lg sm:text-2xl font-bold tracking-tight text-[#1E242B] leading-none truncate">
              THE CONNECT DOTS
            </span>
          </button>

          <nav className="hidden md:flex items-center gap-1" aria-label="Primary Navigation">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = !inActiveMatch && activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  data-glass-surface={inActiveMatch ? undefined : 'approved'}
                  data-glass-profile={inActiveMatch ? undefined : 'nav-button'}
                  onClick={() => onSelectTab(item.id)}
                  className={`relative px-2.5 lg:px-3 py-2 rounded-lg text-sm font-semibold whitespace-nowrap shrink-0 flex items-center gap-1.5 transition-colors cursor-pointer min-h-[40px] ${
                    active
                      ? 'bg-[#FFFDF9]/38 text-[#1D63B8] border border-[#1D63B8]/45 shadow-[0_0_12px_rgba(29,99,184,0.12)]'
                      : 'text-[#3B4452] hover:text-[#1E242B] hover:bg-[#FFFDF9]/25 border border-transparent'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{item.label}</span>
                  {active && (
                    <span
                      aria-hidden="true"
                      className="animate-underline-sketch absolute left-2.5 right-2.5 -bottom-[2px] h-[2.5px] bg-[#1D63B8] rounded-full"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            {isFounder ? (
              <button
                type="button"
                onClick={() => onSelectTab('founder')}
                className="hidden sm:inline-flex cursor-pointer"
                title="Open Private Founder Vault"
              >
                <FounderBadge label={founderBadge} size="xs" compact />
              </button>
            ) : isVip ? (
              <button
                type="button"
                onClick={() => onSelectTab('founder')}
                className="hidden sm:inline-flex cursor-pointer"
                title="Open VIP Sanctuary"
              >
                <TierBadge tier="vip" size="xs" compact />
              </button>
            ) : onOpenPublicFounder ? (
              <button
                type="button"
                onClick={onOpenPublicFounder}
                className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-amber-400/50 bg-[#120A1E] hover:bg-[#1E1030] text-amber-200 text-xs font-extrabold cursor-pointer min-h-[36px] transition"
                title="View Public Founder Profile"
              >
                <Crown className="w-3.5 h-3.5 text-amber-300" />
                <span>DRAGO</span>
              </button>
            ) : null}
            <button
              type="button"
              data-glass-surface={inActiveMatch ? undefined : 'approved'}
              data-glass-profile={inActiveMatch ? undefined : 'cta-button'}
              onClick={onQuickMatch}
              className="paper-btn inline-flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-4 py-2 bg-[#1D63B8] hover:bg-[#175197] text-[#FFFDF9] text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer min-h-[40px] sm:min-h-[42px]"
            >
              <Play className="w-3.5 h-3.5 fill-current shrink-0" />
              <span>Quick Match</span>
            </button>
          </div>
        </div>
      </header>

      {!inActiveMatch && (
        <nav
          className="mobile-nav-glass md:hidden fixed bottom-0 inset-x-0 z-40 bg-[#FFFDF9]/92 backdrop-blur-md border-t border-[#1E242B]/15 px-1 pt-1 pb-[calc(0.25rem+env(safe-area-inset-bottom))] pl-[max(0.25rem,env(safe-area-inset-left))] pr-[max(0.25rem,env(safe-area-inset-right))] flex items-center justify-around shadow-[0_-4px_16px_rgba(30,36,43,0.08)]"
          aria-label="Mobile Navigation"
        >
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                data-glass-surface="approved"
                data-glass-profile="compact-control"
                onClick={() => onSelectTab(item.id)}
                className={`flex-1 flex flex-col items-center justify-center gap-0.5 px-0.5 py-1.5 rounded-lg text-[10px] font-semibold min-h-[44px] min-w-0 whitespace-nowrap cursor-pointer ${
                  active
                    ? 'text-[#1D63B8] bg-[#DBEAFE]/65 border border-[#1D63B8]/40'
                    : 'text-[#3B4452]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.mobileLabel}</span>
              </button>
            );
          })}
        </nav>
      )}
    </>
  );
});
