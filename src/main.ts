import './style.css';
import { SIZE, CELLS, FLEET, type Ship, type Game, type Board, type Player, type ShotResult, randomFleet, rotate, canPlace, validFleet, newGame, fire, viewOf, shipCells, isSunk, shipAt, accuracy } from './engine';
import { chooseShot, type Level } from './bot';
import { shipSVG } from './ships';
import { play, unlock, getPrefs, setMusic, setSfx } from './audio-game';

type Opp = Level | 'friend';
const SAVE = 'sea-battle.save', SET = 'sea-battle.settings', STATS = 'sea-battle.stats';
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const sleep = (ms: number) => new Promise<void>(r => setTimeout(r, ms));
const LETTERS = 'ABCDEFGHIJ';
const cellName = (i: number) => `${LETTERS[i % SIZE]}${Math.floor(i / SIZE) + 1}`;
const LEVEL_NAME: Record<Level, string> = { easy: 'Easy', normal: 'Normal', hard: 'Hard' };
const BLURB: Record<Opp, string> = {
  easy: 'Fires at random and usually forgets a ship it has hit.',
  normal: 'Fires at random until it hits, then finishes that ship off.',
  hard: 'Works out where your ships can still be and aims there.',
  friend: 'Two people, one device. A cover screen hides each fleet.',
};

function load<T>(key: string): T | null {
  try { return JSON.parse(localStorage.getItem(key) || 'null') as T | null; } catch { return null; }
}
const store = (key: string, v: unknown) => { try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* private mode */ } };

const settings: { opp: Opp } = { opp: 'normal', ...load<{ opp: Opp }>(SET) };
if (!(settings.opp in BLURB)) settings.opp = 'normal';
type Stat = { w: number; l: number; best?: number };
const stats: Partial<Record<Level, Stat>> = load(STATS) ?? {};

interface Save {
  v: 1;
  opp: Opp;                      // opponent of the current game or setup
  game: Game | null;             // null while fleets are being placed
  draft: Ship[];                 // fleet being placed
  placing: Player;               // who is placing
  first: Ship[] | null;          // player 1's fleet while player 2 places
  last: { by: Player; cell: number; kind: ShotResult['kind']; type?: number } | null;
}
const fresh = (): Save => ({ v: 1, opp: settings.opp, game: null, draft: randomFleet(), placing: 0, first: null, last: null });
function restore(): Save {
  const s = load<Save>(SAVE);
  if (!s || s.v !== 1 || !(s.opp in BLURB)) return fresh();
  if (s.game ? !s.game.boards?.every(b => validFleet(b.ships)) : !validFleet(s.draft)) return fresh();
  return s;
}
let S = restore();
const save = () => store(SAVE, S);

const two = () => S.opp === 'friend';
let viewer: Player = 0;          // whose eyes the battle screen shows
let busy = false;                // a shot is animating or the bot is moving
let awaitingPass = false;
let gen = 0;                     // bumps on new game so stale bot turns stop
let selected = 0;                // ship picked on the setup screen
let cursor = 44;                 // keyboard aim

const overlayOpen = () => ['menu', 'how', 'cover'].some(id => !$(id).hidden);
const playerName = (p: Player) => (two() ? `Player ${p + 1}` : p === 0 ? 'You' : `${LEVEL_NAME[S.opp as Level]} bot`);

function banner(text: string, tone: 'hit' | 'bad' | 'plain' = 'plain') {
  const b = $('banner');
  b.textContent = text; b.dataset.tone = tone;
  b.classList.remove('show'); void b.offsetWidth; b.classList.add('show');
}

// ───────────────────────── setup screen
const placeEl = $('place');

function shipEl(s: Ship, extra = ''): string {
  const len = FLEET[s.type].len;
  const w = s.dir === 'h' ? len : 1, h = s.dir === 'v' ? len : 1;
  return `<div class="ship s${s.type} ${extra}" data-type="${s.type}" style="left:${s.c * 10}%;top:${s.r * 10}%;width:${w * 10}%;height:${h * 10}%">${shipSVG(s.type, s.dir)}</div>`;
}
const gridHTML = '<div class="grid-lines">' + '<i></i>'.repeat(CELLS) + '</div>';

function renderSetup() {
  $('setup').hidden = false; $('battle').hidden = true;
  placeEl.innerHTML = gridHTML + S.draft.map(s => shipEl(s, s.type === selected ? 'sel' : '')).join('');
  for (const el of placeEl.querySelectorAll<HTMLElement>('.ship')) {
    const t = Number(el.dataset.type);
    el.tabIndex = 0;
    el.setAttribute('role', 'button');
    el.setAttribute('aria-label', `${FLEET[t].name}, ${FLEET[t].len} squares, at ${cellName(S.draft.find(s => s.type === t)!.r * SIZE + S.draft.find(s => s.type === t)!.c)}`);
  }
  const second = S.placing === 1;
  $('opts').hidden = second;
  $('setup-lead').textContent = two()
    ? `Player ${S.placing + 1}: drag a ship to move it, tap it to turn it.`
    : 'Your fleet is ready. Drag a ship to move it, tap it to turn it.';
  $('go').textContent = two() && !second ? 'Ready: Player 2’s turn to place' : 'Battle!';
  for (const b of document.querySelectorAll<HTMLElement>('#seg-opp button')) b.setAttribute('aria-pressed', String(b.dataset.v === S.opp));
  $('blurb').textContent = BLURB[S.opp];
}

function setShip(s: Ship) { S.draft = S.draft.map(o => (o.type === s.type ? s : o)); save(); }
function turnShip(type: number) {
  const r = rotate(S.draft, type);
  if (!r) { play('illegal'); return; }
  setShip(r); play('rotate'); renderSetup();
}
const focusShip = (type: number) => placeEl.querySelector<HTMLElement>(`.ship[data-type="${type}"]`)?.focus({ preventScroll: true });

let drag: { type: number; id: number; x: number; y: number; grabR: number; grabC: number; moved: boolean; at: Ship } | null = null;
function pointCell(e: PointerEvent): [number, number] {
  const b = placeEl.getBoundingClientRect();
  return [Math.floor(((e.clientY - b.top) / b.height) * SIZE), Math.floor(((e.clientX - b.left) / b.width) * SIZE)];
}
placeEl.addEventListener('pointerdown', e => {
  if (drag) return;
  const [r, c] = pointCell(e);
  const s = S.draft.find(o => shipCells(o).includes(r * SIZE + c));
  if (!s || r < 0 || c < 0 || r >= SIZE || c >= SIZE) return;
  e.preventDefault();
  selected = s.type;
  placeEl.querySelectorAll('.ship').forEach(el => el.classList.toggle('sel', Number((el as HTMLElement).dataset.type) === selected));
  drag = { type: s.type, id: e.pointerId, x: e.clientX, y: e.clientY, grabR: r - s.r, grabC: c - s.c, moved: false, at: s };
  placeEl.setPointerCapture(e.pointerId);
});
placeEl.addEventListener('pointermove', e => {
  if (!drag || e.pointerId !== drag.id) return;
  if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 8) return;
  drag.moved = true;
  const s = S.draft.find(o => o.type === drag!.type)!;
  const len = FLEET[s.type].len;
  const [r, c] = pointCell(e);
  const clamp = (v: number, max: number) => Math.max(0, Math.min(max, v));
  drag.at = { ...s, r: clamp(r - drag.grabR, SIZE - (s.dir === 'v' ? len : 1)), c: clamp(c - drag.grabC, SIZE - (s.dir === 'h' ? len : 1)) };
  const el = placeEl.querySelector<HTMLElement>(`.ship[data-type="${s.type}"]`)!;
  el.style.left = `${drag.at.c * 10}%`; el.style.top = `${drag.at.r * 10}%`;
  el.classList.add('dragging');
  el.classList.toggle('bad', !canPlace(S.draft, drag.at));
});
function endDrag(e: PointerEvent, cancelled: boolean) {
  if (!drag || e.pointerId !== drag.id) return;
  const d = drag; drag = null;
  if (!cancelled && !d.moved) { turnShip(d.type); return; }
  if (!cancelled) {
    if (canPlace(S.draft, d.at)) { setShip(d.at); play('place'); }
    else play('illegal');
  }
  renderSetup();
}
placeEl.addEventListener('pointerup', e => endDrag(e, false));
placeEl.addEventListener('pointercancel', e => endDrag(e, true));

placeEl.addEventListener('focusin', e => {
  const el = (e.target as HTMLElement).closest<HTMLElement>('.ship');
  if (!el) return;
  selected = Number(el.dataset.type);
  placeEl.querySelectorAll('.ship').forEach(x => x.classList.toggle('sel', x === el));
});
placeEl.addEventListener('keydown', e => {
  const step = ({ ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] } as Record<string, [number, number]>)[e.key];
  if (step) {
    e.preventDefault();
    const s = S.draft.find(o => o.type === selected)!;
    // slide to the next free spot in that direction, hopping over ships in the way
    for (let k = 1; k < SIZE; k++) {
      const t = { ...s, r: s.r + step[0] * k, c: s.c + step[1] * k };
      if (canPlace(S.draft, t)) { setShip(t); play('place'); renderSetup(); focusShip(selected); return; }
    }
    play('illegal');
  } else if (e.key === 'r' || e.key === 'R' || e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    turnShip(selected); focusShip(selected);
  }
});

$('shuffle').onclick = () => { S.draft = randomFleet(); save(); play('place'); renderSetup(); };
$('turn').onclick = () => turnShip(selected);
for (const b of document.querySelectorAll<HTMLElement>('#seg-opp button')) {
  b.onclick = () => { S.opp = settings.opp = b.dataset.v as Opp; store(SET, settings); save(); play('click'); renderSetup(); };
}
$('go').onclick = () => {
  play('click');
  if (two() && S.placing === 0) {
    S.first = S.draft; S.placing = 1; S.draft = randomFleet(); selected = 0; save();
    renderSetup(); showCover();
    return;
  }
  gen++; busy = false; awaitingPass = false;
  S.game = two() ? newGame(S.first!, S.draft) : newGame(S.draft, randomFleet());
  S.last = null; S.first = null; viewer = 0; cursor = 44;
  save();
  startBattle();
  if (two()) showCover(); else banner('Fire when ready');
};

// ───────────────────────── battle screen
const targetEl = $('target'), mineEl = $('mine');

function buildBattle() {
  targetEl.innerHTML = '<div class="ships"></div><div class="cells">' +
    Array.from({ length: CELLS }, (_, i) => `<button type="button" class="cell" data-i="${i}" role="gridcell" tabindex="-1"></button>`).join('') +
    '</div><div class="sweep" aria-hidden="true"></div>';
  mineEl.innerHTML = '<div class="ships"></div><div class="cells">' + Array.from({ length: CELLS }, (_, i) => `<span class="cell" data-i="${i}"></span>`).join('') + '</div>';
}

function paint(el: HTMLElement, b: Board, showShips: 'all' | 'sunk' | 'reveal', lastCell: number | null) {
  const view = viewOf(b);
  el.querySelector('.ships')!.innerHTML = b.ships.map(s => {
    const sunk = isSunk(b, s);
    if (!sunk && showShips === 'sunk') return '';
    return shipEl(s, sunk ? 'sunk' : showShips === 'reveal' ? 'ghost' : '');
  }).join('');
  el.querySelectorAll<HTMLElement>('.cell').forEach(c => {
    const i = Number(c.dataset.i), m = view.cells[i];
    c.classList.toggle('miss', m === 'miss');
    c.classList.toggle('hit', m === 'hit');
    c.classList.toggle('sunk', m === 'sunk');
    c.classList.toggle('last', i === lastCell);
  });
}

function pips(b: Board) {
  return b.ships.slice().sort((a, c) => a.type - c.type).map(s => {
    const t = FLEET[s.type], down = isSunk(b, s);
    return `<span class="pip${down ? ' down' : ''}" title="${t.name}${down ? ' (sunk)' : ''}" aria-label="${t.name}, ${t.len} squares${down ? ', sunk' : ''}">${'<i></i>'.repeat(t.len)}</span>`;
  }).join('');
}

function statusText(): string {
  const g = S.game!;
  if (g.winner !== null) return two() ? `Player ${g.winner + 1} wins!` : g.winner === 0 ? 'Victory! Enemy fleet sunk' : 'Your fleet is gone';
  const L = S.last;
  const shot = (by: Player) => {
    if (!L || L.by !== by) return '';
    const name = L.type === undefined ? '' : FLEET[L.type].name;
    const mine = !two() && by === 1;
    if (L.kind === 'miss') return `${cellName(L.cell)}: miss`;
    if (L.kind === 'hit') return `${cellName(L.cell)}: ${mine ? 'you are hit' : 'hit!'}`;
    return mine ? `${cellName(L.cell)}: your ${name} sank` : `${cellName(L.cell)}: ${name} sunk!`;
  };
  if (awaitingPass) return shot(viewer);
  if (two()) return `Player ${viewer + 1}: take your shot`;
  if (g.turn === 1) { const mine = shot(0); return mine ? `${mine} · bot is aiming…` : 'Bot is aiming…'; }
  const theirs = shot(1);
  return theirs ? `${theirs} · your shot` : 'Tap a square to fire';
}

function renderBattle() {
  const g = S.game!;
  $('setup').hidden = true; $('battle').hidden = false;
  const me = g.boards[viewer], foe = g.boards[1 - viewer];
  const over = g.winner !== null;
  const L = S.last;
  paint(targetEl, foe, over ? 'reveal' : 'sunk', L && L.by === viewer ? L.cell : null);
  paint(mineEl, me, 'all', L && L.by !== viewer ? L.cell : null);
  $('enemy-title').textContent = two() ? `Player ${2 - viewer}’s waters` : 'Enemy waters';
  $('own-title').textContent = two() ? `Your fleet (Player ${viewer + 1})` : 'Your fleet';
  $('enemy-pips').innerHTML = pips(foe);
  $('own-pips').innerHTML = pips(me);
  $('status').textContent = statusText();
  // colour the status line when the shot it reports landed: warm if it was yours, red if it was the bot's
  const reported = L && L.kind !== 'miss' && !over ? (two() || L.by === 0 ? 'hit' : 'bad') : '';
  $('status').dataset.tone = reported;
  const myTurn = !over && !awaitingPass && g.turn === viewer;
  $('enemy-side').classList.toggle('active', myTurn);
  $('own-side').classList.toggle('active', !over && !two() && g.turn === 1);
  targetEl.classList.toggle('armed', myTurn && !busy);
  targetEl.querySelectorAll<HTMLButtonElement>('.cell').forEach(c => {
    const i = Number(c.dataset.i);
    const used = foe.shots.includes(i);
    c.setAttribute('aria-disabled', String(!myTurn || used));
    c.setAttribute('aria-label', `${cellName(i)}${used ? (shipAt(foe, i) ? ', hit' : ', miss') : ''}`);
    c.tabIndex = i === cursor ? 0 : -1;
  });
  $('pass').hidden = !awaitingPass;
  $('again').hidden = !over;
}

function startBattle() {
  buildBattle(); renderBattle();
}

function effect(board: HTMLElement, cell: number, kind: ShotResult['kind']) {
  const fx = document.createElement('div');
  fx.className = `fx ${kind}`;
  const col = cell % SIZE, row = Math.floor(cell / SIZE);
  fx.style.left = `${col * 10}%`; fx.style.top = `${row * 10}%`;
  fx.innerHTML = '<b></b><b></b>' + (kind === 'miss' ? '' : '<s></s>'.repeat(8));
  board.appendChild(fx);
  setTimeout(() => fx.remove(), 1100);
  if (kind !== 'sunk') { // a sinking gets the big banner instead
    const word = document.createElement('div');
    word.className = `pop ${kind}${row === 0 ? ' under' : ''}${col === 0 ? ' left' : col === SIZE - 1 ? ' right' : ''}`;
    word.textContent = kind === 'hit' ? 'Hit!' : 'Miss';
    word.style.left = fx.style.left; word.style.top = fx.style.top;
    word.setAttribute('aria-hidden', 'true');
    board.appendChild(word);
    setTimeout(() => word.remove(), 900);
  }
  if (kind !== 'miss') {
    board.classList.remove('shake', 'quake'); void board.offsetWidth;
    board.classList.add(kind === 'sunk' ? 'quake' : 'shake');
  }
}

function shoot(cell: number): boolean {
  const g = S.game!;
  const by = g.turn;
  const res = fire(g, cell);
  if (!res) return false;
  S.last = { by, cell, kind: res.kind, type: res.ship?.type };
  if (res.won && !two()) record(by === 0);
  save();
  const board = by === viewer ? targetEl : mineEl;
  const botShot = !two() && by === 1;
  play(res.kind);
  if (res.kind === 'sunk') {
    const name = FLEET[res.ship!.type].name;
    banner(botShot ? `Your ${name} is sunk` : `${name} sunk!`, botShot ? 'bad' : 'hit');
  }
  if (two() && !res.won) awaitingPass = true;
  renderBattle();
  effect(board, cell, res.kind);
  if (res.won) {
    const mine = two() || by === 0;
    setTimeout(() => { play(mine ? 'win' : 'lose'); banner(two() ? `Player ${by + 1} wins!` : mine ? 'You win!' : 'Defeat', mine ? 'hit' : 'bad'); }, 900);
  }
  return true;
}

function record(won: boolean) {
  const level = S.opp as Level;
  const s = (stats[level] ??= { w: 0, l: 0 });
  if (won) {
    s.w++;
    const shots = S.game!.boards[1].shots.length;
    if (!s.best || shots < s.best) s.best = shots;
  } else s.l++;
  store(STATS, stats);
}

async function botTurn() {
  const g = S.game;
  if (!g || two() || g.winner !== null || g.turn !== 1 || busy) return;
  busy = true;
  const mine = gen;
  const wait = async (ms: number) => {
    await sleep(ms);
    while (mine === gen && overlayOpen()) await sleep(120);
    return mine === gen;
  };
  renderBattle();
  // quick after an ordinary shot; longer after you sink something, so you get to see it go down
  if (!(await wait(S.last?.kind === 'sunk' ? 1300 : S.last?.kind === 'hit' ? 700 : 500))) return;
  shoot(chooseShot(viewOf(g.boards[0]), S.opp as Level));
  if (!(await wait(S.last?.kind === 'sunk' ? 800 : 200))) return;
  busy = false;
  renderBattle();
}

function humanFire(cell: number) {
  const g = S.game;
  if (!g || busy || awaitingPass || g.winner !== null || g.turn !== viewer || overlayOpen()) return;
  cursor = cell;
  if (!shoot(cell)) { play('illegal'); return; }
  void botTurn();
}

targetEl.addEventListener('click', e => {
  const c = (e.target as HTMLElement).closest<HTMLElement>('.cell');
  if (c) humanFire(Number(c.dataset.i));
});
targetEl.addEventListener('keydown', e => {
  const d = ({ ArrowUp: -SIZE, ArrowDown: SIZE, ArrowLeft: -1, ArrowRight: 1 } as Record<string, number>)[e.key];
  if (!d) return;
  e.preventDefault();
  const r = Math.floor(cursor / SIZE), c = cursor % SIZE;
  if ((d === -1 && c === 0) || (d === 1 && c === SIZE - 1) || (d === -SIZE && r === 0) || (d === SIZE && r === SIZE - 1)) return;
  cursor += d;
  targetEl.querySelectorAll<HTMLButtonElement>('.cell').forEach(x => (x.tabIndex = Number(x.dataset.i) === cursor ? 0 : -1));
  targetEl.querySelector<HTMLElement>(`.cell[data-i="${cursor}"]`)!.focus({ preventScroll: true });
});

$('pass').onclick = () => { play('click'); showCover(); };
$('again').onclick = () => { play('click'); abandon(); };

// ───────────────────────── cover screen for two players
function showCover() {
  const g = S.game;
  if (!g) {
    $('cover-title').textContent = 'Player 2, place your fleet';
    $('cover-text').textContent = 'Player 1, no peeking.';
    $('cover-go').textContent = 'I’m Player 2';
  } else {
    const p = g.turn;
    const L = S.last;
    $('cover-title').textContent = `Pass to Player ${p + 1}`;
    $('cover-text').textContent = !L ? 'Player 1 fires first.'
      : L.kind === 'miss' ? `Player ${L.by + 1} fired at ${cellName(L.cell)} and missed.`
      : L.kind === 'hit' ? `Player ${L.by + 1} hit your ship at ${cellName(L.cell)}.`
      : `Player ${L.by + 1} sank your ${FLEET[L.type!].name}.`;
    $('cover-go').textContent = `I’m Player ${p + 1}`;
  }
  $('cover').hidden = false;
  $('cover-go').focus();
}
$('cover-go').onclick = () => {
  play('click');
  $('cover').hidden = true;
  if (S.game) { viewer = S.game.turn; awaitingPass = false; cursor = 44; renderBattle(); }
};
$('cover-menu').onclick = () => openMenu();

// ───────────────────────── menu
let armed = 0;
function openMenu() {
  const lines = (['easy', 'normal', 'hard'] as const).filter(l => stats[l]).map(l => {
    const s = stats[l]!;
    return `${LEVEL_NAME[l]} ${s.w}–${s.l}${s.best ? ` (best ${s.best} shots)` : ''}`;
  });
  $('records').textContent = lines.join(' · ');
  clearTimeout(armed); armed = 0;
  $('new').textContent = 'New game';
  syncSound();
  $('menu').hidden = false;
  $('resume').focus();
}
const closeMenu = () => { $('menu').hidden = true; if (!$('cover').hidden) $('cover-go').focus(); };
/** Drop the current game and go back to placing a fleet. */
function abandon() {
  gen++; busy = false; awaitingPass = false; selected = 0; viewer = 0;
  S = fresh(); save();
  $('menu').hidden = true; $('cover').hidden = true;
  $('banner').classList.remove('show');
  renderSetup();
}
$('menu-btn').onclick = () => { play('click'); openMenu(); };
$('resume').onclick = () => { play('click'); closeMenu(); };
$('new').onclick = () => {
  const live = S.game && S.game.winner === null && S.game.boards.some(b => b.shots.length);
  if (live && !armed) {
    $('new').textContent = 'Tap again to give up this battle';
    armed = window.setTimeout(() => { armed = 0; $('new').textContent = 'New game'; }, 3000);
    return;
  }
  play('click'); abandon();
};
$('how-btn').onclick = () => { $('how').hidden = false; $('how-close').focus(); };
$('how-close').onclick = () => { $('how').hidden = true; $('how-btn').focus(); };

function syncSound() {
  const p = getPrefs(), muted = !p.music && !p.sfx;
  $('mute').textContent = muted ? '🔇' : '🔊';
  $('mute').setAttribute('aria-pressed', String(muted));
  $('mute').setAttribute('aria-label', muted ? 'Turn sound on' : 'Mute all sound');
  $('music').setAttribute('aria-pressed', String(p.music));
  $('sfx').setAttribute('aria-pressed', String(p.sfx));
}
$('mute').onclick = () => {
  const p = getPrefs(), on = !p.music && !p.sfx;
  setMusic(on); setSfx(on); unlock(); syncSound();
};
$('music').onclick = () => { setMusic(!getPrefs().music); syncSound(); };
$('sfx').onclick = () => { setSfx(!getPrefs().sfx); syncSound(); play('click'); };

document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    if (!$('how').hidden) $('how-close').click();
    else if (!$('menu').hidden) closeMenu();
    else openMenu();
  }
});
addEventListener('pointerdown', () => unlock());
addEventListener('keydown', () => unlock());

// ───────────────────────── boot: pick up where the save left off
syncSound();
if (S.game) {
  viewer = two() ? S.game.winner ?? S.game.turn : 0;
  startBattle();
  if (two() && S.game.winner === null) showCover();
  else void botTurn();
} else {
  renderSetup();
  if (two() && S.placing === 1) showCover();
}
if ('serviceWorker' in navigator && import.meta.env.PROD) addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));

(window as unknown as Record<string, unknown>).__sea = { get save() { return S; }, get busy() { return busy; } };
