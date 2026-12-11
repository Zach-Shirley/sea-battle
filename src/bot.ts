// Computer opponents. Their only input is a View (public shot results), so they cannot peek.
import { SIZE, CELLS, type View, type Rng } from './engine';

export type Level = 'easy' | 'normal' | 'hard';

const pick = <T>(a: T[], rng: Rng) => a[Math.floor(rng() * a.length)];
const rc = (i: number): [number, number] => [Math.floor(i / SIZE), i % SIZE];
const at = (r: number, c: number) => (r >= 0 && c >= 0 && r < SIZE && c < SIZE ? r * SIZE + c : -1);
const STEPS: [number, number][] = [[-1, 0], [1, 0], [0, -1], [0, 1]];

function neighbours(view: View, i: number) {
  const [r, c] = rc(i);
  return STEPS.map(([dr, dc]) => at(r + dr, c + dc)).filter(j => j >= 0 && view.cells[j] === 'unknown');
}

/** Open cells that continue a straight run of two or more hits. */
function lineEnds(view: View, hits: number[]) {
  const out = new Set<number>();
  for (const i of hits) {
    const [r, c] = rc(i);
    for (const [dr, dc] of STEPS) {
      const back = at(r - dr, c - dc);
      if (back < 0 || view.cells[back] !== 'hit') continue;
      let k = 1;
      while (at(r + dr * k, c + dc * k) >= 0 && view.cells[at(r + dr * k, c + dc * k)] === 'hit') k++;
      const end = at(r + dr * k, c + dc * k);
      if (end >= 0 && view.cells[end] === 'unknown') out.add(end);
    }
  }
  return [...out];
}

/** How many ways the ships still afloat could cover each open cell; placements through hits count far more. */
export function density(view: View): number[] {
  const score: number[] = Array(CELLS).fill(0);
  for (const len of view.afloat) {
    for (const [dr, dc] of [[0, 1], [1, 0]]) {
      for (let r = 0; r + dr * (len - 1) < SIZE; r++) {
        for (let c = 0; c + dc * (len - 1) < SIZE; c++) {
          const cells: number[] = [];
          let hits = 0;
          for (let k = 0; k < len; k++) {
            const i = (r + dr * k) * SIZE + c + dc * k;
            const m = view.cells[i];
            if (m === 'miss' || m === 'sunk') break;
            if (m === 'hit') hits++;
            cells.push(i);
          }
          if (cells.length < len || hits === len) continue;
          const w = hits ? 40 ** hits : 1;
          for (const i of cells) if (view.cells[i] === 'unknown') score[i] += w;
        }
      }
    }
  }
  return score;
}

export function chooseShot(view: View, level: Level, rng: Rng = Math.random): number {
  const open: number[] = [], hits: number[] = [];
  view.cells.forEach((m, i) => { if (m === 'unknown') open.push(i); else if (m === 'hit') hits.push(i); });
  const near = [...new Set(hits.flatMap(i => neighbours(view, i)))];

  if (level === 'easy') {
    // fires anywhere, and only sometimes remembers to follow up a hit
    if (near.length && rng() < 0.5) return pick(near, rng);
    return pick(open, rng);
  }
  if (level === 'normal') {
    const ends = lineEnds(view, hits);
    if (ends.length) return pick(ends, rng);
    if (near.length) return pick(near, rng);
    // search on a checkerboard: every ship is at least two long
    const checker = open.filter(i => { const [r, c] = rc(i); return (r + c) % 2 === 0; });
    return pick(checker.length ? checker : open, rng);
  }
  const score = density(view);
  const top = Math.max(...open.map(i => score[i]));
  return pick(open.filter(i => score[i] === top), rng);
}
