// Original top-down ship art, drawn as SVG. Each hull is built lying left-to-right, one unit = 40.
import { FLEET } from './engine';

const U = 40;
const turret = (x: number, aim: number, r = 7) =>
  `<g transform="translate(${x} 20) rotate(${aim})"><rect class="barrel" x="0" y="-4" width="${r * 2}" height="2.6" rx="1.3"/><rect class="barrel" x="0" y="1.4" width="${r * 2}" height="2.6" rx="1.3"/><circle class="turret" r="${r}"/></g>`;
const lamp = (x: number, r = 2.6) => `<circle class="lamp" cx="${x}" cy="20" r="${r}"/>`;

function art(id: string, w: number): string {
  switch (id) {
    case 'leviathan': // long armoured flagship with three turrets
      return `<path class="hull" d="M6 11 Q3 20 6 29 L26 35 H${w - 52} Q${w - 18} 33 ${w - 3} 20 Q${w - 18} 7 ${w - 52} 5 H26 Z"/>
        <rect class="deck" x="24" y="11" width="${w - 70}" height="18" rx="9"/>
        <rect class="bridge" x="${w / 2 - 20}" y="9" width="32" height="22" rx="7"/>${turret(40, 180)}${turret(w - 76, 0)}${turret(w - 48, 0, 6)}${lamp(w / 2 - 4, 4)}`;
    case 'bastion': // broad, square-shouldered gun platform
      return `<path class="hull" d="M5 9 Q5 5 11 5 H${w - 34} L${w - 4} 20 L${w - 34} 35 H11 Q5 35 5 31 Z"/>
        <rect class="deck" x="14" y="10" width="${w - 52}" height="20" rx="5"/>
        <rect class="bridge" x="${w / 2 - 15}" y="13" width="22" height="14" rx="3"/>${turret(32, 180, 8)}${turret(w - 46, 0, 8)}${lamp(w / 2 - 4)}`;
    case 'corsair': // sharp raider with swept fins
      return `<path class="hull" d="M4 6 L26 13 H${w - 40} Q${w - 14} 15 ${w - 3} 20 Q${w - 14} 25 ${w - 40} 27 H26 L4 34 L12 20 Z"/>
        <ellipse class="deck" cx="${w / 2}" cy="20" rx="${w / 2 - 30}" ry="6"/>${turret(w - 42, 0, 6)}${lamp(34, 3)}${lamp(w / 2 - 4, 3)}`;
    case 'manta': // wide-winged skimmer
      return `<path class="hull" d="M5 20 L22 14 L34 4 Q46 12 ${w - 4} 20 Q46 28 34 36 L22 26 Z"/>
        <ellipse class="deck" cx="42" cy="20" rx="17" ry="7"/>${lamp(48, 3.6)}`;
    default: // wisp: slim lantern boat
      return `<path class="hull" d="M4 20 Q16 8 40 10 Q64 11 ${w - 4} 20 Q64 29 40 30 Q16 32 4 20 Z"/>
        <rect class="deck" x="18" y="15" width="${w - 38}" height="10" rx="5"/>${lamp(28)}${lamp(40, 4)}${lamp(52)}`;
  }
}

export function shipSVG(type: number, dir: 'h' | 'v'): string {
  const t = FLEET[type], w = t.len * U;
  const body = art(t.id, w);
  return dir === 'h'
    ? `<svg viewBox="0 0 ${w} ${U}" preserveAspectRatio="none" aria-hidden="true">${body}</svg>`
    : `<svg viewBox="0 0 ${U} ${w}" preserveAspectRatio="none" aria-hidden="true"><g transform="translate(${U} 0) rotate(90)">${body}</g></svg>`;
}
