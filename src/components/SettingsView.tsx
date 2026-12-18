import { useState } from 'react';
import { Check, Pencil, Server, Settings, Sparkles, Volume2 } from 'lucide-react';
import type { UserSettings } from '../../shared/types.ts';
import { getCustomServerUrl, isNativeAndroid, setCustomServerUrl } from '../utils/networkConfig.ts';

interface SettingsViewProps {
  settings: UserSettings;
  onChange: (next: UserSettings) => void;
  onServerUrlSaved?: () => void;
}

export function SettingsView({ settings, onChange, onServerUrlSaved }: SettingsViewProps) {
  const nativeAndroid = isNativeAndroid();
  const [serverInput, setServerInput] = useState(() => getCustomServerUrl());
  const [serverSaved, setServerSaved] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const handleSaveServer = (e: React.FormEvent) => {
    e.preventDefault();
    const result = setCustomServerUrl(serverInput);
    if (result.error) {
      setServerError(result.error);
      setServerSaved(false);
      return;
    }
    setServerError(null);
    setServerInput(result.url);
    setServerSaved(true);
    setTimeout(() => setServerSaved(false), 1800);
    onServerUrlSaved?.();
  };

  return (
    <div className="space-y-6 animate-paper-settle">
      <section className="paper-card p-6 sm:p-8 space-y-6">
        <div className="flex items-center gap-3 pb-4 border-b border-[#1E242B]/15">
          <Settings className="w-6 h-6 text-[#1D63B8]" />
          <div>
            <h1 className="font-display text-3xl font-bold text-[#1E242B]">Sketchbook Preferences</h1>
            <p className="text-sm text-[#4F5965]">Adjust paper sheet style, pencil audio feedback, and motion settings.</p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Audio & Pencil Sound */}
          <div className="paper-card-soft p-5 space-y-4">
            <div className="flex items-center gap-2 font-display text-xl font-bold text-[#1E242B]">
              <Volume2 className="w-5 h-5 text-[#1D63B8]" />
              <span>Sound &amp; Pencil Scratch</span>
            </div>

            <label className="flex items-center justify-between gap-4 text-sm font-medium text-[#1E242B] cursor-pointer">
              <span>Game Sound Effects</span>
              <input
                type="checkbox"
                checked={settings.soundEnabled}
                onChange={(e) => onChange({ ...settings, soundEnabled: e.target.checked })}
                className="w-5 h-5 accent-[#1D63B8]"
              />
            </label>

            <label className="flex items-center justify-between gap-4 text-sm font-medium text-[#1E242B] cursor-pointer">
              <span>Graphite Pencil Stroke Audio</span>
              <input
                type="checkbox"
                checked={settings.pencilSoundEnabled}
                onChange={(e) => onChange({ ...settings, pencilSoundEnabled: e.target.checked })}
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
                value={Math.round(settings.soundVolume * 100)}
                onChange={(e) => onChange({ ...settings, soundVolume: Number(e.target.value) / 100 })}
                className="w-full accent-[#1D63B8]"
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
                onClick={() => onChange({ ...settings, dotsPaperTheme: 'cream' })}
                className={`paper-btn p-3 text-left cursor-pointer ${
                  settings.dotsPaperTheme === 'cream'
                    ? 'bg-[#FFFDF9] border-[#1D63B8] ring-2 ring-[#1D63B8]/25'
                    : 'bg-[#FBF6EC] text-[#4F5965]'
                }`}
              >
                <div className="w-full h-8 rounded-md bg-[#F6EFE0] border border-[#1E242B]/30 mb-2" />
                <div className="font-display text-lg font-bold text-[#1E242B]">Cream Notebook</div>
                <div className="text-[11px] text-[#5B6472]">Warm cotton paper</div>
              </button>

              <button
                type="button"
                onClick={() => onChange({ ...settings, dotsPaperTheme: 'obsidian' })}
                className={`paper-btn p-3 text-left cursor-pointer ${
                  settings.dotsPaperTheme === 'obsidian'
                    ? 'bg-[#FFFDF9] border-[#1D63B8] ring-2 ring-[#1D63B8]/25'
                    : 'bg-[#FBF6EC] text-[#4F5965]'
                }`}
              >
                <div className="w-full h-8 rounded-md bg-[#2A2D34] border border-[#1E242B]/60 mb-2" />
                <div className="font-display text-lg font-bold text-[#1E242B]">Charcoal Sketchpad</div>
                <div className="text-[11px] text-[#5B6472]">Toned dark paper &amp; pastel</div>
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
                onChange={(e) => onChange({ ...settings, animationsEnabled: e.target.checked })}
                className="w-5 h-5 accent-[#1D63B8]"
              />
            </label>
          </div>
        </div>

        {nativeAndroid && (
          <form onSubmit={handleSaveServer} className="paper-card-soft p-5 space-y-3">
            <div className="flex items-center gap-2 font-display text-xl font-bold text-[#1E242B]">
              <Server className="w-5 h-5 text-[#1D63B8]" />
              <span>Multiplayer Server Connection</span>
            </div>
            <p className="text-xs text-[#4F5965]">
              Enter your deployed public HTTPS backend URL (for example from Render, Koyeb, or Fly.io) to sync rooms and matches.
            </p>
            {serverError && <p className="text-xs font-semibold text-[#BE123C]">{serverError}</p>}
            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="url"
                value={serverInput}
                onChange={(e) => setServerInput(e.target.value)}
                placeholder="https://the-connect-dots-api.onrender.com"
                className="flex-1 px-3.5 py-2.5 rounded-xl bg-[#FFFDF9] border-2 border-[#1E242B] text-sm font-mono text-[#1E242B] focus:outline-none focus:border-[#1D63B8] min-h-[44px]"
              />
              <button
                type="submit"
                className="paper-btn px-4 py-2.5 bg-[#1D63B8] hover:bg-[#175197] text-[#FFFDF9] text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer min-h-[44px]"
              >
                {serverSaved ? <Check className="w-4 h-4" /> : <Server className="w-4 h-4" />}
                <span>{serverSaved ? 'Connected' : 'Save & Reconnect'}</span>
              </button>
            </div>
          </form>
        )}
      </section>
    </div>
  );
}
