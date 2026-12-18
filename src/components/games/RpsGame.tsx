import type { RoomViewState, RpsChoice, RpsViewState } from '../../../shared/types.ts';
import { soundEngine } from '../../utils/sound.ts';
import { RpsHandDrawing } from '../PaperIllustrations.tsx';

interface RpsGameProps {
  room: RoomViewState;
  state: RpsViewState;
  onAction: (type: string, data?: Record<string, unknown>) => void;
}

const MOVES: { id: RpsChoice; label: string; hint: string }[] = [
  { id: 'rock', label: 'Rock', hint: 'Crushes Scissors' },
  { id: 'paper', label: 'Paper', hint: 'Covers Rock' },
  { id: 'scissors', label: 'Scissors', hint: 'Cuts Paper' },
];

export function RpsGame({ room, state, onAction }: RpsGameProps) {
  const p1 = room.players[0];
  const p2 = room.players[1];
  const hasSubmitted = state.myChoice !== null;
  const lastRound = state.lastReveal;

  const handleChoose = (choice: RpsChoice) => {
    if (room.status !== 'playing' || hasSubmitted) return;
    soundEngine.playMovePop();
    onAction('choose', { choice });
  };

  return (
    <div className="space-y-5">
      <div className="paper-card bg-notebook-sheet p-5 sm:p-7 space-y-6">
        <div className="pl-4 flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#1E242B]/15">
          <div className="flex items-center gap-4">
            <div className="px-4 py-2 rounded-xl bg-[#DBEAFE] border-2 border-[#1D63B8] font-bold text-sm text-[#1D63B8] tabular-nums">
              {p1?.name}: {state.scores[0]}
            </div>
            <span className="font-display text-lg font-bold text-[#5B6472]">vs</span>
            <div className="px-4 py-2 rounded-xl bg-[#FCE7F3] border-2 border-[#BE123C] font-bold text-sm text-[#BE123C] tabular-nums">
              {p2?.name}: {state.scores[1]}
            </div>
          </div>

          <div className="font-display text-xl font-bold text-[#1E242B]">
            Round {state.round} · First to {state.targetWins}
          </div>
        </div>

        <div className="pl-4 space-y-4">
          <div className="text-center font-display text-2xl font-bold text-[#1E242B]">
            {room.status === 'finished'
              ? 'Match Complete!'
              : hasSubmitted
                ? `You picked ${state.myChoice?.toUpperCase()} — Waiting for Opponent...`
                : 'Pick Your Hand-Drawn Card'}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 max-w-2xl mx-auto">
            {MOVES.map((m) => {
              const disabled = room.status !== 'playing' || hasSubmitted;
              const selected = state.myChoice === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => handleChoose(m.id)}
                  className={`paper-btn p-5 flex flex-col items-center gap-2 text-center ${
                    selected
                      ? 'bg-[#DBEAFE] border-[#1D63B8]'
                      : disabled
                        ? 'bg-[#FFFDF9] opacity-50 cursor-default'
                        : 'bg-[#FFFDF9] hover:bg-[#F7F0E1] cursor-pointer'
                  }`}
                >
                  <RpsHandDrawing move={m.id} className="w-20 h-20" />
                  <div className="font-display text-2xl font-bold text-[#1E242B]">{m.label}</div>
                  <div className="text-xs text-[#5B6472]">{m.hint}</div>
                </button>
              );
            })}
          </div>
        </div>

        {lastRound && (
          <div className="ml-4 paper-card-soft p-4 flex flex-col sm:flex-row items-center justify-around gap-4 animate-paper-flip">
            <div className="flex items-center gap-3">
              <RpsHandDrawing move={lastRound.choices[0]} className="w-14 h-14" />
              <div>
                <div className="text-xs font-bold text-[#1D63B8]">{p1?.name}</div>
                <div className="font-display text-xl font-bold capitalize text-[#1E242B]">
                  {lastRound.choices[0]}
                </div>
              </div>
            </div>

            <div className="text-center">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#5B6472]">
                Round {lastRound.round}
              </div>
              <div className="font-display text-xl font-bold text-[#1E242B]">
                {lastRound.winnerSeat === null
                  ? 'Tie!'
                  : `${lastRound.winnerSeat === 0 ? p1?.name : p2?.name} Scores!`}
              </div>
            </div>

            <div className="flex items-center gap-3">
              <div className="text-right">
                <div className="text-xs font-bold text-[#BE123C]">{p2?.name}</div>
                <div className="font-display text-xl font-bold capitalize text-[#1E242B]">
                  {lastRound.choices[1]}
                </div>
              </div>
              <RpsHandDrawing move={lastRound.choices[1]} className="w-14 h-14" />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
