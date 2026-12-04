// The staged scenes behind ?shot=title|map|survey|victory. Each one plays the real rules
// forward from a fresh sector for a fixed script, steered by a simple autopilot (steer
// at the nearest unsurveyed planet, scan it, hold still and survey it, dock when fuel
// runs low), so the frame is what a real expedition looks like and the same seed
// always gives the same frame.
import { STAR, STEP } from './config.js';
import { EVENT_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const SAMPLE = STEP;
const TITLE_SECONDS = 6;
const MAP_SECONDS = 55;
const SURVEY_LIMIT_SECONDS = 150;
const VICTORY_LIMIT_SECONDS = 480;

function normAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/** Pick the next place worth flying to: nearest planet with sites left. */
function pickTarget(state) {
  const ship = state.ship;
  let best = null;
  let bestScore = Infinity;
  for (let i = 0; i < state.planets.length; i += 1) {
    const planet = state.planets[i];
    if (planet.sites.every((s) => s.surveyed)) continue;
    const d = Math.hypot(planet.x - ship.x, planet.y - ship.y) - planet.radius;
    // Prefer planets already scanned: their sites are known and surveyable.
    const score = d + (planet.scanned ? 0 : 500);
    if (score < bestScore) {
      bestScore = score;
      best = { kind: 'planet', index: i, x: planet.x, y: planet.y, radius: planet.radius };
    }
  }
  return best;
}

/** The nearest station as a fly-to target (kind station, so the pilot flies gently). */
function nearestStationTarget(state) {
  const ship = state.ship;
  let best = null;
  let bestD = Infinity;
  for (let i = 0; i < state.stations.length; i += 1) {
    const d = Math.hypot(state.stations[i].x - ship.x, state.stations[i].y - ship.y);
    if (d < bestD) {
      bestD = d;
      best = state.stations[i];
    }
  }
  return best ? { kind: 'station', index: 0, x: best.x, y: best.y, radius: best.radius } : null;
}

/** The nearest planet or station to shelter beside during a solar flare. */
function nearestShelterTarget(state) {
  const ship = state.ship;
  let best = null;
  let bestD = Infinity;
  const shelters = [
    ...state.planets.map((p) => ({ kind: 'planet', x: p.x, y: p.y, radius: p.radius })),
    ...state.stations.map((s) => ({ kind: 'station', x: s.x, y: s.y, radius: s.radius })),
  ];
  for (const s of shelters) {
    const d = Math.hypot(s.x - ship.x, s.y - ship.y);
    if (d < bestD) {
      bestD = d;
      best = s;
    }
  }
  return best ? { kind: best.kind, index: 0, x: best.x, y: best.y, radius: best.radius } : null;
}

/** Steer at the target, brake into range, hold E to scan and survey, dock when dry. */
function autopilot(state) {
  const ship = state.ship;
  const speed = Math.hypot(ship.vx, ship.vy);
  if (state.docked) {
    return { thrust: false, turn: 0, brake: false, scan: false };
  }
  if (state.surveying) {
    return { thrust: false, turn: 0, brake: speed > 30, scan: true };
  }
  if (state.scanning) {
    return { thrust: false, turn: 0, brake: speed > 60, scan: true };
  }

  // Pick where to fly: a dock when dry or when the quota is done, shelter when a
  // flare is coming, else the next survey target.
  const flaring = state.flare.phase === 'warn' || state.flare.phase === 'flare';
  let target = null;
  if (ship.fuel < 55) {
    target = nearestStationTarget(state);
  } else if (flaring) {
    target = nearestShelterTarget(state);
  } else {
    target = pickTarget(state);
  }
  if (!target) target = nearestStationTarget(state);
  if (!target) return { thrust: false, turn: 0, brake: true, scan: false };

  // Steer at the target, pushed away from Vela Prime and from nearby rocks.
  let dx = target.x - ship.x;
  let dy = target.y - ship.y;
  const distToStar = Math.hypot(STAR.x - ship.x, STAR.y - ship.y);
  if (distToStar < 340) {
    dx = ship.x - STAR.x;
    dy = ship.y - STAR.y;
  }
  for (const rock of state.rocks) {
    if (!rock.active) continue;
    const rx = ship.x - rock.x;
    const ry = ship.y - rock.y;
    const rd = Math.hypot(rx, ry);
    if (rd < 180 && rd > 0) {
      const push = ((180 - rd) / 180) * 2.4;
      dx += (rx / rd) * push * 200;
      dy += (ry / rd) * push * 200;
    }
  }
  const dist = Math.hypot(target.x - ship.x, target.y - ship.y) - target.radius;
  const desired = Math.atan2(dy, dx);
  const diff = normAngle(desired - ship.angle);
  const turn = diff > 0.12 ? 1 : diff < -0.12 ? -1 : 0;
  const closing = (ship.vx * (target.x - ship.x) + ship.vy * (target.y - ship.y)) / (Math.hypot(target.x - ship.x, target.y - ship.y) || 1);
  // Arrival control: fly hot in open space, ease off as the target nears, so the
  // ship arrives slow enough to survey — or to dock, which needs speed under 70.
  const cruise = target.kind === 'station' ? 200 : 260;
  const desiredSpeed = Math.min(cruise, Math.max(45, dist * 0.6));
  const thrust = Math.abs(diff) < 0.5 && dist > 70 && closing < desiredSpeed;
  const brake = closing > desiredSpeed + 25;
  const scan = target.kind === 'planet' && dist < state.scanRange + 40;
  return { thrust, turn, brake, scan };
}

/**
 * Set `world` to the named scene (title, map, survey or victory; any other name is title)
 * and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  const state = world.state;
  if (name !== 'map' && name !== 'survey' && name !== 'victory') {
    for (let i = 0; i < TITLE_SECONDS / SAMPLE; i += 1) world.step(SAMPLE, { thrust: false, turn: 0, brake: false, scan: false }, true);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  const limit = name === 'map' ? MAP_SECONDS : name === 'survey' ? SURVEY_LIMIT_SECONDS : VICTORY_LIMIT_SECONDS;
  // The victory scene runs a few seconds past the mission clock so the clock's
  // floating-point countdown has room to cross zero and end the expedition.
  const cap = name === 'victory' ? limit + 10 : limit;
  for (let i = 0; i < cap / SAMPLE; i += 1) {
    const events = world.step(SAMPLE, autopilot(state), false);
    if (events & EVENT_OVER) break;
    if (name === 'map' && state.sitesSurveyed >= 2 && state.planetsScanned >= 2) break;
    if (name === 'survey' && state.surveying && state.surveying.progress > 0.4 && state.surveying.progress < 0.75) break;
    if (name === 'victory' && state.ended) break;
  }
  // The map scene shows a NAV line to the next planet worth reaching.
  if (name === 'map') {
    let best = null;
    let bestD = Infinity;
    for (let i = 0; i < state.planets.length; i += 1) {
      const planet = state.planets[i];
      if (planet.sites.every((s) => s.surveyed)) continue;
      const d = Math.hypot(planet.x - state.ship.x, planet.y - state.ship.y);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    if (best !== null) state.target = { kind: 'planet', index: best };
  }
  const over = state.ended;
  return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: state.creditsEarned };
}
