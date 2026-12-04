// Tuning and fixed data for Kestrel Survey: every number the world, renderer and
// screenshots agree on lives here, so a balance change is one edit in one place.
export const STEP = 1 / 60;
export const VIEW_W = 1280;
export const VIEW_H = 720;
export const WORLD_W = 3400;
export const WORLD_H = 2200;
export const STAR = { x: WORLD_W / 2, y: WORLD_H / 2, radius: 92 };

export const SHIP = {
  radius: 14,
  thrust: 300,
  turn: 3.4,
  brake: 240,
  maxSpeed: 430,
  fuelDrainThrust: 1.8,
  fuelDrainBrake: 1.1,
  fuelMax: 120,
  hullMax: 100,
};

export const MISSION_SECONDS = 480; // 8:00 on the mission clock
export const START_CREDITS = 60;
export const SCAN_RANGE_BASE = 620;
export const SCAN_SECONDS = 2.0;
export const SURVEY_SECONDS = 3.2;
export const SURVEY_RANGE = 78; // beyond a planet's edge
export const REFUEL_RATE = 3; // 1 credit buys 3 fuel
export const REPAIR_RATE = 2; // 1 credit buys 2 hull
export const VICTORY_SITES = 10; // sites surveyed when the clock ends
export const VICTORY_CREDITS = 400;

export const FLARE_PERIOD = 78; // seconds between solar flares
export const FLARE_WARN = 6; // warning seconds before a flare
export const FLARE_LENGTH = 10; // flare seconds
export const FLARE_HULL_DRAIN = 1.2; // hull per second in open space during a flare
export const SHELTER_RANGE = 300; // within this of a planet or station you are safe

// Planet kinds: palette, site kinds they can hold and the words the log uses for them.
export const PLANET_KINDS = {
  terran: { label: 'Terran', sky: '#7ec8e3', land: '#4da96b', accent: '#e8d27a', sites: ['lifesigns', 'mineral', 'relic'] },
  ocean: { label: 'Ocean', sky: '#4f9fd8', land: '#2f6fb2', accent: '#9fd8ff', sites: ['lifesigns', 'mineral', 'anomaly'] },
  desert: { label: 'Desert', sky: '#e0a458', land: '#c98a3d', accent: '#f2d49b', sites: ['mineral', 'relic', 'anomaly'] },
  ice: { label: 'Ice', sky: '#cfe8f5', land: '#8fb8cc', accent: '#ffffff', sites: ['mineral', 'anomaly', 'lifesigns'] },
  volcanic: { label: 'Volcanic', sky: '#e05a2b', land: '#7a2d16', accent: '#ffb347', sites: ['mineral', 'relic', 'anomaly'] },
  gas: { label: 'Gas Giant', sky: '#d8b98a', land: '#b98a4f', accent: '#f5e3c0', sites: ['mineral', 'anomaly', 'relic'] },
  barren: { label: 'Barren', sky: '#a89f96', land: '#6e655c', accent: '#d8cfc4', sites: ['mineral', 'relic', 'anomaly'] },
  anomaly: { label: 'Anomaly World', sky: '#b678e0', land: '#5a2d8a', accent: '#e0b3ff', sites: ['anomaly', 'relic', 'lifesigns'] },
};
export const PLANET_NAMES = ['Aurelia', 'Thale', 'Vireo', 'Kessho', 'Nadir', 'Pell', 'Sable', 'Ivo'];
export const PLANET_KIND_ORDER = ['terran', 'ocean', 'desert', 'ice', 'volcanic', 'gas', 'barren', 'anomaly'];

// What a surveyed site is worth, and what it does to the next move.
export const SITE_KINDS = {
  mineral: { label: 'Mineral Deposit', credits: [18, 34], verb: 'Rich veins logged. Ore assay filed.' },
  relic: { label: 'Alien Relic', credits: [28, 44], verb: 'Relic recovered. Scanner range +150.' },
  lifesigns: { label: 'Life Signs', credits: [40, 62], verb: 'Biosignatures confirmed. Science division pays well.' },
  anomaly: { label: 'Anomaly', credits: [24, 40], verb: 'Anomaly charted. A derelict echo marks the far rim.' },
};
export const RELIC_SCAN_BONUS = 150;

export const STATIONS = [
  { name: 'Harborlight Station', x: 420, y: 420 },
  { name: 'Wayfarer Dock', x: WORLD_W - 420, y: WORLD_H - 420 },
];

export const HINTS = [
  'A faint echo answers from the far rim.',
  'Old beacon static — something else is out there.',
  'Survey data points rimward. Follow it.',
  'The long-range array caught a glint beyond this orbit.',
];
