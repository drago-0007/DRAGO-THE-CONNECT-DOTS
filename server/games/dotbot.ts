import type { DotBotDifficulty, DotBotMood } from '../../shared/types.ts';
import {
  countBoxSides,
  getAdjacentBoxes,
  getBoxEdges,
  type DotsAndBoxesState,
} from './dotsandboxes.ts';

interface EdgeCandidate {
  type: 'h' | 'v';
  index: number;
}

function listAvailableEdges(state: DotsAndBoxesState): EdgeCandidate[] {
  const edges: EdgeCandidate[] = [];
  for (let i = 0; i < state.hEdges.length; i++) {
    if (state.hEdges[i] === null) edges.push({ type: 'h', index: i });
  }
  for (let i = 0; i < state.vEdges.length; i++) {
    if (state.vEdges[i] === null) edges.push({ type: 'v', index: i });
  }
  return edges;
}

function boxesCompletedByEdge(state: DotsAndBoxesState, edge: EdgeCandidate): number {
  const adj = getAdjacentBoxes(state.cols, state.rows, edge.type, edge.index);
  let completed = 0;
  for (const b of adj) {
    if (countBoxSides(state.hEdges, state.vEdges, state.cols, b.br, b.bc) === 3) {
      completed++;
    }
  }
  return completed;
}

function boxesOpenedForOpponent(state: DotsAndBoxesState, edge: EdgeCandidate): boolean {
  const adj = getAdjacentBoxes(state.cols, state.rows, edge.type, edge.index);
  for (const b of adj) {
    if (countBoxSides(state.hEdges, state.vEdges, state.cols, b.br, b.bc) === 2) {
      return true;
    }
  }
  return false;
}

// Simulate how many boxes an opponent can greedily claim in a chain after playing a sacrifice edge
function simulateChainPenalty(state: DotsAndBoxesState, edge: EdgeCandidate): number {
  const h = state.hEdges.slice();
  const v = state.vEdges.slice();
  if (edge.type === 'h') h[edge.index] = 1;
  else v[edge.index] = 1;

  const { cols, rows } = state;
  const queue: Array<{ br: number; bc: number }> = getAdjacentBoxes(
    cols,
    rows,
    edge.type,
    edge.index
  );
  let head = 0;
  let captured = 0;

  while (head < queue.length) {
    const { br, bc } = queue[head++];
    if (countBoxSides(h, v, cols, br, bc) !== 3) continue;

    const be = getBoxEdges(cols, br, bc);
    let closedType: 'h' | 'v';
    let closedIndex: number;
    if (h[be.top] === null) {
      closedType = 'h';
      closedIndex = be.top;
      h[closedIndex] = 0;
    } else if (h[be.bottom] === null) {
      closedType = 'h';
      closedIndex = be.bottom;
      h[closedIndex] = 0;
    } else if (v[be.left] === null) {
      closedType = 'v';
      closedIndex = be.left;
      v[closedIndex] = 0;
    } else if (v[be.right] === null) {
      closedType = 'v';
      closedIndex = be.right;
      v[closedIndex] = 0;
    } else {
      continue;
    }

    captured += 1;
    const neighbors = getAdjacentBoxes(cols, rows, closedType, closedIndex);
    for (let i = 0; i < neighbors.length; i += 1) {
      const nb = neighbors[i];
      if (nb.br !== br || nb.bc !== bc) {
        queue.push(nb);
      }
    }
  }

  return captured;
}

// Check if a 3-sided box leads into a chain of length >= 3 and whether double-dealing is advantageous
function findDoubleCrossSacrifice(
  state: DotsAndBoxesState,
  completingEdge: EdgeCandidate
): EdgeCandidate | null {
  // Only consider double-crossing if there are NO safe edges left on the board
  const available = listAvailableEdges(state);
  const safeEdges = available.filter(
    (e) => boxesCompletedByEdge(state, e) === 0 && !boxesOpenedForOpponent(state, e)
  );
  if (safeEdges.length > 0) return null;

  // Check if playing completingEdge leaves exactly 1 more box in this chain (chain of 2 remaining)
  // If we instead play the OTHER open edge of the next box in the chain, opponent gets 2 boxes but WE keep control!
  const h = [...state.hEdges];
  const v = [...state.vEdges];
  if (completingEdge.type === 'h') h[completingEdge.index] = 1;
  else v[completingEdge.index] = 1;

  // Find remaining 3-sided boxes after completing this one
  const boxCols = state.cols - 1;
  const boxRows = state.rows - 1;
  const nextThreeSided: Array<{ br: number; bc: number; openEdge: EdgeCandidate }> = [];

  for (let br = 0; br < boxRows; br++) {
    for (let bc = 0; bc < boxCols; bc++) {
      if (countBoxSides(h, v, state.cols, br, bc) === 3) {
        const be = getBoxEdges(state.cols, br, bc);
        let openEdge: EdgeCandidate | null = null;
        if (h[be.top] === null) openEdge = { type: 'h', index: be.top };
        else if (h[be.bottom] === null) openEdge = { type: 'h', index: be.bottom };
        else if (v[be.left] === null) openEdge = { type: 'v', index: be.left };
        else if (v[be.right] === null) openEdge = { type: 'v', index: be.right };
        if (openEdge) nextThreeSided.push({ br, bc, openEdge });
      }
    }
  }

  // Classic double-deal: exactly one 3-sided box remains in current chain, and it opens into a 2-box end
  if (nextThreeSided.length === 1) {
    const chainBox = nextThreeSided[0];
    const penalty = simulateChainPenalty(
      { ...state, hEdges: h, vEdges: v },
      chainBox.openEdge
    );
    // If taking that box would yield only 1 more box (total 2 left in chain),
    // check if giving up those 2 boxes forces opponent to open a bigger chain elsewhere
    if (penalty === 1) {
      // Find the other open edge of the adjacent box (the 2nd box of the tail)
      const adj = getAdjacentBoxes(
        state.cols,
        state.rows,
        chainBox.openEdge.type,
        chainBox.openEdge.index
      );
      for (const ab of adj) {
        if (ab.br === chainBox.br && ab.bc === chainBox.bc) continue;
        if (countBoxSides(h, v, state.cols, ab.br, ab.bc) === 2) {
          const be = getBoxEdges(state.cols, ab.br, ab.bc);
          const candidates: EdgeCandidate[] = [];
          if (h[be.top] === null) candidates.push({ type: 'h', index: be.top });
          if (h[be.bottom] === null) candidates.push({ type: 'h', index: be.bottom });
          if (v[be.left] === null) candidates.push({ type: 'v', index: be.left });
          if (v[be.right] === null) candidates.push({ type: 'v', index: be.right });
          const sacrifice = candidates.find(
            (c) => c.type !== chainBox.openEdge.type || c.index !== chainBox.openEdge.index
          );
          if (sacrifice) {
            // Only do double-cross if there are still remaining edges elsewhere
            if (available.length > 4) {
              return sacrifice;
            }
          }
        }
      }
    }
  }

  return null;
}

export function pickDotBotMove(
  state: DotsAndBoxesState,
  difficulty: DotBotDifficulty = 'normal'
): { edge: EdgeCandidate; mood: DotBotMood; message: string } | null {
  const available = listAvailableEdges(state);
  if (available.length === 0) return null;

  const completing = available.filter((e) => boxesCompletedByEdge(state, e) > 0);
  const safe = available.filter(
    (e) => boxesCompletedByEdge(state, e) === 0 && !boxesOpenedForOpponent(state, e)
  );

  // EASY: Sometimes misses boxes or picks randomly
  if (difficulty === 'easy') {
    if (completing.length > 0 && Math.random() < 0.65) {
      const pick = completing[Math.floor(Math.random() * completing.length)];
      return {
        edge: pick,
        mood: 'happy',
        message: 'Yay! I found a box to shade in!',
      };
    }
    const pick = available[Math.floor(Math.random() * available.length)];
    return {
      edge: pick,
      mood: 'idle',
      message: 'Let me try sketching right here...',
    };
  }

  // NORMAL: Always completes boxes, prefers safe edges, random sacrifice
  if (difficulty === 'normal') {
    if (completing.length > 0) {
      let best = completing[0];
      let count = boxesCompletedByEdge(state, best);
      for (let i = 1; i < completing.length; i += 1) {
        const c = boxesCompletedByEdge(state, completing[i]);
        if (c > count) {
          count = c;
          best = completing[i];
        }
      }
      return {
        edge: best,
        mood: count >= 2 ? 'smug' : 'happy',
        message: count >= 2 ? 'Double box capture!' : 'Snapping up that box!',
      };
    }
    if (safe.length > 0) {
      const pick = safe[Math.floor(Math.random() * safe.length)];
      return {
        edge: pick,
        mood: 'focused',
        message: 'Keeping the board tight and safe.',
      };
    }
    const pick = available[Math.floor(Math.random() * available.length)];
    return {
      edge: pick,
      mood: 'surprised',
      message: 'No safe lines left—your turn to feast!',
    };
  }

  // HARD & EXPERT: Chain evaluation + Expert double-cross
  if (completing.length > 0) {
    let best = completing[0];
    let count = boxesCompletedByEdge(state, best);
    for (let i = 1; i < completing.length; i += 1) {
      const c = boxesCompletedByEdge(state, completing[i]);
      if (c > count) {
        count = c;
        best = completing[i];
      }
    }

    if (difficulty === 'expert') {
      const doubleCross = findDoubleCrossSacrifice(state, best);
      if (doubleCross) {
        return {
          edge: doubleCross,
          mood: 'smug',
          message: 'Double-cross! Take two—I want control of the next chain.',
        };
      }
    }

    return {
      edge: best,
      mood: count >= 2 ? 'smug' : 'happy',
      message:
        count >= 2
          ? 'Two boxes in a single stroke!'
          : 'Claiming the box and keeping momentum.',
    };
  }

  if (safe.length > 0) {
    // Prefer central or symmetric safe edges slightly on Hard/Expert
    const pick = safe[Math.floor(Math.random() * safe.length)];
    return {
      edge: pick,
      mood: 'focused',
      message:
        difficulty === 'expert'
          ? 'Calculating chain parity... safe line placed.'
          : 'Playing a safe neutral edge.',
    };
  }

  // Forced sacrifice: choose the edge with minimal chain penalty!
  let minPenalty = Infinity;
  let bestSacrifice = available[0];

  // For huge 200-dot grids, sample up to 60 candidates if many remain, though usually few remain when safe=[]
  const pool = available.length > 60 ? available.slice(0, 60) : available;
  for (const cand of pool) {
    const penalty = simulateChainPenalty(state, cand);
    if (penalty < minPenalty) {
      minPenalty = penalty;
      bestSacrifice = cand;
    }
  }

  return {
    edge: bestSacrifice,
    mood: minPenalty <= 2 ? 'focused' : 'surprised',
    message:
      minPenalty <= 2
        ? `Minimal handout: only giving away ${minPenalty} ${minPenalty === 1 ? 'box' : 'boxes'}.`
        : 'Forced into a long chain sacrifice—make it count!',
  };
}
