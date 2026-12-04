# Kestrel Survey

A deep-field space exploration game for make.fun's **"Make the best space exploration game"** bounty ($175 pot).

Pilot the survey vessel **KSV Kestrel** across the procedurally seeded Vela Drift sector. Scan planets, fly in close and survey their sites — minerals, alien relics, life signs, anomalies — and log every discovery before the 8:00 mission clock runs out. Fuel is life: thrust spends it, stations sell it back. Solar flares burn the careless; asteroid belts and Vela Prime's gravity punish the hasty.

## How to play

- **W / ↑** thrust · **A D / ← →** steer · **S / ↓** brake
- **Hold E** to scan a planet in range, then fly close and hold E again to survey its sites
- **Click a planet or station** to set a NAV target
- **P** pause · **M** mute · **R** new expedition · **Enter / click** to launch

Survey 10 sites or bank 400 credits before the clock ends to complete the expedition. Relics extend your scanner range; anomalies mark a derelict echo worth 70 credits on a far planet. Dock at Harborlight Station or Wayfarer Dock to refuel and repair — 1 credit buys 3 fuel, 2 hull.

## Tech

Vanilla JS ES modules + canvas vector art + WebAudio synth sounds and music. No library, no network request, no build step. Open `game/index.html` in desktop Chrome and play offline.

- `game/src/main.js` — boot and the fixed-step loop
- `game/src/world.js` — sector generation, physics, scanning, surveying, hazards, log
- `game/src/render.js` — canvas art, HUD, discovery log, screens
- `game/src/config.js` — tuning and fixed data
- `game/src/random.js` — seeded RNG
- `game/src/audio.js` — synthesised sounds and ambient music
- `game/src/input.js` — keyboard and mouse
- `game/src/shots.js` — deterministic staged screenshot scenes

Screenshots are real renders of the game's own code (`?shot=title|map|survey|victory&seed=…`).

## License

MIT — see [LICENSE](LICENSE).
