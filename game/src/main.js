// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between four screens: title, play, paused and expedition over.
//
// ?seed=N fixes the sector. ?shot=title|map|survey|victory (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets window.__shotReady.
import { STEP, VIEW_H, VIEW_W, WORLD_H, WORLD_W } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_DISCOVERY, EVENT_DOCKED, EVENT_FLARE_START, EVENT_FLARE_WARN, EVENT_HIT, EVENT_LOW_FUEL, EVENT_OVER, EVENT_SCANNED } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
canvas.width = VIEW_W;
canvas.height = VIEW_H;
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();
// Best expedition lives in memory only: the game keeps no storage of any kind.
let bestInMemory = 0;

function readBest() {
  return bestInMemory;
}

function saveBest(value) {
  bestInMemory = value;
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, false);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  const audioApi = audio;
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    audioApi.unlock();
    announce('Playing. Survey 10 sites before the clock runs out.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    const earned = world.state.creditsEarned;
    if (earned > best) {
      best = earned;
      saveBest(best);
    }
    audioApi.end(world.state.victory);
    audioApi.setThrust(false);
    announce(`Expedition over. ${earned} credits earned. Best ${best}.`);
  }

  function clickTarget(click) {
    if (!click) return;
    // Translate the click from canvas pixels back into world coordinates.
    const camX = Math.min(Math.max(world.state.ship.x - VIEW_W / 2, 0), WORLD_W - VIEW_W);
    const camY = Math.min(Math.max(world.state.ship.y - VIEW_H / 2, 0), WORLD_H - VIEW_H);
    const wx = click.x + camX;
    const wy = click.y + camY;
    let bestTarget = null;
    let bestD = Infinity;
    for (let i = 0; i < world.state.planets.length; i += 1) {
      const p = world.state.planets[i];
      const d = Math.hypot(p.x - wx, p.y - wy) - p.radius;
      if (d < 40 && d < bestD) {
        bestD = d;
        bestTarget = { kind: 'planet', index: i };
      }
    }
    for (let i = 0; i < world.state.stations.length; i += 1) {
      const s = world.state.stations[i];
      const d = Math.hypot(s.x - wx, s.y - wy);
      if (d < 70 && d < bestD) {
        bestD = d;
        bestTarget = { kind: 'station', index: i };
      }
    }
    if (bestTarget) {
      world.state.target = bestTarget;
      const ref = bestTarget.kind === 'planet' ? world.state.planets[bestTarget.index] : world.state.stations[bestTarget.index];
      announce(`NAV set to ${ref.name}.`);
    }
  }

  function handleActions() {
    const actions = input.takeActions();
    const click = input.takeClick();
    if (actions & ACTION_MUTE) {
      const muted = audioApi.toggleMute();
      announce(muted ? 'Muted.' : 'Sound on.');
    }
    if (actions & ACTION_RESTART && (screen === SCREEN_OVER || screen === SCREEN_PLAY || screen === SCREEN_PAUSED)) {
      startGame();
      return;
    }
    if (actions & ACTION_CONFIRM && screen === SCREEN_TITLE) {
      startGame();
      return;
    }
    if (actions & ACTION_CONFIRM && screen === SCREEN_OVER) {
      startGame();
      return;
    }
    if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      audioApi.setThrust(false);
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
    if (click && screen === SCREEN_PLAY) clickTarget(click);
    else if (click && screen === SCREEN_TITLE) startGame();
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      // The sector drifts behind the title: planets orbit, nothing else moves.
      world.step(STEP, { thrust: false, turn: 0, brake: false, scan: false }, true);
      return;
    }
    const live = {
      thrust: input.thrust(),
      turn: input.turn(),
      brake: input.brake(),
      scan: input.scan(),
    };
    audioApi.setThrust(live.thrust && screen === SCREEN_PLAY);
    const events = world.step(STEP, live, false);
    world.updateParticles(STEP);
    if (events & EVENT_SCANNED) {
      audioApi.scanDone();
      announce('Scan complete. Sites revealed.');
    }
    if (events & EVENT_DISCOVERY) {
      audioApi.discovery();
      announce('Discovery logged.');
    }
    if (events & EVENT_DOCKED) audioApi.dock();
    if (events & EVENT_HIT) audioApi.hit();
    if (events & EVENT_FLARE_WARN) audioApi.alarm();
    if (events & EVENT_FLARE_START) audioApi.flare();
    if (events & EVENT_LOW_FUEL) audioApi.alarm();
    if (events & EVENT_OVER) endGame();
    if (live.scan && world.state.scanning && !world.state.surveying) {
      // A soft ping while a scan is running.
      if (Math.floor(world.state.time * 2) !== Math.floor((world.state.time - STEP) * 2)) audioApi.scanPing();
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best, input.thrust());
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      audioApi.setThrust(false);
      announce('Paused.');
    }
  });

  announce('Kestrel Survey. Press Enter or click to launch.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
