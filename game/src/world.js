// The sector itself: generation, ship physics, scanning and surveying, hazards, the
// mission clock and the discovery log. Everything the game knows lives in `state`;
///step` advances it one fixed step and reports what happened as event bits.
import {
  FLARE_HULL_DRAIN, FLARE_LENGTH, FLARE_PERIOD, FLARE_WARN, HINTS, MISSION_SECONDS,
  PLANET_KIND_ORDER, PLANET_KINDS, PLANET_NAMES, REFUEL_RATE, RELIC_SCAN_BONUS,
  REPAIR_RATE, SCAN_RANGE_BASE, SCAN_SECONDS, SHELTER_RANGE, SHIP, STAR,
  STATIONS, SITE_KINDS, SURVEY_RANGE, SURVEY_SECONDS, VICTORY_CREDITS,
  VICTORY_SITES, WORLD_H, WORLD_W,
} from './config.js';

export const EVENT_NONE = 0;
export const EVENT_SCANNED = 1 << 0;
export const EVENT_DISCOVERY = 1 << 1;
export const EVENT_HIT = 1 << 2;
export const EVENT_DOCKED = 1 << 3;
export const EVENT_FLARE_WARN = 1 << 4;
export const EVENT_FLARE_START = 1 << 5;
export const EVENT_OVER = 1 << 6;
export const EVENT_LOW_FUEL = 1 << 7;

const GRAVITY = 52000; // pull of Vela Prime, tuned so orbits feel heavy near the star
const STAR_DAMAGE_RADIUS = STAR.radius + 26;

function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** Build a fresh sector from the seed: planets on slow orbits, stations, two asteroid belts. */
export function createWorld(random) {
  const state = {
    time: 0,
    clock: MISSION_SECONDS,
    ship: {
      x: STAR.x, y: STAR.y - 620, vx: 0, vy: 0, angle: -Math.PI / 2,
      fuel: SHIP.fuelMax, hull: SHIP.hullMax,
    },
    credits: 60,
    creditsEarned: 0,
    scanRange: SCAN_RANGE_BASE,
    planets: [],
    stations: STATIONS.map((s) => ({ ...s, radius: 46 })),
    rocks: [],
    log: [],
    target: null,
    scanning: null, // { planet, progress }
    surveying: null, // { planet, site, progress }
    docked: null, // station the ship is docked at
    flare: { phase: 'calm', timer: FLARE_PERIOD, count: 0 },
    sitesSurveyed: 0,
    planetsScanned: 0,
    distanceFlown: 0,
    ended: false,
    endReason: null, // 'victory' | 'complete' | 'destroyed' | 'stranded'
    victory: false,
    lowFuelWarned: false,
    stars: [],
    nebulae: [],
    particles: [],
  };

  // Parallax starfield and nebulae, fixed in world space so the camera drift shows them.
  for (let i = 0; i < 340; i += 1) {
    state.stars.push({
      x: random.range(0, WORLD_W), y: random.range(0, WORLD_H),
      size: random.range(0.6, 2.2), depth: random.pick([0.25, 0.5, 1]),
      twinkle: random.range(0, Math.PI * 2),
    });
  }
  const nebulaColours = ['#1d3a6e', '#4a2d6e', '#0f4a44', '#5e2a3a'];
  for (let i = 0; i < 9; i += 1) {
    state.nebulae.push({
      x: random.range(200, WORLD_W - 200), y: random.range(200, WORLD_H - 200),
      radius: random.range(220, 460), colour: nebulaColours[i % nebulaColours.length],
    });
  }

  const kindOrder = random.shuffled(PLANET_KIND_ORDER);
  const usedNames = random.shuffled(PLANET_NAMES);
  for (let i = 0; i < 8; i += 1) {
    const kind = kindOrder[i];
    const orbitR = 330 + i * 88 + random.range(-24, 24);
    const angle = random.range(0, Math.PI * 2);
    const radius = kind === 'gas' ? random.range(58, 68) : random.range(34, 54);
    const siteCount = random.int(2, 3);
    const sites = [];
    const siteKinds = random.shuffled(PLANET_KINDS[kind].sites);
    for (let s = 0; s < siteCount; s += 1) {
      const siteKind = siteKinds[s % siteKinds.length];
      const [lo, hi] = SITE_KINDS[siteKind].credits;
      sites.push({
        kind: siteKind,
        label: SITE_KINDS[siteKind].label,
        value: random.int(lo, hi),
        surveyed: false,
        angle: random.range(0, Math.PI * 2),
      });
    }
    state.planets.push({
      name: usedNames[i],
      kind,
      orbitR,
      angle,
      orbitSpeed: (kind === 'gas' ? 0.016 : 0.028) * (random.next() < 0.5 ? 1 : -1) * (620 / orbitR),
      radius,
      sites,
      scanned: false,
      hint: HINTS[i % HINTS.length],
      x: STAR.x + Math.cos(angle) * orbitR,
      y: STAR.y + Math.sin(angle) * orbitR,
    });
  }

  // Two asteroid belts: a tight inner ring and a wide outer one.
  for (let belt = 0; belt < 2; belt += 1) {
    const beltR = belt === 0 ? 520 : 1080;
    for (let i = 0; i < 20; i += 1) {
      state.rocks.push({
        orbitR: beltR + random.range(-70, 70),
        angle: random.range(0, Math.PI * 2),
        speed: random.range(0.02, 0.05) * (random.next() < 0.5 ? 1 : -1),
        size: random.range(9, 22),
        spin: random.range(-0.6, 0.6),
        rot: random.range(0, Math.PI * 2),
        seed: random.next() * 100,
        active: true,
        respawn: 0,
        x: 0, y: 0,
      });
    }
  }
  for (const rock of state.rocks) placeRock(rock);

  function placeRock(rock) {
    rock.x = STAR.x + Math.cos(rock.angle) * rock.orbitR;
    rock.y = STAR.y + Math.sin(rock.angle) * rock.orbitR;
  }

  function addLog(text, credits) {
    state.log.unshift({ t: state.clock, text, credits: credits ?? 0 });
    if (state.log.length > 30) state.log.length = 30;
  }

  function nearestStation(x, y) {
    let best = null;
    let bestD = Infinity;
    for (const station of state.stations) {
      const d = distance(x, y, station.x, station.y);
      if (d < bestD) {
        bestD = d;
        best = station;
      }
    }
    return { station: best, distance: bestD };
  }

  function sheltered() {
    const { x, y } = state.ship;
    for (const planet of state.planets) {
      if (distance(x, y, planet.x, planet.y) < planet.radius + SHELTER_RANGE) return true;
    }
    for (const station of state.stations) {
      if (distance(x, y, station.x, station.y) < SHELTER_RANGE) return true;
    }
    return false;
  }

  function endExpedition(reason) {
    state.ended = true;
    state.endReason = reason;
    state.victory = reason === 'victory';
    if (reason === 'victory') addLog('Expedition quota met — survey complete.', 0);
    else if (reason === 'destroyed') addLog('KSV Kestrel lost. The Drift keeps its secrets.', 0);
    else if (reason === 'stranded') addLog('Out of fuel, adrift far from any dock.', 0);
    else addLog('Mission clock expired. Expedition closed.', 0);
  }

  function finishScan(planet) {
    planet.scanned = true;
    state.planetsScanned += 1;
    const value = planet.sites.filter((s) => !s.surveyed).reduce((sum, s) => sum + s.value, 0);
    addLog(`Scanned ${planet.name} (${PLANET_KINDS[planet.kind].label}) — ${planet.sites.length} sites, ${value} cr value.`, 0);
    addLog(planet.hint, 0);
  }

  function finishSurvey(planet, site) {
    site.surveyed = true;
    state.sitesSurveyed += 1;
    state.credits += site.value;
    state.creditsEarned += site.value;
    addLog(`${site.label} on ${planet.name} — ${SITE_KINDS[site.kind].verb}`, site.value);
    if (site.kind === 'relic' || site.derelict) {
      state.scanRange += RELIC_SCAN_BONUS;
    }
    if (site.kind === 'anomaly') {
      // The anomaly points at a derelict echo: a bonus high-value site on a far planet.
      const candidates = state.planets.filter((p) => p !== planet && p.sites.some((s) => !s.surveyed));
      if (candidates.length > 0) {
        const host = candidates[candidates.length - 1];
        host.sites.push({
          kind: 'relic', label: 'Derelict Echo', value: 70, surveyed: false,
          angle: random.range(0, Math.PI * 2), derelict: true,
        });
        addLog(`Derelict echo marked on ${host.name} — worth 70 cr.`, 0);
      }
    }
  }

  function step(dt, input, demo) {
    if (state.ended) return EVENT_NONE;
    let events = EVENT_NONE;
    const ship = state.ship;
    state.time += dt;
    if (demo) {
      // Title-screen backdrop: planets orbit and the starfield breathes, but the
      // mission clock, flares and fuel never move until the expedition launches.
      for (const planet of state.planets) {
        planet.angle += planet.orbitSpeed * dt;
        planet.x = STAR.x + Math.cos(planet.angle) * planet.orbitR;
        planet.y = STAR.y + Math.sin(planet.angle) * planet.orbitR;
      }
      for (const rock of state.rocks) {
        if (!rock.active) continue;
        rock.angle += rock.speed * dt;
        rock.rot += rock.spin * dt;
        placeRock(rock);
      }
      return EVENT_NONE;
    }
    state.clock = Math.max(0, state.clock - dt);

    // --- solar flare cycle ---
    const flare = state.flare;
    flare.timer -= dt;
    if (flare.phase === 'calm' && flare.timer <= 0) {
      flare.phase = 'warn';
      flare.timer = FLARE_WARN;
      events |= EVENT_FLARE_WARN;
      addLog('SOLAR FLARE WARNING — take shelter near a planet or station.', 0);
    } else if (flare.phase === 'warn' && flare.timer <= 0) {
      flare.phase = 'flare';
      flare.timer = FLARE_LENGTH;
      flare.count += 1;
      events |= EVENT_FLARE_START;
    } else if (flare.phase === 'flare' && flare.timer <= 0) {
      flare.phase = 'calm';
      flare.timer = FLARE_PERIOD;
    }
    if (flare.phase === 'flare' && !sheltered()) {
      ship.hull = Math.max(0, ship.hull - FLARE_HULL_DRAIN * dt);
      if (ship.hull <= 0) {
        endExpedition('destroyed');
        return events | EVENT_OVER;
      }
    }

    // --- planets drift along their orbits ---
    for (const planet of state.planets) {
      planet.angle += planet.orbitSpeed * dt;
      planet.x = STAR.x + Math.cos(planet.angle) * planet.orbitR;
      planet.y = STAR.y + Math.sin(planet.angle) * planet.orbitR;
    }
    for (const rock of state.rocks) {
      if (!rock.active) {
        rock.respawn -= dt;
        if (rock.respawn <= 0) {
          rock.active = true;
          rock.angle = random.range(0, Math.PI * 2);
        }
        continue;
      }
      rock.angle += rock.speed * dt;
      rock.rot += rock.spin * dt;
      placeRock(rock);
    }

    // --- docking: slow near a station, refuel and repair for credits ---
    const near = nearestStation(ship.x, ship.y);
    const speed = Math.hypot(ship.vx, ship.vy);
    if (!state.docked && near.distance < 110 && speed < 70) {
      state.docked = near.station;
      events |= EVENT_DOCKED;
      addLog(`Docked at ${near.station.name}. Refuelling and repairs underway.`, 0);
    }
    if (state.docked) {
      if (near.distance > 150 || speed > 90) {
        state.docked = null;
      } else {
        ship.vx *= 0.9;
        ship.vy *= 0.9;
        if (ship.fuel < SHIP.fuelMax && state.credits >= 1) {
          const buy = Math.min(14 * dt, SHIP.fuelMax - ship.fuel, state.credits * REFUEL_RATE);
          ship.fuel += buy;
          state.credits -= buy / REFUEL_RATE;
        } else if (ship.hull < SHIP.hullMax && state.credits >= 1) {
          const fix = Math.min(7 * dt, SHIP.hullMax - ship.hull, state.credits * REPAIR_RATE);
          ship.hull += fix;
          state.credits -= fix / REPAIR_RATE;
        }
      }
    }

    // --- flight: rotate, thrust, brake, gravity, drift ---
    if (!state.docked) {
      ship.angle += input.turn * SHIP.turn * dt;
      if (input.thrust && ship.fuel > 0) {
        ship.vx += Math.cos(ship.angle) * SHIP.thrust * dt;
        ship.vy += Math.sin(ship.angle) * SHIP.thrust * dt;
        ship.fuel = Math.max(0, ship.fuel - SHIP.fuelDrainThrust * dt);
        spawnExhaust();
      }
      if (input.brake && ship.fuel > 0 && speed > 1) {
        const nx = ship.vx / speed;
        const ny = ship.vy / speed;
        const cut = Math.min(speed, SHIP.brake * dt);
        ship.vx -= nx * cut;
        ship.vy -= ny * cut;
        ship.fuel = Math.max(0, ship.fuel - SHIP.fuelDrainBrake * dt);
      }
      // Vela Prime pulls everything near it.
      const dx = STAR.x - ship.x;
      const dy = STAR.y - ship.y;
      const dStar = Math.hypot(dx, dy);
      if (dStar > STAR.radius + 10) {
        const pull = Math.min(GRAVITY / (dStar * dStar), 260);
        ship.vx += (dx / dStar) * pull * dt;
        ship.vy += (dy / dStar) * pull * dt;
      }
      const damp = Math.exp(-0.05 * dt);
      ship.vx *= damp;
      ship.vy *= damp;
      const sp = Math.hypot(ship.vx, ship.vy);
      if (sp > SHIP.maxSpeed) {
        ship.vx = (ship.vx / sp) * SHIP.maxSpeed;
        ship.vy = (ship.vy / sp) * SHIP.maxSpeed;
      }
      const ox = ship.x;
      const oy = ship.y;
      ship.x += ship.vx * dt;
      ship.y += ship.vy * dt;
      state.distanceFlown += Math.hypot(ship.x - ox, ship.y - oy);

      // World edge: the Drift is charted space — bounce softly back inside.
      if (ship.x < 40) { ship.x = 40; ship.vx = Math.abs(ship.vx) * 0.5; }
      if (ship.x > WORLD_W - 40) { ship.x = WORLD_W - 40; ship.vx = -Math.abs(ship.vx) * 0.5; }
      if (ship.y < 40) { ship.y = 40; ship.vy = Math.abs(ship.vy) * 0.5; }
      if (ship.y > WORLD_H - 40) { ship.y = WORLD_H - 40; ship.vy = -Math.abs(ship.vy) * 0.5; }

      // Too close to Vela Prime burns the hull.
      if (dStar < STAR_DAMAGE_RADIUS) {
        ship.hull = Math.max(0, ship.hull - 22 * dt);
        events |= EVENT_HIT;
        if (ship.hull <= 0) {
          endExpedition('destroyed');
          return events | EVENT_OVER;
        }
      }

      // Planet collisions: a hard bump costs hull and bounces the ship off.
      for (const planet of state.planets) {
        const d = distance(ship.x, ship.y, planet.x, planet.y);
        const min = planet.radius + SHIP.radius;
        if (d < min && d > 0) {
          const nx = (ship.x - planet.x) / d;
          const ny = (ship.y - planet.y) / d;
          const impact = Math.abs(ship.vx * nx + ship.vy * ny);
          const bounce = impact * 0.55;
          ship.x = planet.x + nx * min;
          ship.y = planet.y + ny * min;
          ship.vx = nx * bounce + ship.vx * 0.2;
          ship.vy = ny * bounce + ship.vy * 0.2;
          if (impact > 90) {
            ship.hull = Math.max(0, ship.hull - Math.min(14, impact / 22));
            events |= EVENT_HIT;
            if (ship.hull <= 0) {
              endExpedition('destroyed');
              return events | EVENT_OVER;
            }
          }
        }
      }

      // Asteroid strikes.
      for (const rock of state.rocks) {
        if (!rock.active) continue;
        const d = distance(ship.x, ship.y, rock.x, rock.y);
        if (d < rock.size + SHIP.radius) {
          rock.active = false;
          rock.respawn = 24;
          ship.hull = Math.max(0, ship.hull - 5);
          const nx = (ship.x - rock.x) / (d || 1);
          const ny = (ship.y - rock.y) / (d || 1);
          ship.vx += nx * 130;
          ship.vy += ny * 130;
          events |= EVENT_HIT;
          if (ship.hull <= 0) {
            endExpedition('destroyed');
            return events | EVENT_OVER;
          }
        }
      }
    }

    // --- low fuel: stranded unless a dock is within coasting reach ---
    if (ship.fuel <= 0 && !state.docked) {
      if (!state.lowFuelWarned) {
        state.lowFuelWarned = true;
        events |= EVENT_LOW_FUEL;
        addLog('FUEL EMPTY — coast to a station or the expedition ends here.', 0);
      }
      if (near.distance > 500) {
        endExpedition('stranded');
        return events | EVENT_OVER;
      }
    }

    // --- scanning: hold E near an unscanned planet inside scanner range ---
    let scanTarget = null;
    let bestScanD = Infinity;
    for (const planet of state.planets) {
      if (planet.scanned) continue;
      const d = distance(ship.x, ship.y, planet.x, planet.y) - planet.radius;
      if (d < state.scanRange && d < bestScanD) {
        bestScanD = d;
        scanTarget = planet;
      }
    }
    if (input.scan && scanTarget && !state.surveying) {
      if (!state.scanning || state.scanning.planet !== scanTarget) {
        state.scanning = { planet: scanTarget, progress: 0 };
      }
      state.scanning.progress += dt / SCAN_SECONDS;
      if (state.scanning.progress >= 1) {
        finishScan(scanTarget);
        state.scanning = null;
        events |= EVENT_SCANNED;
      }
    } else {
      state.scanning = null;
    }

    // --- surveying: hold E close to a scanned planet with sites left ---
    let surveyTarget = null;
    let surveySite = null;
    let bestSurveyD = Infinity;
    for (const planet of state.planets) {
      if (!planet.scanned) continue;
      const site = planet.sites.find((s) => !s.surveyed);
      if (!site) continue;
      const d = distance(ship.x, ship.y, planet.x, planet.y) - planet.radius;
      if (d < SURVEY_RANGE && d < bestSurveyD) {
        bestSurveyD = d;
        surveyTarget = planet;
        surveySite = site;
      }
    }
    if (input.scan && surveyTarget && surveySite) {
      if (!state.surveying || state.surveying.site !== surveySite) {
        state.surveying = { planet: surveyTarget, site: surveySite, progress: 0 };
      }
      state.surveying.progress += dt / SURVEY_SECONDS;
      if (state.surveying.progress >= 1) {
        finishSurvey(surveyTarget, surveySite);
        state.surveying = null;
        events |= EVENT_DISCOVERY;
      }
    } else {
      state.surveying = null;
    }

    // --- mission clock ends the expedition ---
    if (state.clock <= 0) {
      const won = state.sitesSurveyed >= VICTORY_SITES || state.credits >= VICTORY_CREDITS;
      endExpedition(won ? 'victory' : 'complete');
      return events | EVENT_OVER;
    }
    return events;

    function spawnExhaust() {
      if (state.particles.length > 120) return;
      const bx = ship.x - Math.cos(ship.angle) * 16;
      const by = ship.y - Math.sin(ship.angle) * 16;
      state.particles.push({
        x: bx, y: by,
        vx: -Math.cos(ship.angle) * 90 + (Math.random() - 0.5) * 40,
        vy: -Math.sin(ship.angle) * 90 + (Math.random() - 0.5) * 40,
        life: 0.45, max: 0.45,
      });
    }
  }

  function updateParticles(dt) {
    for (let i = state.particles.length - 1; i >= 0; i -= 1) {
      const p = state.particles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.life <= 0) state.particles.splice(i, 1);
    }
  }

  function reset() {
    // Rebuild from scratch with a fresh sector: used by the title screen's "new expedition".
    const freshState = createWorld(random).state;
    for (const key of Object.keys(freshState)) {
      state[key] = freshState[key];
    }
  }

  return { state, step, reset, updateParticles, addLog, nearestStation, sheltered };
}

export { distance, STAR };
