import { describe, it, expect } from 'vitest';
import { FLEET, CELLS, canPlace, randomFleet, rotate, validFleet, newGame, fire, viewOf, shipCells, shipAt, accuracy, type Ship, type Board } from '../src/engine';
import { chooseShot, type Level } from '../src/bot';

function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
// one ship per row, all starting in column 0
const rows = (): Ship[] => FLEET.map((_, type) => ({ type, r: type * 2, c: 0, dir: 'h' as const }));

describe('placement', () => {
  it('rejects ships off the board or overlapping, allows touching', () => {
    const ships = rows();
    expect(canPlace(ships, { type: 0, r: 0, c: 6, dir: 'h' })).toBe(false);
    expect(canPlace(ships, { type: 0, r: 6, c: 9, dir: 'v' })).toBe(false);
    expect(canPlace(ships, { type: 0, r: 2, c: 0, dir: 'h' })).toBe(false); // on the Bastion
    expect(canPlace(ships, { type: 0, r: 1, c: 0, dir: 'h' })).toBe(true);  // touching it
  });
  it('random fleets are always legal', () => {
    const rng = seeded(1);
    for (let n = 0; n < 500; n++) expect(validFleet(randomFleet(rng))).toBe(true);
  });
  it('rotating always gives a legal fleet', () => {
    const rng = seeded(2);
    for (let n = 0; n < 200; n++) {
      const ships = randomFleet(rng);
      for (let t = 0; t < FLEET.length; t++) {
        const r = rotate(ships, t);
        if (!r) continue;
        expect(r.dir).not.toBe(ships.find(s => s.type === t)!.dir);
        expect(validFleet(ships.map(s => (s.type === t ? r : s)))).toBe(true);
      }
    }
  });
});

describe('shooting', () => {
  it('reports miss, hit and sunk, and alternates turns', () => {
    const g = newGame(rows(), rows());
    expect(fire(g, 99)!.kind).toBe('miss');
    expect(g.turn).toBe(1);
    expect(fire(g, 80)!.kind).toBe('hit'); // the Wisp, row 8
    expect(g.turn).toBe(0);
    fire(g, 98);
    const sunk = fire(g, 81)!;
    expect(sunk.kind).toBe('sunk');
    expect(FLEET[sunk.ship!.type].name).toBe('Wisp');
  });
  it('refuses repeat and off-board shots without using the turn', () => {
    const g = newGame(rows(), rows());
    fire(g, 99); fire(g, 99);
    expect(fire(g, 99)).toBeNull();
    expect(fire(g, -1)).toBeNull();
    expect(fire(g, CELLS)).toBeNull();
    expect(g.turn).toBe(0);
  });
  it('ends when the last ship sinks', () => {
    const g = newGame(rows(), rows());
    const targets = rows().flatMap(shipCells);
    const water = Array.from({ length: CELLS }, (_, i) => i).filter(i => !targets.includes(i));
    let last = null;
    targets.forEach((cell, n) => { last = fire(g, cell); if (n < targets.length - 1) fire(g, water[n]); });
    expect(last!).toMatchObject({ kind: 'sunk', won: true });
    expect(g.winner).toBe(0);
    expect(fire(g, 55)).toBeNull();
    expect(accuracy(g.boards[1])).toBe(100);
  });
  it('the view hides ships that have not been hit', () => {
    const b: Board = { ships: rows(), shots: [] };
    expect(viewOf(b).cells.every(m => m === 'unknown')).toBe(true);
    b.shots.push(0, 99, 80, 81);
    const v = viewOf(b);
    expect([v.cells[0], v.cells[99], v.cells[80], v.cells[81], v.cells[1]]).toEqual(['hit', 'miss', 'sunk', 'sunk', 'unknown']);
    expect(v.afloat).toEqual([5, 4, 3, 2]);
  });
});

function shotsToClear(level: Level, rng: () => number): number {
  const b: Board = { ships: randomFleet(rng), shots: [] };
  for (;;) {
    const v = viewOf(b);
    if (!v.afloat.length) return b.shots.length;
    const cell = chooseShot(v, level, rng);
    expect(v.cells[cell]).toBe('unknown');
    b.shots.push(cell);
  }
}

describe('bots', () => {
  it('choose from public information only: same view, same shot', () => {
    const rng = seeded(3);
    const a: Board = { ships: rows(), shots: [99, 98] };
    // a different hidden fleet with identical results so far
    let other = randomFleet(rng);
    while (other.some(s => shipCells(s).includes(99) || shipCells(s).includes(98))) other = randomFleet(rng);
    const b: Board = { ships: other, shots: [99, 98] };
    expect(shipAt(b, 99)).toBeUndefined();
    for (const level of ['easy', 'normal', 'hard'] as const) {
      expect(chooseShot(viewOf(a), level, seeded(9))).toBe(chooseShot(viewOf(b), level, seeded(9)));
    }
  });
  it('normal and hard follow up a hit next to it', () => {
    const b: Board = { ships: [{ type: 0, r: 4, c: 3, dir: 'h' }], shots: [44] };
    for (const level of ['normal', 'hard'] as const) {
      for (let s = 0; s < 20; s++) expect([34, 54, 43, 45]).toContain(chooseShot(viewOf(b), level, seeded(s)));
    }
  });
  it('each level clears a fleet in fewer shots than the one below', () => {
    const avg = (level: Level) => { const rng = seeded(4); let n = 0; for (let i = 0; i < 300; i++) n += shotsToClear(level, rng); return n / 300; };
    const easy = avg('easy'), normal = avg('normal'), hard = avg('hard');
    console.log(`average shots to clear: easy ${easy.toFixed(1)}, normal ${normal.toFixed(1)}, hard ${hard.toFixed(1)}`);
    expect(normal).toBeLessThan(easy - 10);
    expect(hard).toBeLessThan(normal - 10);
  }, 60000);
});
