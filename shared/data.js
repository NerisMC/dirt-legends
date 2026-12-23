// JavaScript ES module / Node 18+ and browsers / catalog, maps and physics shared by server and client
export const MODES = { tag: 'TAG', infection: 'INFECTION', casual: 'CASUAL' };
export const MAX_PLAYERS = 10;
export const ROUND_SECONDS = 90;

export const HATS = [
  { id: 'none', name: 'No hat', price: 0 },
  { id: 'party', name: 'Party hat', price: 50 },
  { id: 'top', name: 'Top hat', price: 120 },
  { id: 'propeller', name: 'Propeller cap', price: 180 },
  { id: 'horns', name: 'Horns', price: 250 },
  { id: 'halo', name: 'Halo', price: 300 },
  { id: 'crown', name: 'Crown', price: 400 },
];
export const FACES = [
  { id: 'none', name: 'No face item', price: 0 },
  { id: 'nose', name: 'Clown nose', price: 60 },
  { id: 'patch', name: 'Eye patch', price: 70 },
  { id: 'shades', name: 'Shades', price: 80 },
  { id: 'stache', name: 'Mustache', price: 110 },
];
// five monster tiers; higher tiers run a little faster while monster
export const MONSTERS = [
  { id: 0, name: 'Gloop', price: 0, color: 0x62d26f, speed: 1.0 },
  { id: 1, name: 'Spike', price: 200, color: 0xe0554a, speed: 1.05 },
  { id: 2, name: 'Wraith', price: 500, color: 0x8f7bd6, speed: 1.1 },
  { id: 3, name: 'Brute', price: 900, color: 0xd98a2b, speed: 1.15 },
  { id: 4, name: 'Overlord', price: 1500, color: 0x111111, speed: 1.2 },
];
export const MAP_NAMES = ['Meadow', 'Pillars', 'Canyon', 'Towers', 'Skyline'];

export const hatIds = new Set(HATS.map((h) => h.id));
export const faceIds = new Set(FACES.map((h) => h.id));

export const MOD_LIMITS = { armMin: 0.75, armMax: 2.5, speedMin: 1, speedMax: 3 };

function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
}

/** Deterministic map for level 1..5. Boxes are {c:[x,y,z], s:[w,h,d], col}. Ground top is y = 0. */
export function genMap(level) {
  const L = Math.max(1, Math.min(5, level | 0));
  const r = rng(1000 + L * 77);
  const boxes = [{ c: [0, -0.5, 0], s: [70, 1, 70], col: 0x2d4a33 }];
  const wall = 35;
  boxes.push({ c: [0, 4, -wall], s: [70, 8, 1], col: 0x1d2433 }, { c: [0, 4, wall], s: [70, 8, 1], col: 0x1d2433 });
  boxes.push({ c: [-wall, 4, 0], s: [1, 8, 70], col: 0x1d2433 }, { c: [wall, 4, 0], s: [1, 8, 70], col: 0x1d2433 });
  const count = 8 + L * 5;
  const maxH = 1.2 + L * 1.3;
  for (let i = 0; i < count; i++) {
    const ang = r() * Math.PI * 2;
    const rad = 4 + r() * 25;
    const w = 1.5 + r() * (L <= 2 ? 4 : 2.5);
    const d = 1.5 + r() * (L <= 2 ? 4 : 2.5);
    const h = 0.6 + r() * maxH + (L >= 4 && i % 5 === 0 ? 3 : 0);
    const x = Math.cos(ang) * rad;
    const z = Math.sin(ang) * rad;
    boxes.push({ c: [x, h / 2, z], s: [w, h, d], col: i % 2 ? 0x3b4a6b : 0x56456b });
  }
  // low stepping blocks so every level is climbable from the ground
  for (let i = 0; i < 6; i++) boxes.push({ c: [-6 + i * 2.4, 0.3 + (i % 3) * 0.3, 6], s: [2, 0.6 + (i % 3) * 0.6, 2], col: 0x4a5d3a });
  const spawns = [];
  for (let i = 0; i < MAX_PLAYERS; i++) {
    const a = (i / MAX_PLAYERS) * Math.PI * 2;
    spawns.push([Math.cos(a) * 3, 0.05, Math.sin(a) * 3 - 10]);
  }
  return { name: MAP_NAMES[L - 1], level: L, boxes, spawns, bound: 33 };
}

// ---------- physics (player = upright box, feet at pos.y) ----------
export const BODY = { half: 0.28, height: 1.7, gravity: 18, jump: 6.2, step: 0.35 };

function hits(p, b) {
  return (
    p[0] + BODY.half > b.c[0] - b.s[0] / 2 && p[0] - BODY.half < b.c[0] + b.s[0] / 2 &&
    p[2] + BODY.half > b.c[2] - b.s[2] / 2 && p[2] - BODY.half < b.c[2] + b.s[2] / 2 &&
    p[1] + BODY.height > b.c[1] - b.s[1] / 2 && p[1] < b.c[1] + b.s[1] / 2
  );
}

/** Moves pos by vel*dt with axis-separated collision. Mutates pos/vel. Returns true if standing. */
export function stepBody(pos, vel, dt, boxes, flying = false) {
  let ground = false;
  for (const axis of [0, 2]) {
    pos[axis] += vel[axis] * dt;
    for (const b of boxes) {
      if (!hits(pos, b)) continue;
      const top = b.c[1] + b.s[1] / 2;
      if (top - pos[1] <= BODY.step && vel[1] <= 0) { pos[1] = top; continue; } // auto-step small ledges
      const side = vel[axis] > 0 ? b.c[axis] - b.s[axis] / 2 - BODY.half : b.c[axis] + b.s[axis] / 2 + BODY.half;
      pos[axis] = side;
      vel[axis] = 0;
    }
  }
  if (!flying) vel[1] -= BODY.gravity * dt;
  pos[1] += vel[1] * dt;
  for (const b of boxes) {
    if (!hits(pos, b)) continue;
    if (vel[1] <= 0) { pos[1] = b.c[1] + b.s[1] / 2; ground = true; } else { pos[1] = b.c[1] - b.s[1] / 2 - BODY.height; }
    vel[1] = 0;
  }
  return ground;
}
