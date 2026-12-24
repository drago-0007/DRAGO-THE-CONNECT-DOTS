import { useState } from 'react';
import {
  Check,
  DoorOpen,
  Palette,
  Pencil,
  RotateCcw,
  Settings,
  Sparkles,
  Undo2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { GameColorSettings, UserSettings } from '../../shared/types.ts';
import { soundEngine } from '../utils/sound.ts';
import {
  DEFAULT_GAME_COLORS,
  GAME_COLOR_PRESETS,
  hexToRgba,
  isDarkColor,
  loadGameColors,
  normalizeHex,
  resetGameColors,
  saveGameColors,
  type GameColorFieldKey,
} from '../utils/gameColors.ts';

interface SettingsViewProps {
  settings: UserSettings;
  onChange: (next: UserSettings) => void;
  onOpenAppearance?: () => void;
  onReplayIntro?: () => void;
  onRequestExit?: () => void;
}

interface ColorFieldMeta {
  key: GameColorFieldKey;
  label: string;
  hint: string;
}

const SECTION_XO_FIELDS: ColorFieldMeta[] = [
  { key: 'xColor', label: 'X Symbol Colour', hint: 'Stroke colour for X marks' },
  { key: 'oColor', label: 'O Symbol Colour', hint: 'Stroke colour for O marks' },
  { key: 'xGlowColor', label: 'X Glow Colour', hint: 'Subtle aura behind X marks' },
  { key: 'oGlowColor', label: 'O Glow Colour', hint: 'Subtle aura behind O marks' },
];

const SECTION_DOTS_LINE_FIELDS: ColorFieldMeta[] = [
  { key: 'normalLineColor', label: 'Normal Connection Line', hint: 'Guide & neutral connector stroke' },
  { key: 'selectedLineColor', label: 'Selected / Highlighted Line', hint: 'Active drag & last drawn pencil stroke' },
  { key: 'completedBoxOutlineColor', label: 'Completed Box Outline', hint: 'Border around claimed boxes' },
  { key: 'player1LineColor', label: 'Player 1 Coloured Pencil', hint: 'Drawn pencil line & box fill for Player 1' },
  { key: 'player2LineColor', label: 'Player 2 Coloured Pencil', hint: 'Drawn pencil line & box fill for Player 2' },
];

const SECTION_BOARD_FIELDS: ColorFieldMeta[] = [
  { key: 'dotColor', label: 'Dot Colour', hint: 'Grid dots on the Connect Dots board' },
  { key: 'boardBackgroundColor', label: 'Background Colour', hint: 'Board surface behind X/O & dots' },
  { key: 'boardBorderColor', label: 'Game Board Border', hint: 'Frame & grid divider stroke' },
  { key: 'winningColor', label: 'Winning Animation Colour', hint: 'Winning line & victory highlight' },
];

function ColorFieldRow({
  field,
  value,
  onSelect,
}: {
  field: ColorFieldMeta;
  value: string;
  onSelect: (key: GameColorFieldKey, hex: string) => void;
}) {
  const safeHex = normalizeHex(value, DEFAULT_GAME_COLORS[field.key]);
  return (
    <div className="flex items-center justify-between gap-2.5 rounded-xl border border-[#1E242B]/14 bg-[#FFFDF9]/55 px-3 py-2">
      <div className="min-w-0">
        <div className="text-xs font-bold text-[#1E242B] truncate">{field.label}</div>
        <div className="text-[10px] text-[#5B6472] truncate">{field.hint}</div>
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        <input
          type="color"
          aria-label={field.label}
          value={safeHex}
          onChange={(e) => onSelect(field.key, e.target.value.toUpperCase())}
          className="h-9 w-9 cursor-pointer rounded-lg border border-[#1E242B]/25 bg-transparent p-0.5"
        />
        <input
          type="text"
          aria-label={`${field.label} hex`}
          value={value}
          maxLength={7}
          onChange={(e) => {
            const raw = e.target.value.toUpperCase();
            onSelect(field.key, raw.startsWith('#') ? raw : `#${raw}`);
          }}
          onBlur={() => {
            onSelect(field.key, normalizeHex(value, DEFAULT_GAME_COLORS[field.key]));
          }}
          className="w-[78px] rounded-lg border border-[#1E242B]/25 bg-[#FFFDF9] px-2 py-1.5 font-mono text-[11px] font-bold text-[#1E242B] focus:border-[#1D63B8] focus:outline-none"
        />
      </div>
    </div>
  );
}

function GameColorsLivePreview({ colors }: { colors: GameColorSettings }) {
  const bg = normalizeHex(colors.boardBackgroundColor, DEFAULT_GAME_COLORS.boardBackgroundColor);
  const border = normalizeHex(colors.boardBorderColor, DEFAULT_GAME_COLORS.boardBorderColor);
  const xCol = normalizeHex(colors.xColor, DEFAULT_GAME_COLORS.xColor);
  const oCol = normalizeHex(colors.oColor, DEFAULT_GAME_COLORS.oColor);
  const xGlow = normalizeHex(colors.xGlowColor, DEFAULT_GAME_COLORS.xGlowColor);
  const oGlow = normalizeHex(colors.oGlowColor, DEFAULT_GAME_COLORS.oGlowColor);
  const winCol = normalizeHex(colors.winningColor, DEFAULT_GAME_COLORS.winningColor);
  const dotCol = normalizeHex(colors.dotColor, DEFAULT_GAME_COLORS.dotColor);
  const normalLine = normalizeHex(colors.normalLineColor, DEFAULT_GAME_COLORS.normalLineColor);
  const selectedLine = normalizeHex(colors.selectedLineColor, DEFAULT_GAME_COLORS.selectedLineColor);
  const boxOutline = normalizeHex(
    colors.completedBoxOutlineColor,
    DEFAULT_GAME_COLORS.completedBoxOutlineColor
  );
  const p1Line = normalizeHex(colors.player1LineColor, DEFAULT_GAME_COLORS.player1LineColor);
  const p2Line = normalizeHex(colors.player2LineColor, DEFAULT_GAME_COLORS.player2LineColor);
  const darkSurface = isDarkColor(bg);
  const labelInk = darkSurface ? '#E2E8F0' : '#4F5965';

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      {/* Tic-Tac-Toe X/O Live Preview */}
      <div
        className="rounded-2xl border-2 p-3 flex flex-col items-center gap-2"
        style={{
          backgroundColor: bg,
          borderColor: border,
          boxShadow: `0 6px 18px ${hexToRgba(border, 0.16)}`,
        }}
      >
        <div
          className="text-[10px] font-bold uppercase tracking-wider"
          style={{ color: labelInk }}
        >
          Tic-Tac-Toe Live Preview
        </div>
        <svg viewBox="0 0 180 180" className="w-32 h-32" fill="none" aria-label="Tic-Tac-Toe live colour preview">
          <defs>
            <filter id="preview-x-glow" x="-40%" y="-40%" width="180%" height="180%">
              <feDropShadow dx="0" dy="0" stdDeviation="3.2" floodColor={xGlow} floodOpacity="0.9" />
            </filter>
            <filter id="preview-o-glow" x="-40%" y="-40%" width="180%" height="180%">
              <feDropShadow dx="0" dy="0" stdDeviation="3.2" floodColor={oGlow} floodOpacity="0.9" />
            </filter>
          </defs>
          <path d="M60 12 V168 M120 12 V168 M12 60 H168 M12 120 H168" stroke={border} strokeWidth="2.8" strokeLinecap="round" />
          {/* Winning diagonal X */}
          <g filter="url(#preview-x-glow)" stroke={xCol} strokeWidth="4.2" strokeLinecap="round">
            <path d="M22 22 L44 44 M44 22 L22 44" />
            <path d="M80 80 L102 102 M102 80 L80 102" />
            <path d="M138 138 L160 160 M160 138 L138 160" />
          </g>
          {/* O marks */}
          <g filter="url(#preview-o-glow)" stroke={oCol} strokeWidth="4.2" fill="none">
            <circle cx="91" cy="33" r="12" />
            <circle cx="33" cy="149" r="12" />
          </g>
          {/* Winning animation strike */}
          <path d="M18 18 L164 164" stroke={winCol} strokeWidth="4.5" strokeLinecap="round" strokeOpacity="0.92" />
        </svg>
      </div>

      {/* Dots and Boxes Live Preview */}
      <div
        className="rounded-2xl border-2 p-3 flex flex-col items-center gap-2"
        style={{
          backgroundColor: bg,
          borderColor: border,
          boxShadow: `0 6px 18px ${hexToRgba(border, 0.16)}`,
        }}
      >
        <div
          className="text-[10px] font-bold uppercase tracking-wider"
          style={{ color: labelInk }}
        >
          Connect Dots Live Preview
        </div>
        <svg viewBox="0 0 180 140" className="w-40 h-32" fill="none" aria-label="Connect Dots live colour preview">
          {/* Completed Box P1 */}
          <rect
            x="30"
            y="24"
            width="60"
            height="56"
            fill={hexToRgba(p1Line, 0.2)}
            stroke={boxOutline}
            strokeWidth="2.4"
          />
          <text
            x="60"
            y="57"
            textAnchor="middle"
            fontSize="14"
            fontWeight="800"
            fill={p1Line}
          >
            P1
          </text>

          {/* Normal connector guide line */}
          <line
            x1="90"
            y1="80"
            x2="150"
            y2="80"
            stroke={normalLine}
            strokeWidth="2.2"
            strokeDasharray="5 5"
          />

          {/* Player 1 edges */}
          <g stroke={p1Line} strokeWidth="4.2" strokeLinecap="round">
            <line x1="30" y1="24" x2="90" y2="24" />
            <line x1="30" y1="24" x2="30" y2="80" />
            <line x1="30" y1="80" x2="90" y2="80" />
          </g>

          {/* Player 2 edges */}
          <g stroke={p2Line} strokeWidth="4.2" strokeLinecap="round">
            <line x1="90" y1="24" x2="150" y2="24" />
            <line x1="150" y1="24" x2="150" y2="80" />
          </g>

          {/* Selected / highlighted edge */}
          <line
            x1="90"
            y1="24"
            x2="90"
            y2="80"
            stroke={selectedLine}
            strokeWidth="5"
            strokeLinecap="round"
          />

          {/* Winning pulse line */}
          <line
            x1="30"
            y1="118"
            x2="150"
            y2="118"
            stroke={winCol}
            strokeWidth="3.8"
            strokeLinecap="round"
          />
          <text
            x="90"
            y="109"
            textAnchor="middle"
            fontSize="8.5"
            fontWeight="700"
            fill={winCol}
          >
            WIN HIGHLIGHT
          </text>

          {/* Dots */}
          {[30, 90, 150].map((cx) =>
            [24, 80].map((cy) => (
              <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="5.2" fill={dotCol} />
            ))
          )}
        </svg>
      </div>
    </div>
  );
}

export function SettingsView({ settings, onChange, onOpenAppearance, onReplayIntro, onRequestExit }: SettingsViewProps) {
  const sfxVolume = settings.sfxVolume ?? 0.85;
  const savedColors = settings.gameColors ?? loadGameColors();
  const [draftColors, setDraftColors] = useState<GameColorSettings>(() => ({ ...savedColors }));
  const [colorNotice, setColorNotice] = useState<string | null>(null);
  const [lastAudioLatencyMs, setLastAudioLatencyMs] = useState<number | null>(null);

  const auditionCue = (fn: () => void) => {
    soundEngine.unlock();
    fn();
    const last = soundEngine.getTimingStats().last;
    if (last) setLastAudioLatencyMs(last.scheduleLatencyMs);
  };

  const showNotice = (msg: string) => {
    setColorNotice(msg);
    window.setTimeout(() => {
      setColorNotice((cur) => (cur === msg ? null : cur));
    }, 2600);
  };

  const handleFieldChange = (key: GameColorFieldKey, hex: string) => {
    setDraftColors((prev) => ({ ...prev, [key]: hex }));
  };

  const handleApplyColors = () => {
    const saved = saveGameColors(draftColors);
    setDraftColors(saved);
    onChange({ ...settings, gameColors: saved });
    soundEngine.playSuccess();
    showNotice('Game colours applied across Offline, Robot, and Multiplayer modes.');
  };

  const handleResetDraft = () => {
    const current = settings.gameColors ?? loadGameColors();
    setDraftColors({ ...current });
    soundEngine.playOptionSelect();
    showNotice('Reverted unsaved edits back to your active game colours.');
  };

  const handleRestoreDefaults = () => {
    const defaults = resetGameColors();
    setDraftColors({ ...defaults });
    onChange({ ...settings, gameColors: defaults });
    soundEngine.playConfirm();
    showNotice('Restored original Classic Ink default game colours.');
  };

  return (
    <div className="space-y-6">
      <section className="paper-card p-5 sm:p-8 space-y-6">
        <div className="flex items-center gap-3 pb-4 border-b border-[#1E242B]/15">
          <Settings className="w-6 h-6 text-[#1D63B8]" />
          <div>
            <h1 className="font-display text-3xl font-bold text-[#1E242B]">Sketchbook Preferences</h1>
            <p className="text-sm text-[#4F5965]">
              Customize your game board colours, paper sheet style, audio, and motion settings.
            </p>
          </div>
        </div>

        {onOpenAppearance && (
          <div className="rounded-2xl border-2 border-[#6D28D9]/40 bg-gradient-to-r from-[#1E1B4B]/90 via-[#3B0764]/88 to-[#7F1D1D]/85 p-4 sm:p-5 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#FDE68A]">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Three-Tier Special Effects</span>
              </div>
              <h2 className="font-crest text-xl font-bold tracking-wide">
                Effects &amp; Appearance Studio
              </h2>
              <p className="text-xs text-white/80">
                Customize intro animations, metallic names, dragon avatars, frames, crowns, victory effects, themes, and tier audio.
              </p>
            </div>
            <button
              type="button"
              data-glass-surface="approved"
              data-glass-profile="cta-button"
              onClick={() => {
                soundEngine.playMenuOpen();
                onOpenAppearance();
              }}
              className="paper-btn px-4 py-2.5 bg-[#F59E0B] hover:bg-[#D97706] text-[#111827] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer min-h-[42px] shrink-0"
            >
              <Sparkles className="w-4 h-4" />
              <span>Open Effects Studio</span>
            </button>
          </div>
        )}

        {/* GAME COLOUR CUSTOMIZATION */}
        <div className="paper-card-soft p-4 sm:p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2 font-display text-2xl font-bold text-[#1E242B]">
                <Palette className="w-5 h-5 text-[#1D63B8]" />
                <span>GAME COLOUR CUSTOMIZATION</span>
              </div>
              <p className="text-xs text-[#4F5965] mt-0.5">
                Customizes actual <strong>coloured pencil connection lines</strong> (Connect Dots) and <strong>X / O symbol strokes</strong> (Tic-Tac-Toe) only — does not change the general Demon Castle page theme.
              </p>
            </div>
          </div>

          {/* Preset Palettes */}
          <div className="space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#5B6472]">
              Quick Game Presets
            </div>
            <div className="flex flex-wrap gap-2">
              {GAME_COLOR_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    soundEngine.playOptionSelect();
                    setDraftColors({ ...preset.colors });
                  }}
                  title={preset.description}
                  className="inline-flex items-center gap-2 rounded-xl border border-[#1E242B]/20 bg-[#FFFDF9]/75 hover:bg-[#FFFDF9] px-3 py-1.5 text-xs font-bold text-[#1E242B] cursor-pointer transition min-h-[36px]"
                >
                  <span className="inline-flex items-center -space-x-1">
                    <span
                      className="w-3.5 h-3.5 rounded-full border border-white/80"
                      style={{ backgroundColor: preset.colors.xColor }}
                    />
                    <span
                      className="w-3.5 h-3.5 rounded-full border border-white/80"
                      style={{ backgroundColor: preset.colors.oColor }}
                    />
                    <span
                      className="w-3.5 h-3.5 rounded-full border border-[#1E242B]/30"
                      style={{ backgroundColor: preset.colors.boardBackgroundColor }}
                    />
                  </span>
                  <span>{preset.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Live Game Board Previews */}
          <GameColorsLivePreview colors={draftColors} />

          {/* Section A: X and O colours */}
          <div className="space-y-2.5">
            <h2 className="font-display text-lg font-bold text-[#1E242B]">
              A. X and O Colours (Tic-Tac-Toe)
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {SECTION_XO_FIELDS.map((field) => (
                <ColorFieldRow
                  key={field.key}
                  field={field}
                  value={draftColors[field.key]}
                  onSelect={handleFieldChange}
                />
              ))}
            </div>
          </div>

          {/* Section B: Connect Dots line colours */}
          <div className="space-y-2.5">
            <h2 className="font-display text-lg font-bold text-[#1E242B]">
              B. Connect Dots Line Colours
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {SECTION_DOTS_LINE_FIELDS.map((field) => (
                <ColorFieldRow
                  key={field.key}
                  field={field}
                  value={draftColors[field.key]}
                  onSelect={handleFieldChange}
                />
              ))}
            </div>
          </div>

          {/* Section C: Additional game colours */}
          <div className="space-y-2.5">
            <h2 className="font-display text-lg font-bold text-[#1E242B]">
              C. Additional Game Colours
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {SECTION_BOARD_FIELDS.map((field) => (
                <ColorFieldRow
                  key={field.key}
                  field={field}
                  value={draftColors[field.key]}
                  onSelect={handleFieldChange}
                />
              ))}
            </div>
          </div>

          {/* Action Buttons: Apply, Reset, Default */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#1E242B]/12">
            {colorNotice ? (
              <span className="text-xs font-semibold text-[#1E7F6B]">{colorNotice}</span>
            ) : (
              <span className="text-xs text-[#5B6472]">
                Saved in localStorage and applied immediately across Offline, Robot, and Multiplayer modes.
              </span>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-glass-surface="approved"
                data-glass-profile="modal-button"
                onClick={handleResetDraft}
                className="paper-btn px-3.5 py-2 bg-[#FFFDF9]/55 hover:bg-[#FFFDF9] text-[#1E242B] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer min-h-[42px]"
              >
                <Undo2 className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
              <button
                type="button"
                data-glass-surface="approved"
                data-glass-profile="modal-button"
                onClick={handleRestoreDefaults}
                className="paper-btn px-3.5 py-2 bg-[#FEF3C7]/85 hover:bg-[#FDE68A] text-[#92400E] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer min-h-[42px]"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Default</span>
              </button>
              <button
                type="button"
                data-glass-surface="approved"
                data-glass-profile="cta-button"
                onClick={handleApplyColors}
                className="paper-btn px-4 py-2 bg-[#1D63B8] hover:bg-[#175197] text-[#FFFDF9] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer min-h-[42px]"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Apply</span>
              </button>
            </div>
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
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    const checked = !settings.soundEnabled;
                    const next = { ...settings, soundEnabled: checked };
                    soundEngine.updateSettings(next);
                    if (checked) soundEngine.playToggle(true);
                    onChange(next);
                  }}
                  className={`paper-btn px-2.5 py-1 text-xs font-bold cursor-pointer ${
                    settings.soundEnabled
                      ? 'bg-[#FCE7F3] text-[#BE123C]'
                      : 'bg-[#ECFDF5] text-[#1E7F6B]'
                  }`}
                >
                  {settings.soundEnabled ? 'Mute' : 'Unmute'}
                </button>
                <button
                  type="button"
                  disabled={!settings.soundEnabled}
                  onClick={() => auditionCue(() => soundEngine.playMatchPop())}
                  className="paper-btn px-2.5 py-1 bg-[#FFFDF9]/30 hover:bg-[#FFFDF9]/50 disabled:opacity-45 text-xs font-semibold text-[#1D63B8] cursor-pointer"
                >
                  Test Sound
                </button>
              </div>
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
                onPointerUp={() => auditionCue(() => soundEngine.playUiClick())}
                className="w-full accent-[#1E7F6B] disabled:opacity-50"
              />
            </div>

            <div className="pt-2 border-t border-[#1E242B]/12 space-y-3">
              <label className="flex items-center justify-between gap-4 text-sm font-medium text-[#1E242B] cursor-pointer">
                <span>Fantasy Background Music</span>
                <input
                  type="checkbox"
                  checked={Boolean(settings.musicEnabled)}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    const next = { ...settings, musicEnabled: checked };
                    soundEngine.unlock();
                    soundEngine.updateSettings(next);
                    soundEngine.playToggle(checked);
                    onChange(next);
                  }}
                  className="w-5 h-5 accent-[#BE123C]"
                />
              </label>

              <label className="flex items-center justify-between gap-4 text-sm font-medium text-[#1E242B] cursor-pointer">
                <span>Forest, Wind &amp; Night Ambience</span>
                <input
                  type="checkbox"
                  checked={Boolean(settings.ambienceEnabled)}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    const next = { ...settings, ambienceEnabled: checked };
                    soundEngine.unlock();
                    soundEngine.updateSettings(next);
                    soundEngine.playToggle(checked);
                    onChange(next);
                  }}
                  className="w-5 h-5 accent-[#1E7F6B]"
                />
              </label>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-semibold text-[#4F5965]">
                  <span>Music &amp; Ambience Volume</span>
                  <span className="tabular-nums">{Math.round((settings.musicVolume ?? 0.35) * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  aria-label="Music Volume"
                  disabled={!settings.soundEnabled || (!settings.musicEnabled && !settings.ambienceEnabled)}
                  value={Math.round((settings.musicVolume ?? 0.35) * 100)}
                  onChange={(e) => {
                    const next = { ...settings, musicVolume: Number(e.target.value) / 100 };
                    soundEngine.updateSettings(next);
                    onChange(next);
                  }}
                  className="w-full accent-[#BE123C] disabled:opacity-50"
                />
              </div>

              <div className="flex flex-wrap gap-1.5 pt-1">
                <button
                  type="button"
                  disabled={!settings.soundEnabled}
                  onClick={() => auditionCue(() => soundEngine.playGlassCrack())}
                  className="paper-btn px-2.5 py-1 bg-[#FFFDF9]/55 hover:bg-[#FFFDF9] disabled:opacity-45 text-[11px] font-bold text-[#0F766E] cursor-pointer"
                >
                  Glass Crack
                </button>
                <button
                  type="button"
                  disabled={!settings.soundEnabled}
                  onClick={() => auditionCue(() => soundEngine.playTurnChange())}
                  className="paper-btn px-2.5 py-1 bg-[#FFFDF9]/55 hover:bg-[#FFFDF9] disabled:opacity-45 text-[11px] font-bold text-[#1D63B8] cursor-pointer"
                >
                  Turn
                </button>
                <button
                  type="button"
                  disabled={!settings.soundEnabled}
                  onClick={() => auditionCue(() => soundEngine.playPlayerConnect())}
                  className="paper-btn px-2.5 py-1 bg-[#FFFDF9]/55 hover:bg-[#FFFDF9] disabled:opacity-45 text-[11px] font-bold text-[#1E7F6B] cursor-pointer"
                >
                  Connect
                </button>
                <button
                  type="button"
                  disabled={!settings.soundEnabled}
                  onClick={() => auditionCue(() => soundEngine.playNotification())}
                  className="paper-btn px-2.5 py-1 bg-[#FFFDF9]/55 hover:bg-[#FFFDF9] disabled:opacity-45 text-[11px] font-bold text-[#6D28D9] cursor-pointer"
                >
                  Notify
                </button>
                <button
                  type="button"
                  disabled={!settings.soundEnabled}
                  onClick={() => auditionCue(() => soundEngine.playVictory())}
                  className="paper-btn px-2.5 py-1 bg-[#FFFDF9]/55 hover:bg-[#FFFDF9] disabled:opacity-45 text-[11px] font-bold text-[#B45309] cursor-pointer"
                >
                  Victory
                </button>
                <button
                  type="button"
                  disabled={!settings.soundEnabled}
                  onClick={() => auditionCue(() => soundEngine.playLose())}
                  className="paper-btn px-2.5 py-1 bg-[#FFFDF9]/55 hover:bg-[#FFFDF9] disabled:opacity-45 text-[11px] font-bold text-[#BE123C] cursor-pointer"
                >
                  Defeat
                </button>
                <button
                  type="button"
                  disabled={!settings.soundEnabled}
                  onClick={() => auditionCue(() => soundEngine.playMagicSpell())}
                  className="paper-btn px-2.5 py-1 bg-[#FFFDF9]/50 hover:bg-[#FFFDF9] disabled:opacity-45 text-[11px] font-bold text-[#7C3AED] cursor-pointer"
                >
                  Magic Chime
                </button>
                <button
                  type="button"
                  disabled={!settings.soundEnabled}
                  onClick={() => auditionCue(() => soundEngine.playDragonWing())}
                  className="paper-btn px-2.5 py-1 bg-[#FFFDF9]/50 hover:bg-[#FFFDF9] disabled:opacity-45 text-[11px] font-bold text-[#BE123C] cursor-pointer"
                >
                  Dragon Wing
                </button>
              </div>
              {lastAudioLatencyMs !== null && (
                <div className="text-[10px] font-mono text-[#5B6472]">
                  Last audio schedule delay: {lastAudioLatencyMs.toFixed(2)} ms · Buffers preloaded: {soundEngine.getPrewarmedBufferCount()}
                </div>
              )}
            </div>
          </div>

          {/* Paper Sheet, Graphics Quality & Sky Mood */}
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
                    ? 'bg-[#FFFDF9]/36 border-[#1D63B8] shadow-[0_0_12px_rgba(29,99,184,0.16)]'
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
                    ? 'bg-[#FFFDF9]/36 border-[#1D63B8] shadow-[0_0_12px_rgba(29,99,184,0.16)]'
                    : 'bg-[#FFFDF9]/14 hover:bg-[#FFFDF9]/26 border-white/45 text-[#3B4452]'
                }`}
              >
                <div className="w-full h-8 rounded-md bg-[#2A2D34] border border-[#1E242B]/60 mb-2" />
                <div className="font-display text-lg font-bold text-[#1E242B]">Charcoal Sketchpad</div>
                <div className="text-[11px] text-[#4F5965]">Toned dark paper &amp; pastel</div>
              </button>
            </div>

            <div className="space-y-2 pt-2 border-t border-[#1E242B]/12">
              <div className="text-xs font-bold uppercase tracking-wider text-[#5B6472]">
                Graphics Quality (Battery &amp; Mobile Performance)
              </div>
              <div className="grid grid-cols-3 gap-2">
                {(['low', 'medium', 'high'] as const).map((tier) => {
                  const active = (settings.graphicsQuality ?? 'medium') === tier;
                  return (
                    <button
                      key={tier}
                      type="button"
                      onClick={() => {
                        soundEngine.playOptionSelect();
                        onChange({ ...settings, graphicsQuality: tier });
                      }}
                      className={`paper-btn py-2 px-2 text-xs font-bold capitalize cursor-pointer min-h-[38px] ${
                        active
                          ? 'bg-[#1D63B8] text-[#FFFDF9]'
                          : 'bg-[#FFFDF9]/55 text-[#1E242B] hover:bg-[#FFFDF9]'
                      }`}
                    >
                      {tier}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider text-[#5B6472]">
                Fantasy Sky Mood
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(['auto', 'dawn', 'day', 'sunset', 'moonlight'] as const).map((mood) => {
                  const active = (settings.skyTheme ?? 'auto') === mood;
                  return (
                    <button
                      key={mood}
                      type="button"
                      onClick={() => {
                        soundEngine.playOptionSelect();
                        onChange({ ...settings, skyTheme: mood });
                      }}
                      className={`paper-btn px-2.5 py-1.5 text-[11px] font-bold capitalize cursor-pointer ${
                        active
                          ? 'bg-[#BE123C] text-[#FFFDF9]'
                          : 'bg-[#FFFDF9]/55 text-[#1E242B] hover:bg-[#FFFDF9]'
                      }`}
                    >
                      {mood}
                    </button>
                  );
                })}
              </div>
            </div>

            <label className="flex items-center justify-between gap-4 text-sm font-medium text-[#1E242B] pt-2 cursor-pointer">
              <span className="inline-flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#1E7F6B]" />
                <span>Fantasy Particles &amp; Paper Animations</span>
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

            <label className="flex items-center justify-between gap-4 text-sm font-medium text-[#1E242B] pt-1 cursor-pointer">
              <span className="flex flex-col">
                <span className="inline-flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#D97706]" />
                  <span>Founder Special Effects</span>
                </span>
                <span className="text-[11px] font-normal text-[#5B6472]">
                  Obsidian black &amp; crimson dragon card and ink aura shown only for the verified Founder account.
                </span>
              </span>
              <input
                type="checkbox"
                checked={settings.founderEffectsEnabled !== false}
                onChange={(e) => {
                  const checked = e.target.checked;
                  soundEngine.playToggle(checked);
                  onChange({ ...settings, founderEffectsEnabled: checked });
                }}
                className="w-5 h-5 accent-[#DC2626] shrink-0"
              />
            </label>

            <div className="pt-2 border-t border-[#1E242B]/12 space-y-2.5">
              <label className="flex items-center justify-between gap-4 text-sm font-medium text-[#1E242B] cursor-pointer">
                <span className="flex flex-col">
                  <span>Show Opening Reveal on Launch</span>
                  <span className="text-[11px] font-normal text-[#5B6472]">
                    Plays the brief 4.8s DRAGO reveal with static dragon outline once per session.
                  </span>
                </span>
                <input
                  type="checkbox"
                  checked={settings.introEnabled !== false}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    soundEngine.playToggle(checked);
                    onChange({ ...settings, introEnabled: checked });
                  }}
                  className="w-5 h-5 accent-[#BE123C] shrink-0"
                />
              </label>

              {onReplayIntro && (
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.unlock();
                    soundEngine.playMenuOpen();
                    onReplayIntro();
                  }}
                  className="paper-btn w-full py-2 px-3 bg-gradient-to-r from-[#1A0A22] to-[#4C0519] hover:brightness-115 text-[#FDE68A] text-xs font-extrabold cursor-pointer min-h-[40px]"
                >
                  Replay Cinematic Intro
                </button>
              )}
            </div>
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
