import { DoorOpen, Pencil, Settings, Sparkles, Volume2, VolumeX } from 'lucide-react';
import type { UserSettings } from '../../shared/types.ts';
import { soundEngine } from '../utils/sound.ts';

interface SettingsViewProps {
  settings: UserSettings;
  onChange: (next: UserSettings) => void;
  onRequestExit?: () => void;
}

export function SettingsView({ settings, onChange, onRequestExit }: SettingsViewProps) {
  const sfxVolume = settings.sfxVolume ?? 0.85;

  return (
    <div className="space-y-6 animate-paper-settle">
      <section className="paper-card p-6 sm:p-8 space-y-6">
        <div className="flex items-center gap-3 pb-4 border-b border-[#1E242B]/15">
          <Settings className="w-6 h-6 text-[#1D63B8]" />
          <div>
            <h1 className="font-display text-3xl font-bold text-[#1E242B]">Sketchbook Preferences</h1>
            <p className="text-sm text-[#4F5965]">Adjust paper sheet style, sound effects, volume levels, and motion settings.</p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Audio & Pencil Sound */}
          <div className="paper-card-soft p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-display text-xl font-bold text-[#1E242B]">
                {settings.soundEnabled ? (
                  <Volume2 className="w-5 h-5 text-[#1D63B8]" />
                ) : (
                  <VolumeX className="w-5 h-5 text-[#5B6472]" />
                )}
                <span>Sound &amp; Pencil Audio</span>
              </div>
              <button
                type="button"
                disabled={!settings.soundEnabled}
                onClick={() => soundEngine.playMatchPop()}
                className="paper-btn px-2.5 py-1 bg-[#FFFDF9]/30 hover:bg-[#FFFDF9]/50 disabled:opacity-45 text-xs font-semibold text-[#1D63B8] cursor-pointer"
              >
                Test Sound
              </button>
            </div>

            <label className="flex items-center justify-between gap-4 text-sm font-medium text-[#1E242B] cursor-pointer">
              <span>Interactive Sound Effects</span>
              <input
                type="checkbox"
                checked={settings.soundEnabled}
                onChange={(e) => {
                  const checked = e.target.checked;
                  const next = { ...settings, soundEnabled: checked };
                  soundEngine.updateSettings(next);
                  soundEngine.playToggle(checked);
                  onChange(next);
                }}
                className="w-5 h-5 accent-[#1D63B8]"
              />
            </label>

            <label className="flex items-center justify-between gap-4 text-sm font-medium text-[#1E242B] cursor-pointer">
              <span>Graphite Pencil Stroke Audio</span>
              <input
                type="checkbox"
                checked={settings.pencilSoundEnabled}
                onChange={(e) => {
                  const checked = e.target.checked;
                  const next = { ...settings, pencilSoundEnabled: checked };
                  soundEngine.updateSettings(next);
                  soundEngine.playToggle(checked);
                  onChange(next);
                }}
                className="w-5 h-5 accent-[#1D63B8]"
              />
            </label>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-semibold text-[#4F5965]">
                <span>Master Volume</span>
                <span className="tabular-nums">{Math.round(settings.soundVolume * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                aria-label="Master Volume"
                disabled={!settings.soundEnabled}
                value={Math.round(settings.soundVolume * 100)}
                onChange={(e) => {
                  const next = { ...settings, soundVolume: Number(e.target.value) / 100 };
                  soundEngine.updateSettings(next);
                  onChange(next);
                }}
                onPointerUp={() => soundEngine.playUiClick()}
                className="w-full accent-[#1D63B8] disabled:opacity-50"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-semibold text-[#4F5965]">
                <span>Sound Effects Volume</span>
                <span className="tabular-nums">{Math.round(sfxVolume * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                aria-label="Sound Effects Volume"
                disabled={!settings.soundEnabled}
                value={Math.round(sfxVolume * 100)}
                onChange={(e) => {
                  const next = { ...settings, sfxVolume: Number(e.target.value) / 100 };
                  soundEngine.updateSettings(next);
                  onChange(next);
                }}
                onPointerUp={() => soundEngine.playUiClick()}
                className="w-full accent-[#1E7F6B] disabled:opacity-50"
              />
            </div>
          </div>

          {/* Paper Sheet & Motion */}
          <div className="paper-card-soft p-5 space-y-4">
            <div className="flex items-center gap-2 font-display text-xl font-bold text-[#1E242B]">
              <Pencil className="w-5 h-5 text-[#BE123C]" />
              <span>Dots &amp; Boxes Paper Surface</span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  soundEngine.playOptionSelect();
                  onChange({ ...settings, dotsPaperTheme: 'cream' });
                }}
                className={`paper-btn p-3 text-left cursor-pointer ${
                  settings.dotsPaperTheme === 'cream'
                    ? 'bg-[#FFFDF9]/36 border-[#1D63B8]/70 shadow-[0_0_12px_rgba(29,99,184,0.14)]'
                    : 'bg-[#FFFDF9]/14 hover:bg-[#FFFDF9]/26 border-white/45 text-[#3B4452]'
                }`}
              >
                <div className="w-full h-8 rounded-md bg-[#F6EFE0] border border-[#1E242B]/30 mb-2" />
                <div className="font-display text-lg font-bold text-[#1E242B]">Cream Notebook</div>
                <div className="text-[11px] text-[#4F5965]">Warm cotton paper</div>
              </button>

              <button
                type="button"
                onClick={() => {
                  soundEngine.playOptionSelect();
                  onChange({ ...settings, dotsPaperTheme: 'obsidian' });
                }}
                className={`paper-btn p-3 text-left cursor-pointer ${
                  settings.dotsPaperTheme === 'obsidian'
                    ? 'bg-[#FFFDF9]/36 border-[#1D63B8]/70 shadow-[0_0_12px_rgba(29,99,184,0.14)]'
                    : 'bg-[#FFFDF9]/14 hover:bg-[#FFFDF9]/26 border-white/45 text-[#3B4452]'
                }`}
              >
                <div className="w-full h-8 rounded-md bg-[#2A2D34] border border-[#1E242B]/60 mb-2" />
                <div className="font-display text-lg font-bold text-[#1E242B]">Charcoal Sketchpad</div>
                <div className="text-[11px] text-[#4F5965]">Toned dark paper &amp; pastel</div>
              </button>
            </div>

            <label className="flex items-center justify-between gap-4 text-sm font-medium text-[#1E242B] pt-2 cursor-pointer">
              <span className="inline-flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#1E7F6B]" />
                <span>Gentle Paper &amp; Pencil Animations</span>
              </span>
              <input
                type="checkbox"
                checked={settings.animationsEnabled}
                onChange={(e) => {
                  const checked = e.target.checked;
                  soundEngine.playToggle(checked);
                  onChange({ ...settings, animationsEnabled: checked });
                }}
                className="w-5 h-5 accent-[#1D63B8]"
              />
            </label>
          </div>
        </div>

        {onRequestExit && (
          <div className="pt-4 border-t border-[#1E242B]/15 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-bold text-[#1E242B]">Leave Application</h2>
              <p className="text-xs text-[#4F5965]">
                Exit THE CONNECT DOTS – DEMON CASTLE safely (asks for confirmation first).
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                soundEngine.playMenuOpen();
                onRequestExit();
              }}
              className="paper-btn px-4 py-2.5 bg-[#FFFDF9]/35 hover:bg-[#FCE7F3] text-[#BE123C] text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer min-h-[44px] shrink-0"
            >
              <DoorOpen className="w-4 h-4" />
              <span>Exit App</span>
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
