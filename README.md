# Sea Battle

The traditional hidden-fleet guessing game, at night. Hide five ships, then hunt the other fleet one shot at a time. Play a bot at three levels or pass one device between two people.

**Play:** https://zach-shirley.github.io/sea-battle/

![Sea Battle on a phone](docs/screenshot.png)

## Rules

- A 10×10 sea each. Five ships: Leviathan (5 squares), Bastion (4), Corsair (3), Manta (2), Wisp (2).
- Ships lie across or down. They may touch but not overlap.
- Players alternate, one shot per turn, hit or miss. A ship sinks when every square of it has been hit.
- Sink all five to win.

## Bots

The bots only ever see what you would: their own misses, hits and the ships they have sunk.

| Level | How it aims | Average shots to sink a whole fleet* |
|---|---|---|
| Easy | At random; follows up a hit only half the time | 68 |
| Normal | Checkerboard search, then finishes off whatever it hits | 52 |
| Hard | Counts every way the remaining ships could still fit | 48 |

\* 300 simulated games per level in the test suite. Lower is stronger.

## Controls

- **Placing:** drag a ship to move it, tap it to turn it, or press Shuffle. Keyboard: Tab to a ship, arrows move, R turns.
- **Battle:** tap a square to fire. Keyboard: arrows aim, Enter fires, Esc opens the menu.

The game saves after every move, so a reload picks up where you left off.

## Run it locally

```
npm install
npm run dev        # http://127.0.0.1:5661
npm test
npm run build      # relative paths: works at / or any sub-path
```

Vite + TypeScript, no runtime dependencies. Installable and playable offline. Ship art is original SVG; music and sounds are synthesised in the browser with Web Audio.

## License

All rights reserved; source is public to read.
