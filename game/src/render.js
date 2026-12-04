// Every pixel of Kestrel Survey: the sector, the ship, the HUD, the discovery log and
// the title / pause / expedition-end screens. One draw(state, screen, best) per frame.
import { FLARE_LENGTH, PLANET_KINDS, SHIP, STAR, VIEW_H, VIEW_W, WORLD_H, WORLD_W } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const FONT_TITLE = '700 64px system-ui, sans-serif';
const FONT_HUD = '600 15px system-ui, sans-serif';
const FONT_LOG = '13px ui-monospace, "Courier New", monospace';
const FONT_SMALL = '12px system-ui, sans-serif';

function hashString(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967296;
}

function clockText(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return `T-${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function bar(ctx, x, y, w, h, frac, colour, label, valueText) {
  ctx.fillStyle = 'rgba(4, 10, 24, 0.8)';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = colour;
  ctx.fillRect(x + 1, y + 1, Math.max(0, (w - 2) * Math.min(1, Math.max(0, frac))), h - 2);
  ctx.strokeStyle = 'rgba(140, 180, 230, 0.55)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w, h);
  ctx.fillStyle = '#dfe9ff';
  ctx.font = FONT_HUD;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + 8, y + h / 2 + 0.5);
  ctx.textAlign = 'right';
  ctx.fillText(valueText, x + w - 8, y + h / 2 + 0.5);
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');

  function camera(state) {
    const ship = state.ship;
    const x = Math.min(Math.max(ship.x - VIEW_W / 2, 0), WORLD_W - VIEW_W);
    const y = Math.min(Math.max(ship.y - VIEW_H / 2, 0), WORLD_H - VIEW_H);
    return { x, y };
  }

  function drawBackground(cam, state) {
    const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
    grad.addColorStop(0, '#04060f');
    grad.addColorStop(0.55, '#070d1f');
    grad.addColorStop(1, '#0a1024');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    for (const neb of state.nebulae) {
      const nx = neb.x - cam.x;
      const ny = neb.y - cam.y;
      if (nx < -neb.radius || nx > VIEW_W + neb.radius || ny < -neb.radius || ny > VIEW_H + neb.radius) continue;
      const g = ctx.createRadialGradient(nx, ny, 0, nx, ny, neb.radius);
      g.addColorStop(0, neb.colour + '55');
      g.addColorStop(1, neb.colour + '00');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(nx, ny, neb.radius, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const star of state.stars) {
      const sx = (star.x - cam.x * star.depth) % VIEW_W;
      const sy = (star.y - cam.y * star.depth) % VIEW_H;
      const px = sx < 0 ? sx + VIEW_W : sx;
      const py = sy < 0 ? sy + VIEW_H : sy;
      const tw = 0.55 + 0.45 * Math.sin(state.time * 1.7 + star.twinkle);
      ctx.globalAlpha = tw;
      ctx.fillStyle = '#cfe0ff';
      ctx.fillRect(px, py, star.size, star.size);
    }
    ctx.globalAlpha = 1;
  }

  function drawStar(cam, state) {
    const x = STAR.x - cam.x;
    const y = STAR.y - cam.y;
    if (x < -260 || x > VIEW_W + 260 || y < -260 || y > VIEW_H + 260) return;
    const flaring = state.flare.phase === 'flare';
    const glowR = flaring ? 260 : 210;
    const g = ctx.createRadialGradient(x, y, STAR.radius * 0.4, x, y, glowR);
    g.addColorStop(0, 'rgba(255, 190, 90, 0.55)');
    g.addColorStop(0.5, 'rgba(255, 120, 40, 0.18)');
    g.addColorStop(1, 'rgba(255, 120, 40, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, glowR, 0, Math.PI * 2);
    ctx.fill();
    const body = ctx.createRadialGradient(x - 18, y - 18, 8, x, y, STAR.radius);
    body.addColorStop(0, '#fff3c4');
    body.addColorStop(0.55, '#ffb347');
    body.addColorStop(1, '#e05a2b');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(x, y, STAR.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffe9a8';
    ctx.font = '600 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('VELA PRIME', x, y + STAR.radius + 20);
  }

  function drawPlanet(ctx2, planet, cam, state) {
    const x = planet.x - cam.x;
    const y = planet.y - cam.y;
    const r = planet.radius;
    if (x < -r - 80 || x > VIEW_W + r + 80 || y < -r - 80 || y > VIEW_H + r + 80) return;
    const kind = PLANET_KINDS[planet.kind];
    const seed = hashString(planet.name);

    // Atmosphere halo.
    const halo = ctx2.createRadialGradient(x, y, r * 0.85, x, y, r * 1.35);
    halo.addColorStop(0, kind.sky + '44');
    halo.addColorStop(1, kind.sky + '00');
    ctx2.fillStyle = halo;
    ctx2.beginPath();
    ctx2.arc(x, y, r * 1.35, 0, Math.PI * 2);
    ctx2.fill();

    // Body.
    const body = ctx2.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
    body.addColorStop(0, kind.sky);
    body.addColorStop(0.7, kind.land);
    body.addColorStop(1, '#0a0f1e');
    ctx2.fillStyle = body;
    ctx2.beginPath();
    ctx2.arc(x, y, r, 0, Math.PI * 2);
    ctx2.fill();

    // Kind-specific surface detail, deterministic from the planet's name.
    ctx2.save();
    ctx2.beginPath();
    ctx2.arc(x, y, r, 0, Math.PI * 2);
    ctx2.clip();
    if (planet.kind === 'gas') {
      for (let i = 0; i < 6; i += 1) {
        const yy = y - r + ((i + 0.5) / 6) * 2 * r;
        ctx2.fillStyle = i % 2 === 0 ? kind.accent + '66' : kind.land + '55';
        ctx2.fillRect(x - r, yy - r * 0.09, r * 2, r * 0.18);
      }
      ctx2.fillStyle = kind.accent + '88';
      ctx2.beginPath();
      ctx2.ellipse(x + r * 0.25, y + r * 0.2, r * 0.28, r * 0.14, 0, 0, Math.PI * 2);
      ctx2.fill();
    } else if (planet.kind === 'ice') {
      ctx2.fillStyle = '#ffffffcc';
      ctx2.beginPath();
      ctx2.ellipse(x, y - r * 0.82, r * 0.85, r * 0.28, 0, 0, Math.PI * 2);
      ctx2.ellipse(x, y + r * 0.82, r * 0.85, r * 0.28, 0, 0, Math.PI * 2);
      ctx2.fill();
      ctx2.strokeStyle = kind.accent + '55';
      ctx2.lineWidth = 1.5;
      for (let i = 0; i < 4; i += 1) {
        ctx2.beginPath();
        ctx2.moveTo(x - r + i * r * 0.4, y - r * 0.2 + i * 3);
        ctx2.lineTo(x - r * 0.4 + i * r * 0.35, y + r * 0.3 - i * 4);
        ctx2.stroke();
      }
    } else if (planet.kind === 'volcanic') {
      ctx2.strokeStyle = '#ffb347';
      ctx2.lineWidth = 2;
      ctx2.globalAlpha = 0.85;
      for (let i = 0; i < 5; i += 1) {
        const a = seed * 6 + i * 1.3;
        ctx2.beginPath();
        ctx2.moveTo(x + Math.cos(a) * r * 0.2, y + Math.sin(a) * r * 0.2);
        ctx2.lineTo(x + Math.cos(a + 0.7) * r * 0.7, y + Math.sin(a + 0.7) * r * 0.7);
        ctx2.lineTo(x + Math.cos(a + 1.4) * r * 0.95, y + Math.sin(a + 1.4) * r * 0.95);
        ctx2.stroke();
      }
      ctx2.globalAlpha = 1;
    } else if (planet.kind === 'anomaly') {
      ctx2.strokeStyle = kind.accent;
      ctx2.lineWidth = 2;
      ctx2.globalAlpha = 0.7;
      for (let i = 0; i < 3; i += 1) {
        ctx2.beginPath();
        ctx2.arc(x, y, r * (0.35 + i * 0.22), seed * 4 + i, seed * 4 + i + 3.6);
        ctx2.stroke();
      }
      ctx2.globalAlpha = 1;
    } else {
      // Terran, ocean, desert, barren: landmasses and craters.
      ctx2.fillStyle = kind.accent + '59';
      for (let i = 0; i < 4; i += 1) {
        const a = seed * 9 + i * 1.7;
        const rr = r * (0.16 + ((seed + i * 0.13) % 0.14));
        ctx2.beginPath();
        ctx2.arc(x + Math.cos(a) * r * 0.45, y + Math.sin(a) * r * 0.45, rr, 0, Math.PI * 2);
        ctx2.fill();
      }
      if (planet.kind === 'barren') {
        ctx2.strokeStyle = '#00000055';
        for (let i = 0; i < 5; i += 1) {
          const a = seed * 5 + i * 2.1;
          ctx2.beginPath();
          ctx2.arc(x + Math.cos(a) * r * 0.5, y + Math.sin(a) * r * 0.5, r * 0.12, 0, Math.PI * 2);
          ctx2.stroke();
        }
      }
    }
    ctx2.restore();

    // Orbit path.
    ctx2.strokeStyle = 'rgba(120, 160, 220, 0.13)';
    ctx2.lineWidth = 1;
    ctx2.beginPath();
    ctx2.arc(STAR.x - cam.x, STAR.y - cam.y, planet.orbitR, 0, Math.PI * 2);
    ctx2.stroke();

    // Survey site markers on the surface.
    for (const site of planet.sites) {
      const sx = x + Math.cos(site.angle) * (r + 4);
      const sy = y + Math.sin(site.angle) * (r + 4);
      ctx2.save();
      ctx2.translate(sx, sy);
      ctx2.rotate(Math.PI / 4);
      ctx2.fillStyle = site.surveyed ? '#57d977' : (site.derelict ? '#ff5a5a' : '#ffd34d');
      ctx2.fillRect(-4, -4, 8, 8);
      ctx2.restore();
    }

    // Labels: scanned planets show name + kind; unscanned show a quiet question mark.
    ctx2.textAlign = 'center';
    ctx2.textBaseline = 'alphabetic';
    if (planet.scanned) {
      ctx2.fillStyle = '#eaf2ff';
      ctx2.font = '700 14px system-ui, sans-serif';
      ctx2.fillText(planet.name.toUpperCase(), x, y - r - 26);
      ctx2.fillStyle = '#9db8dd';
      ctx2.font = FONT_SMALL;
      ctx2.fillText(`${kind.label} · ${planet.sites.filter((s) => !s.surveyed).length} site${planet.sites.filter((s) => !s.surveyed).length === 1 ? '' : 's'} left`, x, y - r - 10);
    } else {
      ctx2.fillStyle = 'rgba(220, 235, 255, 0.75)';
      ctx2.font = '700 15px system-ui, sans-serif';
      ctx2.fillText('?', x, y - r - 12);
    }

    // Scan ring while scanning; survey ring + beam while surveying.
    if (state.scanning && state.scanning.planet === planet) {
      const p = state.scanning.progress;
      ctx2.strokeStyle = '#57c8ff';
      ctx2.lineWidth = 2;
      ctx2.beginPath();
      ctx2.arc(x, y, r + 14 + p * 26, 0, Math.PI * 2);
      ctx2.stroke();
      ctx2.beginPath();
      ctx2.arc(x, y, r + 8, -Math.PI / 2, -Math.PI / 2 + p * Math.PI * 2);
      ctx2.strokeStyle = '#ffd34d';
      ctx2.lineWidth = 4;
      ctx2.stroke();
    }
    if (state.surveying && state.surveying.planet === planet) {
      const p = state.surveying.progress;
      const ship = state.ship;
      ctx2.strokeStyle = 'rgba(87, 217, 119, 0.8)';
      ctx2.lineWidth = 2;
      ctx2.beginPath();
      ctx2.moveTo(ship.x - cam.x, ship.y - cam.y);
      ctx2.lineTo(x, y);
      ctx2.stroke();
      ctx2.beginPath();
      ctx2.arc(x, y, r + 10, -Math.PI / 2, -Math.PI / 2 + p * Math.PI * 2);
      ctx2.strokeStyle = '#57d977';
      ctx2.lineWidth = 5;
      ctx2.stroke();
    }
  }

  function drawStation(planet, cam, state) {
    const x = planet.x - cam.x;
    const y = planet.y - cam.y;
    if (x < -120 || x > VIEW_W + 120 || y < -120 || y > VIEW_H + 120) return;
    const t = state.time;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(t * 0.12);
    ctx.strokeStyle = '#8fb8e8';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, 0, 34, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#5a7fb0';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 20, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 4; i += 1) {
      const a = (i * Math.PI) / 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 20, Math.sin(a) * 20);
      ctx.lineTo(Math.cos(a) * 34, Math.sin(a) * 34);
      ctx.stroke();
    }
    ctx.restore();
    const blink = Math.sin(t * 3) > 0;
    ctx.fillStyle = blink ? '#ffd34d' : '#ff5a5a';
    ctx.beginPath();
    ctx.arc(x, y, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#eaf2ff';
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(planet.name.toUpperCase(), x, y - 52);
    ctx.fillStyle = '#9db8dd';
    ctx.font = FONT_SMALL;
    ctx.fillText('DOCK TO REFUEL · 1 cr = 3 fuel', x, y - 36);
    if (state.docked === planet) {
      ctx.fillStyle = '#57d977';
      ctx.font = '700 13px system-ui, sans-serif';
      ctx.fillText('● DOCKED — REFUELLING', x, y + 58);
    }
  }

  function drawRock(rock, cam) {
    const x = rock.x - cam.x;
    const y = rock.y - cam.y;
    if (x < -40 || x > VIEW_W + 40 || y < -40 || y > VIEW_H + 40) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rock.rot);
    ctx.fillStyle = '#7d7468';
    ctx.strokeStyle = '#4a4238';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let i = 0; i < 7; i += 1) {
      const a = (i / 7) * Math.PI * 2;
      const rr = rock.size * (0.75 + 0.25 * Math.sin(rock.seed + i * 2.3));
      if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
      else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function drawShip(state, cam, thrusting) {
    const ship = state.ship;
    const x = ship.x - cam.x;
    const y = ship.y - cam.y;
    ctx.save();
    ctx.translate(x, y);
    // A soft cyan glow so the ship reads against dark space at a glance.
    const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, 30);
    glow.addColorStop(0, 'rgba(87, 200, 255, 0.22)');
    glow.addColorStop(1, 'rgba(87, 200, 255, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.rotate(ship.angle);
    ctx.scale(1.5, 1.5);
    if (thrusting) {
      const flick = 14 + Math.sin(state.time * 42) * 6 + Math.random() * 4;
      const flame = ctx.createLinearGradient(-14, 0, -14 - flick, 0);
      flame.addColorStop(0, 'rgba(255, 220, 120, 0.95)');
      flame.addColorStop(0.5, 'rgba(255, 140, 50, 0.8)');
      flame.addColorStop(1, 'rgba(255, 80, 30, 0)');
      ctx.fillStyle = flame;
      ctx.beginPath();
      ctx.moveTo(-12, -5);
      ctx.lineTo(-14 - flick, 0);
      ctx.lineTo(-12, 5);
      ctx.closePath();
      ctx.fill();
    }
    // KSV Kestrel silhouette: a swept dart with twin pods and a glass cockpit.
    ctx.fillStyle = '#dfe7f2';
    ctx.strokeStyle = '#5a6b85';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(20, 0);
    ctx.lineTo(-8, -13);
    ctx.lineTo(-14, -6);
    ctx.lineTo(-10, 0);
    ctx.lineTo(-14, 6);
    ctx.lineTo(-8, 13);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#2b6cb0';
    ctx.beginPath();
    ctx.ellipse(6, 0, 6, 3.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffd34d';
    ctx.fillRect(-12, -3, 3, 6);
    ctx.restore();

    // Exhaust particles.
    for (const p of state.particles) {
      const a = 1 - p.life / p.max;
      ctx.globalAlpha = Math.max(0, 1 - a);
      ctx.fillStyle = '#ffb347';
      ctx.beginPath();
      ctx.arc(p.x - cam.x, p.y - cam.y, 2.5 * (1 - a * 0.5), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawNavTarget(state, cam) {
    const target = state.target;
    if (!target) return;
    const ref = target.kind === 'planet' ? state.planets[target.index] : state.stations[target.index];
    if (!ref) return;
    const ship = state.ship;
    const tx = ref.x - cam.x;
    const ty = ref.y - cam.y;
    const d = Math.hypot(ref.x - ship.x, ref.y - ship.y);
    ctx.save();
    ctx.setLineDash([8, 8]);
    ctx.strokeStyle = 'rgba(87, 200, 255, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(ship.x - cam.x, ship.y - cam.y);
    ctx.lineTo(tx, ty);
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = '#57c8ff';
    ctx.font = '700 12px system-ui, sans-serif';
    ctx.textAlign = 'left';
    const lx = Math.min(Math.max(tx + 10, 8), VIEW_W - 130);
    const ly = Math.min(Math.max(ty - 10, 16), VIEW_H - 16);
    ctx.fillText(`NAV → ${ref.name.toUpperCase()} · ${Math.round(d)}u`, lx, ly);
  }

  function drawIndicators(state, cam) {
    const ship = state.ship;
    const items = [];
    for (let i = 0; i < state.planets.length; i += 1) {
      const p = state.planets[i];
      if (p.scanned && p.sites.every((s) => s.surveyed)) continue;
      items.push({ x: p.x, y: p.y, label: p.scanned ? p.name : '?', colour: p.scanned ? '#57c8ff' : '#ffd34d' });
    }
    for (const s of state.stations) items.push({ x: s.x, y: s.y, label: 'DOCK', colour: '#57d977' });
    for (const item of items) {
      const sx = item.x - cam.x;
      const sy = item.y - cam.y;
      if (sx > 20 && sx < VIEW_W - 20 && sy > 20 && sy < VIEW_H - 20) continue;
      const cx = Math.min(Math.max(sx, 24), VIEW_W - 24);
      const cy = Math.min(Math.max(sy, 24), VIEW_H - 24);
      const a = Math.atan2(item.y - ship.y, item.x - ship.x);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(a);
      ctx.fillStyle = item.colour;
      ctx.beginPath();
      ctx.moveTo(10, 0);
      ctx.lineTo(-6, -7);
      ctx.lineTo(-6, 7);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = item.colour;
      ctx.font = '700 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(item.label, cx, cy + 22);
    }
  }

  function drawHud(state, screen) {
    const ship = state.ship;
    // Top-left status panel.
    ctx.fillStyle = 'rgba(5, 12, 26, 0.78)';
    ctx.fillRect(12, 12, 300, 140);
    ctx.strokeStyle = 'rgba(90, 130, 190, 0.5)';
    ctx.strokeRect(12.5, 12.5, 300, 140);
    bar(ctx, 22, 22, 280, 22, ship.fuel / SHIP.fuelMax, ship.fuel < 25 ? '#ff5a5a' : '#ff9a3d', 'FUEL', `${Math.round(ship.fuel)}`);
    bar(ctx, 22, 50, 280, 22, ship.hull / SHIP.hullMax, ship.hull < 30 ? '#ff5a5a' : '#57d977', 'HULL', `${Math.round(ship.hull)}`);
    ctx.fillStyle = '#ffd34d';
    ctx.font = '700 17px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`◈ ${Math.floor(state.credits)} cr`, 22, 94);
    ctx.fillStyle = '#dfe9ff';
    ctx.font = FONT_HUD;
    ctx.fillText(`CLOCK  ${clockText(state.clock)}`, 150, 94);
    ctx.fillStyle = '#9db8dd';
    ctx.font = FONT_SMALL;
    const done = state.sitesSurveyed;
    ctx.fillText(`OBJECTIVE — survey ${10} sites  (${done}/10) · ${Math.floor(state.credits)}/400 cr`, 22, 118);
    ctx.fillText(`SCANNER ${state.scanRange}u · hold E to scan & survey`, 22, 138);

    // Flare status, top-right (left of the log panel).
    const flare = state.flare;
    ctx.textAlign = 'right';
    ctx.font = FONT_HUD;
    if (flare.phase === 'warn') {
      ctx.fillStyle = Math.sin(state.time * 8) > 0 ? '#ff5a5a' : '#ffd34d';
      ctx.font = '700 17px system-ui, sans-serif';
      ctx.fillText(`⚠ SOLAR FLARE IN ${Math.ceil(flare.timer)}s — TAKE SHELTER`, VIEW_W - 344, 56);
    } else if (flare.phase === 'flare') {
      ctx.fillStyle = '#ff5a5a';
      ctx.font = '700 17px system-ui, sans-serif';
      ctx.fillText(`☀ SOLAR FLARE — SHELTER! (${Math.ceil(flare.timer)}s)`, VIEW_W - 344, 56);
    }

    // Discovery log, right side.
    const logX = VIEW_W - 332;
    const logW = 320;
    const logH = 296;
    ctx.fillStyle = 'rgba(5, 12, 26, 0.78)';
    ctx.fillRect(logX, 70, logW, logH);
    ctx.strokeStyle = 'rgba(90, 130, 190, 0.5)';
    ctx.strokeRect(logX + 0.5, 70.5, logW, logH);
    ctx.fillStyle = '#ffd34d';
    ctx.font = '700 14px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('DISCOVERY LOG', logX + 12, 92);
    ctx.fillStyle = '#9db8dd';
    ctx.font = FONT_SMALL;
    ctx.fillText(`${state.planetsScanned}/8 planets scanned · ${state.sitesSurveyed} sites surveyed`, logX + 12, 110);
    ctx.font = FONT_LOG;
    let ly = 132;
    const entries = state.log.slice(0, 8);
    if (entries.length === 0) {
      ctx.fillStyle = '#7d93b8';
      ctx.fillText('No discoveries yet.', logX + 12, ly);
      ctx.fillText('Scan a planet (hold E),', logX + 12, ly + 18);
      ctx.fillText('then fly close and survey it.', logX + 12, ly + 36);
    }
    for (const entry of entries) {
      const time = clockText(entry.t);
      ctx.fillStyle = '#7d93b8';
      ctx.fillText(time, logX + 12, ly);
      const words = wrapText(entry.text, 29);
      let lineY = ly;
      for (const word of words.slice(0, 2)) {
        ctx.fillStyle = '#dfe9ff';
        ctx.fillText(word, logX + 68, lineY);
        lineY += 15;
      }
      if (entry.credits > 0) {
        ctx.fillStyle = '#57d977';
        ctx.fillText(`+${entry.credits} cr`, logX + 68, lineY);
        lineY += 15;
      }
      ly = Math.max(lineY + 6, ly + 30);
      if (ly > 70 + logH - 18) break;
    }

    // Bottom hint bar.
    ctx.fillStyle = 'rgba(5, 12, 26, 0.66)';
    ctx.fillRect(12, VIEW_H - 34, 560, 22);
    ctx.fillStyle = '#9db8dd';
    ctx.font = FONT_SMALL;
    ctx.textAlign = 'left';
    ctx.fillText('W/↑ thrust · A D steer · S brake · hold E scan/survey · click planet to set NAV · P pause · M mute', 20, VIEW_H - 19);

    // Context prompts, bottom centre.
    if (state.docked) {
      prompt(`DOCKED at ${state.docked.name} — refuelling & repairs for credits`, '#57d977');
    } else if (state.surveying) {
      prompt(`SURVEYING ${state.surveying.site.label} on ${state.surveying.planet.name} — ${Math.round(state.surveying.progress * 100)}%`, '#57d977');
    } else if (state.scanning) {
      prompt(`SCANNING ${state.scanning.planet.name} — ${Math.round(state.scanning.progress * 100)}%`, '#57c8ff');
    } else if (ship.fuel < 25 && ship.fuel > 0) {
      prompt('LOW FUEL — dock at a station (green marker)', '#ff5a5a');
    }

    function prompt(text, colour) {
      ctx.font = '700 15px system-ui, sans-serif';
      const w = ctx.measureText(text).width + 28;
      ctx.fillStyle = 'rgba(5, 12, 26, 0.82)';
      ctx.fillRect((VIEW_W - w) / 2, VIEW_H - 64, w, 30);
      ctx.strokeStyle = colour;
      ctx.strokeRect((VIEW_W - w) / 2 + 0.5, VIEW_H - 63.5, w, 30);
      ctx.fillStyle = colour;
      ctx.textAlign = 'center';
      ctx.fillText(text, VIEW_W / 2, VIEW_H - 44);
    }
  }

  function wrapText(text, maxChars) {
    const words = text.split(' ');
    const lines = [];
    let line = '';
    for (const word of words) {
      if ((line + ' ' + word).trim().length > maxChars && line.length > 0) {
        lines.push(line);
        line = word;
      } else {
        line = (line + ' ' + word).trim();
      }
    }
    if (line.length > 0) lines.push(line);
    return lines;
  }

  function drawTitle(state, best) {
    ctx.fillStyle = 'rgba(3, 6, 16, 0.62)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd34d';
    ctx.font = '700 20px system-ui, sans-serif';
    ctx.fillText('M A K E . F U N   P R E S E N T S', VIEW_W / 2, 128);
    ctx.fillStyle = '#f2f6ff';
    ctx.font = FONT_TITLE;
    ctx.fillText('KESTREL SURVEY', VIEW_W / 2, 208);
    ctx.fillStyle = '#9db8dd';
    ctx.font = '400 21px system-ui, sans-serif';
    ctx.fillText('A deep-field expedition in the Vela Drift', VIEW_W / 2, 248);
    ctx.fillStyle = '#dfe9ff';
    ctx.font = '400 16px system-ui, sans-serif';
    const lines = [
      'Pilot the survey vessel KSV Kestrel across a living star map.',
      'Scan planets, fly in close and survey their sites — minerals, relics,',
      'life signs and anomalies — and log every discovery before the 8:00 clock runs out.',
      'Fuel is life: thrust spends it, stations sell it back. Flares burn the careless.',
    ];
    lines.forEach((line, i) => ctx.fillText(line, VIEW_W / 2, 300 + i * 26));
    ctx.fillStyle = '#57c8ff';
    ctx.font = '600 16px system-ui, sans-serif';
    ctx.fillText('W / ↑ thrust    A D steer    S brake    hold E scan & survey    click a planet to set NAV', VIEW_W / 2, 440);
    ctx.fillStyle = '#ffd34d';
    ctx.font = '700 20px system-ui, sans-serif';
    ctx.fillText(Math.sin(state.time * 3) > -0.2 ? '▶  PRESS ENTER OR CLICK TO LAUNCH' : 'PRESS ENTER OR CLICK TO LAUNCH', VIEW_W / 2, 500);
    if (best > 0) {
      ctx.fillStyle = '#9db8dd';
      ctx.font = FONT_HUD;
      ctx.fillText(`Best expedition: ${best} credits`, VIEW_W / 2, 540);
    }
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(3, 6, 16, 0.66)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f2f6ff';
    ctx.font = FONT_TITLE;
    ctx.fillText('PAUSED', VIEW_W / 2, VIEW_H / 2 - 10);
    ctx.fillStyle = '#9db8dd';
    ctx.font = '400 18px system-ui, sans-serif';
    ctx.fillText('Press P to resume · M to mute', VIEW_W / 2, VIEW_H / 2 + 32);
  }

  function drawOver(state, best) {
    ctx.fillStyle = 'rgba(3, 6, 16, 0.9)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    const title = state.endReason === 'victory'
      ? 'EXPEDITION COMPLETE — QUOTA MET'
      : state.endReason === 'complete'
        ? 'EXPEDITION COMPLETE'
        : state.endReason === 'destroyed'
          ? 'KESTREL LOST'
          : 'ADRIFT — OUT OF FUEL';
    const colour = state.endReason === 'victory' ? '#57d977' : state.endReason === 'complete' ? '#ffd34d' : '#ff5a5a';
    ctx.textAlign = 'center';
    ctx.fillStyle = colour;
    ctx.font = '700 44px system-ui, sans-serif';
    ctx.fillText(title, VIEW_W / 2, 150);
    const stats = [
      ['Sites surveyed', `${state.sitesSurveyed} / 10`],
      ['Planets scanned', `${state.planetsScanned} / 8`],
      ['Credits earned', `${state.creditsEarned} cr`],
      ['Final balance', `${Math.floor(state.credits)} cr`],
      ['Distance flown', `${Math.round(state.distanceFlown / 100) / 10}k u`],
      ['Solar flares weathered', `${state.flare.count}`],
    ];
    ctx.font = '400 19px system-ui, sans-serif';
    stats.forEach(([label, value], i) => {
      const y = 215 + i * 34;
      ctx.fillStyle = '#9db8dd';
      ctx.textAlign = 'right';
      ctx.fillText(label, VIEW_W / 2 - 12, y);
      ctx.fillStyle = '#f2f6ff';
      ctx.textAlign = 'left';
      ctx.fillText(value, VIEW_W / 2 + 12, y);
    });
    // Last three log lines as the expedition record.
    ctx.fillStyle = '#ffd34d';
    ctx.font = '700 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('— EXPEDITION RECORD —', VIEW_W / 2, 470);
    ctx.font = FONT_LOG;
    ctx.fillStyle = '#dfe9ff';
    state.log.slice(0, 3).forEach((entry, i) => {
      ctx.fillText(`${clockText(entry.t)}  ${entry.text}`, VIEW_W / 2, 496 + i * 20);
    });
    ctx.fillStyle = '#ffd34d';
    ctx.font = '700 19px system-ui, sans-serif';
    ctx.fillText('PRESS R FOR A NEW EXPEDITION', VIEW_W / 2, 590);
    if (best > 0) {
      ctx.fillStyle = '#9db8dd';
      ctx.font = FONT_HUD;
      ctx.fillText(`Best expedition: ${best} credits`, VIEW_W / 2, 622);
    }
  }

  function draw(state, screen, best, thrusting) {
    const cam = camera(state);
    drawBackground(cam, state);
    drawStar(cam, state);
    for (const planet of state.planets) drawPlanet(ctx, planet, cam, state);
    for (const station of state.stations) drawStation(station, cam, state);
    for (const rock of state.rocks) {
      if (rock.active) drawRock(rock, cam);
    }
    drawNavTarget(state, cam);
    drawShip(state, cam, thrusting && screen === SCREEN_PLAY);
    if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) {
      drawIndicators(state, cam);
      drawHud(state, screen);
    }
    if (screen === SCREEN_TITLE) drawTitle(state, best);
    else if (screen === SCREEN_PAUSED) drawPaused();
    else if (screen === SCREEN_OVER) drawOver(state, best);
  }

  return { draw };
}
