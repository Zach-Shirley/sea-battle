// Rules for Sea Battle: pure functions, no DOM.
export const SIZE = 10;
export const CELLS = SIZE * SIZE;

export interface ShipType { id: string; name: string; len: number }
export const FLEET: readonly ShipType[] = [
  { id: 'leviathan', name: 'Leviathan', len: 5 },
  { id: 'bastion', name: 'Bastion', len: 4 },
  { id: 'corsair', name: 'Corsair', len: 3 },
  { id: 'manta', name: 'Manta', len: 2 },
  { id: 'wisp', name: 'Wisp', len: 2 },
];

export type Dir = 'h' | 'v';
/** `type` indexes FLEET; r/c is the top-left cell. */
export interface Ship { type: number; r: number; c: number; dir: Dir }
export interface Board { ships: Ship[]; shots: number[] }
export type Player = 0 | 1;
export interface Game { boards: [Board, Board]; turn: Player; winner: Player | null }
export type Rng = () => number;

export const shipCells = (s: Ship): number[] =>
  Array.from({ length: FLEET[s.type].len }, (_, i) =>
    (s.r + (s.dir === 'v' ? i : 0)) * SIZE + s.c + (s.dir === 'h' ? i : 0));

export function inBounds(s: Ship) {
  const len = FLEET[s.type].len;
  return s.r >= 0 && s.c >= 0 && s.r + (s.dir === 'v' ? len : 1) <= SIZE && s.c + (s.dir === 'h' ? len : 1) <= SIZE;
}

/** In bounds and not overlapping any other ship. Ships may touch. */
export function canPlace(ships: Ship[], s: Ship): boolean {
  if (!inBounds(s)) return false;
  const taken = new Set(ships.filter(o => o.type !== s.type).flatMap(shipCells));
  return shipCells(s).every(i => !taken.has(i));
}

export function randomFleet(rng: Rng = Math.random): Ship[] {
  const ships: Ship[] = [];
  for (let type = 0; type < FLEET.length; type++) {
    for (;;) {
      const s: Ship = { type, r: Math.floor(rng() * SIZE), c: Math.floor(rng() * SIZE), dir: rng() < 0.5 ? 'h' : 'v' };
      if (canPlace(ships, s)) { ships.push(s); break; }
    }
  }
  return ships;
}

/** Turn a ship about its first cell; if that does not fit, use the closest spot that does. */
export function rotate(ships: Ship[], type: number): Ship | null {
  const s = ships.find(o => o.type === type);
  if (!s) return null;
  const dir: Dir = s.dir === 'h' ? 'v' : 'h';
  const mid = Math.floor((FLEET[type].len - 1) / 2);
  // preferred pivot: the middle of the ship
  const wantR = dir === 'v' ? s.r - mid : s.r + mid;
  const wantC = dir === 'v' ? s.c + mid : s.c - mid;
  let best: Ship | null = null, bd = Infinity;
  for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) {
    const t: Ship = { type, r, c, dir };
    const d = (r - wantR) ** 2 + (c - wantC) ** 2;
    if (d < bd && canPlace(ships, t)) { best = t; bd = d; }
  }
  return best;
}

export const validFleet = (ships: Ship[]) =>
  ships.length === FLEET.length && FLEET.every((_, t) => ships.filter(s => s.type === t).length === 1) && ships.every(s => canPlace(ships, s));

export function newGame(a: Ship[], b: Ship[]): Game {
  return { boards: [{ ships: a, shots: [] }, { ships: b, shots: [] }], turn: 0, winner: null };
}

export const shipAt = (b: Board, cell: number) => b.ships.find(s => shipCells(s).includes(cell));
export function isSunk(b: Board, s: Ship) { const shot = new Set(b.shots); return shipCells(s).every(i => shot.has(i)); }
export const shipsLeft = (b: Board) => b.ships.filter(s => !isSunk(b, s));

export interface ShotResult { kind: 'miss' | 'hit' | 'sunk'; ship?: Ship; won: boolean }

/** The player to move fires at the other board. Returns null if the shot is not legal. */
export function fire(g: Game, cell: number): ShotResult | null {
  if (g.winner !== null || !Number.isInteger(cell) || cell < 0 || cell >= CELLS) return null;
  const target = g.boards[1 - g.turn];
  if (target.shots.includes(cell)) return null;
  target.shots.push(cell);
  const ship = shipAt(target, cell);
  let res: ShotResult = { kind: 'miss', won: false };
  if (ship) {
    const sunk = isSunk(target, ship);
    res = { kind: sunk ? 'sunk' : 'hit', ship, won: sunk && shipsLeft(target).length === 0 };
  }
  if (res.won) g.winner = g.turn;
  else g.turn = (1 - g.turn) as Player;
  return res;
}

export type Mark = 'unknown' | 'miss' | 'hit' | 'sunk';
/** Everything the shooter is allowed to know about a board. Bots only ever receive this. */
export interface View { cells: Mark[]; afloat: number[] }

export function viewOf(b: Board): View {
  const cells: Mark[] = Array(CELLS).fill('unknown');
  for (const i of b.shots) cells[i] = shipAt(b, i) ? 'hit' : 'miss';
  const afloat: number[] = [];
  for (const s of b.ships) {
    if (isSunk(b, s)) for (const i of shipCells(s)) cells[i] = 'sunk';
    else afloat.push(FLEET[s.type].len);
  }
  return { cells, afloat };
}

export function accuracy(b: Board): number {
  if (!b.shots.length) return 0;
  return Math.round((100 * b.shots.filter(i => shipAt(b, i)).length) / b.shots.length);
}
