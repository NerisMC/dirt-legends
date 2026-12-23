// JavaScript ES module / WebXR (Meta Quest Browser) + desktop fallback / JIMOTHY client: hub, shop, mirror, stand, lobbies, rounds
import * as THREE from './vendor/three.module.js';
import {
  HATS, FACES, MONSTERS, MODES, MAP_NAMES, MOD_LIMITS, genMap, stepBody, BODY,
} from '../shared/data.js';

// ---------------------------------------------------------------- save
const SAVE_KEY = 'jimothy_vr_save_v1';
const defaults = () => ({
  coins: 100, name: 'Player' + Math.floor(100 + Math.random() * 900),
  owned: { hat: ['none'], face: ['none'], mon: [0] },
  eq: { hat: 'none', face: 'none', mon: 0 },
  mods: { fly: false, speed: 1, arm: 1, jump: 1 },
  sel: { mode: 'tag', level: 1 },
});
let save = defaults();
try { save = Object.assign(defaults(), JSON.parse(localStorage.getItem(SAVE_KEY) || '{}')); } catch { /* keep defaults */ }
const persist = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch { /* private mode */ } };

// ---------------------------------------------------------------- three setup
const $ = (id) => document.getElementById(id);
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType('local-floor');
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const HUB_SKY = new THREE.Color(0x0a1224);
scene.background = HUB_SKY;
const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.05, 200);
const rig = new THREE.Group();
rig.add(camera);
scene.add(rig);
camera.position.set(0, 1.6, 0);
scene.add(new THREE.HemisphereLight(0xbfd4ff, 0x2a2f45, 1.1));
const sun = new THREE.DirectionalLight(0xffffff, 1.4);
sun.position.set(8, 14, 6);
scene.add(sun);

addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
});

// ---------------------------------------------------------------- helpers
const mat = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, ...o });
const basic = (c) => new THREE.MeshBasicMaterial({ color: c });
function mesh(geo, m, x = 0, y = 0, z = 0) { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); return o; }
let audioCtx = null;
function beep(freq = 660, dur = 0.12, type = 'square', vol = 0.05) {
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const o = audioCtx.createOscillator(); const g = audioCtx.createGain();
    o.type = type; o.frequency.value = freq; g.gain.value = vol;
    o.connect(g); g.connect(audioCtx.destination); o.start(); o.stop(audioCtx.currentTime + dur);
  } catch { /* audio not allowed yet */ }
}

// ---------------------------------------------------------------- cosmetics
function buildHat(id) {
  const g = new THREE.Group();
  const top = 0.12;
  if (id === 'party') g.add(mesh(new THREE.ConeGeometry(0.08, 0.22, 16), mat(0xff4fa8), 0, top + 0.1, 0));
  else if (id === 'top') { g.add(mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.2, 16), mat(0x111111), 0, top + 0.1, 0)); g.add(mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.02, 20), mat(0x111111), 0, top, 0)); }
  else if (id === 'propeller') { g.add(mesh(new THREE.SphereGeometry(0.1, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat(0x3b82f6), 0, top - 0.01, 0)); const b = mesh(new THREE.BoxGeometry(0.28, 0.01, 0.04), mat(0xffd34d), 0, top + 0.1, 0); b.userData.spin = true; g.add(b); g.add(mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.1, 6), mat(0x888888), 0, top + 0.05, 0)); }
  else if (id === 'horns') for (const s of [-1, 1]) { const h = mesh(new THREE.ConeGeometry(0.035, 0.18, 10), mat(0xeeeeee), s * 0.09, top + 0.06, 0); h.rotation.z = -s * 0.45; g.add(h); }
  else if (id === 'halo') g.add(mesh(new THREE.TorusGeometry(0.11, 0.012, 8, 28), new THREE.MeshBasicMaterial({ color: 0xffe066 }), 0, top + 0.12, 0)).rotation.x = Math.PI / 2;
  else if (id === 'crown') { g.add(mesh(new THREE.CylinderGeometry(0.105, 0.1, 0.07, 18, 1, true), mat(0xffc93c, { side: THREE.DoubleSide }), 0, top + 0.03, 0)); for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; g.add(mesh(new THREE.ConeGeometry(0.02, 0.07, 6), mat(0xffc93c), Math.cos(a) * 0.1, top + 0.095, Math.sin(a) * 0.1)); } }
  return g;
}
function buildFace(id) {
  const g = new THREE.Group();
  if (id === 'nose') g.add(mesh(new THREE.SphereGeometry(0.035, 12, 10), mat(0xe53935), 0, -0.01, -0.14));
  else if (id === 'patch') { g.add(mesh(new THREE.BoxGeometry(0.06, 0.05, 0.02), mat(0x111111), 0.05, 0.03, -0.125)); g.add(mesh(new THREE.BoxGeometry(0.2, 0.008, 0.02), mat(0x111111), 0, 0.07, -0.1)).rotation.z = 0.2; }
  else if (id === 'shades') g.add(mesh(new THREE.BoxGeometry(0.22, 0.045, 0.03), mat(0x0a0a0a), 0, 0.03, -0.125));
  else if (id === 'stache') g.add(mesh(new THREE.BoxGeometry(0.11, 0.022, 0.03), mat(0x5a3b1e), 0, -0.04, -0.13));
  return g;
}

// ---------------------------------------------------------------- avatar
const up = new THREE.Vector3(0, 1, 0);
function stretch(m, a, b, r = 1) {
  const d = new THREE.Vector3().subVectors(b, a);
  const len = d.length();
  m.visible = len > 1e-4;
  if (!m.visible) return;
  m.position.copy(a).addScaledVector(d, 0.5);
  m.quaternion.setFromUnitVectors(up, d.normalize());
  m.scale.set(r, len, r);
}
class Avatar {
  constructor() {
    this.group = new THREE.Group();
    this.skin = mat(0x6ec6ff);
    this.head = new THREE.Group();
    this.head.add(mesh(new THREE.SphereGeometry(0.13, 20, 14), this.skin));
    this.eyeMat = basic(0xffffff);
    for (const s of [-1, 1]) { this.head.add(mesh(new THREE.SphereGeometry(0.03, 8, 8), this.eyeMat, s * 0.05, 0.03, -0.112)); this.head.add(mesh(new THREE.SphereGeometry(0.014, 8, 8), basic(0x101010), s * 0.05, 0.03, -0.138)); }
    this.cos = new THREE.Group();
    this.head.add(this.cos);
    this.spikes = new THREE.Group();
    this.head.add(this.spikes);
    this.body = mesh(new THREE.CylinderGeometry(0.13, 0.1, 0.5, 14), this.skin);
    const handGeo = new THREE.SphereGeometry(0.06, 12, 10);
    this.handL = mesh(handGeo, this.skin); this.handR = mesh(handGeo, this.skin);
    const armGeo = new THREE.CylinderGeometry(0.02, 0.02, 1, 8);
    this.armL = mesh(armGeo, this.skin); this.armR = mesh(armGeo, this.skin);
    this.group.add(this.head, this.body, this.handL, this.handR, this.armL, this.armR);
    this.full = true;
    this.look = '';
  }
  setFull(v) { this.full = v; this.head.visible = v; this.body.visible = v; }
  setLook({ hat, face, mon, monster, immune, id = 0 }) {
    const key = [hat, face, mon, monster, id].join('|');
    if (key !== this.look) {
      this.look = key;
      this.cos.clear();
      this.cos.add(buildHat(hat), buildFace(face));
      this.spikes.clear();
      const base = monster ? MONSTERS[mon]?.color ?? 0x62d26f : new THREE.Color().setHSL((id * 0.137) % 1, 0.6, 0.6).getHex();
      this.skin.color.setHex(base);
      this.eyeMat.color.setHex(monster ? 0xff2d2d : 0xffffff);
      if (monster) {
        const n = 3 + (mon | 0) * 2;
        for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; const s = mesh(new THREE.ConeGeometry(0.025, 0.07 + mon * 0.015, 6), mat(0xffffff), Math.cos(a) * 0.1, 0.1, Math.sin(a) * 0.1); s.rotation.set(Math.sin(a) * 0.6, 0, -Math.cos(a) * 0.6); this.spikes.add(s); }
      }
    }
    this.skin.transparent = !!immune;
    this.skin.opacity = immune ? 0.45 : 1;
  }
  update(h, l, r, yaw) {
    this.head.position.copy(h);
    this.head.rotation.y = yaw;
    const chest = new THREE.Vector3(h.x, h.y - 0.42, h.z);
    this.body.position.copy(chest);
    this.body.rotation.y = yaw;
    const sh = (s) => new THREE.Vector3(h.x + Math.cos(yaw) * 0.2 * s, h.y - 0.3, h.z - Math.sin(yaw) * 0.2 * s);
    this.handL.position.copy(l); this.handR.position.copy(r);
    stretch(this.armL, sh(-1), l); stretch(this.armR, sh(1), r);
    for (const c of this.cos.children) c.traverse((o) => { if (o.userData.spin) o.rotation.y += 0.5; });
  }
}

function labelSprite(text, color = '#ffffff') {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const x = c.getContext('2d'); x.font = 'bold 34px monospace'; x.textAlign = 'center'; x.fillStyle = 'rgba(0,0,0,.55)';
  x.fillRect(0, 8, 256, 48); x.fillStyle = color; x.fillText(text, 128, 45);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true }));
  s.scale.set(0.5, 0.125, 1);
  return s;
}

// ---------------------------------------------------------------- UI panels (canvas textures, ray-clickable)
const interactables = [];
class Panel {
  constructor(w, h, cw, ch, render) {
    this.cw = cw; this.ch = ch; this.render = render; this.buttons = []; this.hover = -1; this.dirty = true;
    this.canvas = document.createElement('canvas'); this.canvas.width = cw; this.canvas.height = ch;
    this.ctx = this.canvas.getContext('2d');
    this.tex = new THREE.CanvasTexture(this.canvas); this.tex.colorSpace = THREE.SRGBColorSpace;
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, toneMapped: false, side: THREE.DoubleSide }));
    this.mesh.userData.panel = this;
    interactables.push(this.mesh);
  }
  button(x, y, w, h, label, onClick, { active = false, disabled = false, size = 30 } = {}) {
    const i = this.buttons.length;
    this.buttons.push({ x, y, w, h, label, onClick, disabled });
    const c = this.ctx;
    c.fillStyle = disabled ? '#141a28' : active ? '#0e5a66' : this.hover === i ? '#1d3350' : '#1a2236';
    c.strokeStyle = disabled ? '#2a3350' : '#00e5ff'; c.lineWidth = active ? 5 : 2;
    c.beginPath(); c.roundRect(x, y, w, h, 14); c.fill(); c.stroke();
    c.fillStyle = disabled ? '#5a6480' : '#e6f0ff'; c.font = `bold ${size}px monospace`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(label, x + w / 2, y + h / 2 + 2);
  }
  text(s, x, y, size = 30, color = '#e6f0ff', align = 'left') {
    const c = this.ctx; c.fillStyle = color; c.font = `bold ${size}px monospace`; c.textAlign = align; c.textBaseline = 'middle'; c.fillText(s, x, y);
  }
  redraw() {
    const c = this.ctx;
    c.clearRect(0, 0, this.cw, this.ch);
    c.fillStyle = 'rgba(9,11,20,.94)'; c.beginPath(); c.roundRect(0, 0, this.cw, this.ch, 28); c.fill();
    c.strokeStyle = 'rgba(0,229,255,.5)'; c.lineWidth = 5; c.stroke();
    this.buttons = [];
    this.render(this);
    this.tex.needsUpdate = true;
    this.dirty = false;
  }
  indexAt(uv) {
    const px = uv.x * this.cw; const py = (1 - uv.y) * this.ch;
    return this.buttons.findIndex((b) => px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h);
  }
  setHover(i) { if (i !== this.hover) { this.hover = i; this.dirty = true; } }
  click(i) { const b = this.buttons[i]; if (b && !b.disabled) { beep(880, 0.06); b.onClick(); } }
}
const panels = [];
const mk = (w, h, cw, ch, render) => { const p = new Panel(w, h, cw, ch, render); panels.push(p); return p; };
const dirtyAll = () => panels.forEach((p) => { p.dirty = true; });

// ---------------------------------------------------------------- game state
const net = { ws: null, id: 0, ready: false };
const game = { room: null, phase: 'hub', left: 0, chat: [], status: '', code: '', players: new Map(), mapGroup: null, boxes: [], role: 'survivor', immune: false };
const me = { pos: [0, 0, 0], vel: [0, 0, 0], yaw: 0, pitch: 0, ground: false };
const tryOn = { hat: null, face: null };

const look = () => ({ hat: tryOn.hat ?? save.eq.hat, face: tryOn.face ?? save.eq.face, mon: save.eq.mon });
const modsAllowed = () => !game.room || game.room.modded;
const mods = () => (modsAllowed() ? save.mods : { fly: false, speed: 1, arm: 1, jump: 1 });
function sendLook() { wsSend({ t: 'look', name: save.name, hat: save.eq.hat, face: save.eq.face, mon: save.eq.mon }); }

// self avatar (hands + arms always, full body only in mirror)
const selfAv = new Avatar();
selfAv.setFull(false);
scene.add(selfAv.group);

// ---------------------------------------------------------------- hub world
const hub = new THREE.Group();
scene.add(hub);
{
  hub.add(mesh(new THREE.CylinderGeometry(35, 35, 1, 48), mat(0x1b2236), 0, -0.5, 0));
  const ring = mesh(new THREE.TorusGeometry(8, 0.05, 8, 64), basic(0x00e5ff), 0, 0.03, 0); ring.rotation.x = Math.PI / 2; hub.add(ring);
  const title = labelSprite('J I M O T H Y', '#00e5ff'); title.scale.set(3, 0.75, 1); title.position.set(0, 4.2, -7); hub.add(title);
}
const HUB_BOXES = [{ c: [0, -0.5, 0], s: [70, 1, 70], col: 0 }];
const place = (obj, x, y, z) => { obj.position.set(x, y, z); obj.lookAt(0, y, 0); hub.add(obj); };

// PLAY panel
let code = '';
let online = false;
fetch('/health').then((r) => { online = r.ok; dirtyAll(); }).catch(() => {});
const playPanel = mk(1.7, 1.6, 1024, 960, (p) => {
  p.text('PLAY', 40, 50, 44, '#00e5ff');
  p.text(`coins ${save.coins}`, 984, 50, 30, '#ffc93c', 'right');
  p.text('MODE', 40, 130, 26, '#7f8ca8');
  Object.entries(MODES).forEach(([k, v], i) => p.button(180 + i * 270, 95, 255, 70, v, () => { save.sel.mode = k; persist(); dirtyAll(); }, { active: save.sel.mode === k }));
  p.text('LEVEL', 40, 225, 26, '#7f8ca8');
  for (let l = 1; l <= 5; l++) p.button(180 + (l - 1) * 160, 190, 145, 70, String(l), () => { save.sel.level = l; persist(); dirtyAll(); }, { active: save.sel.level === l });
  p.text(`${MAP_NAMES[save.sel.level - 1]} · ${save.sel.mode === 'tag' ? 'tagged player becomes the monster' : save.sel.mode === 'infection' ? 'tagged players join the monsters' : 'no monster, just hang out'}`, 40, 295, 22, '#7f8ca8');
  p.button(40, 325, 944, 80, 'PLAY VS BOTS  (offline, mods on)', () => startLocal(), { size: 30, active: true });
  if (online) {
    p.button(40, 420, 300, 80, 'QUICK MATCH', () => joinFlow({ t: 'quick' }), { size: 28 });
    p.button(362, 420, 300, 80, 'PRIVATE', () => joinFlow({ t: 'create', modded: false }), { size: 28 });
    p.button(684, 420, 300, 80, 'MODDED', () => joinFlow({ t: 'create', modded: true }), { size: 28 });
    p.text('JOIN WITH CODE', 40, 545, 26, '#7f8ca8');
    p.text(code.padEnd(4, '_').split('').join(' '), 400, 545, 44, '#e6f0ff');
    const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'CLR', '0', 'JOIN'];
    keys.forEach((k, i) => {
      const x = 280 + (i % 3) * 170; const y = 575 + Math.floor(i / 3) * 78;
      p.button(x, y, 160, 70, k, () => {
        if (k === 'CLR') code = ''; else if (k === 'JOIN') joinFlow({ t: 'join', code }); else if (code.length < 4) code += k;
        dirtyAll();
      }, { size: 28 });
    });
  } else p.text('online lobbies: no server on this page', 512, 470, 24, '#7f8ca8', 'center');
  p.text(game.status, 512, 925, 24, '#00e5ff', 'center');
});
place(playPanel.mesh, -3.9, 1.7, -3.8);

// SHOP panel
let shopTab = 'hat';
const shopPanel = mk(1.7, 1.45, 1024, 870, (p) => {
  p.text('SHOP', 40, 50, 44, '#00e5ff');
  p.text(`coins ${save.coins}`, 984, 50, 30, '#ffc93c', 'right');
  [['hat', 'HATS'], ['face', 'FACE'], ['mon', 'MONSTERS']].forEach(([k, n], i) => p.button(40 + i * 320, 90, 300, 70, n, () => { shopTab = k; dirtyAll(); }, { active: shopTab === k }));
  const list = shopTab === 'hat' ? HATS : shopTab === 'face' ? FACES : MONSTERS;
  list.forEach((it, i) => {
    const y = 185 + i * 90;
    const owned = save.owned[shopTab].includes(it.id);
    const eq = save.eq[shopTab] === it.id;
    if (shopTab === 'mon') { p.ctx.fillStyle = '#' + it.color.toString(16).padStart(6, '0'); p.ctx.beginPath(); p.ctx.arc(70, y + 35, 26, 0, 7); p.ctx.fill(); }
    p.text(it.name + (shopTab === 'mon' ? `  speed x${it.speed.toFixed(2)}` : ''), shopTab === 'mon' ? 115 : 50, y + 35, 28);
    p.text(it.price ? `${it.price}c` : 'free', 640, y + 35, 26, '#ffc93c');
    const label = eq ? 'EQUIPPED' : owned ? 'EQUIP' : save.coins >= it.price ? 'BUY' : 'NEED MORE';
    p.button(760, y, 230, 70, label, () => {
      if (!owned) { if (save.coins < it.price) return; save.coins -= it.price; save.owned[shopTab].push(it.id); }
      save.eq[shopTab] = it.id; tryOn.hat = tryOn.face = null; persist(); sendLook(); refreshSelf(); dirtyAll();
    }, { disabled: eq || (!owned && save.coins < it.price), size: 26 });
  });
  p.text('monster look shows when you are the monster', 512, 835, 22, '#7f8ca8', 'center');
});
place(shopPanel.mesh, 0, 1.7, -5.2);

// MODS panel (free)
const modsPanel = mk(1.7, 1.45, 1024, 870, (p) => {
  p.text('MODS  (free)', 40, 50, 44, '#00e5ff');
  p.text(modsAllowed() ? 'active here' : 'OFF in public rooms', 984, 50, 26, modsAllowed() ? '#62d26f' : '#e0554a', 'right');
  const row = (y, name, val, dec, inc, reset) => {
    p.text(name, 40, y + 35, 28); p.text(val, 560, y + 35, 30, '#00e5ff', 'center');
    p.button(400, y, 80, 70, '-', dec, { size: 36 }); p.button(640, y, 80, 70, '+', inc, { size: 36 });
    p.button(760, y, 230, 70, 'RESET', reset, { size: 24 });
  };
  const clamp = (v, a, b) => Math.round(Math.min(b, Math.max(a, v)) * 100) / 100;
  const M = save.mods;
  row(110, 'ARM LENGTH', `x${M.arm.toFixed(2)}`, () => { M.arm = clamp(M.arm - 0.05, MOD_LIMITS.armMin, MOD_LIMITS.armMax); persist(); dirtyAll(); }, () => { M.arm = clamp(M.arm + 0.05, MOD_LIMITS.armMin, MOD_LIMITS.armMax); persist(); dirtyAll(); }, () => { M.arm = 1; persist(); dirtyAll(); });
  row(210, 'SPEED BOOST', `x${M.speed.toFixed(2)}`, () => { M.speed = clamp(M.speed - 0.25, MOD_LIMITS.speedMin, MOD_LIMITS.speedMax); persist(); dirtyAll(); }, () => { M.speed = clamp(M.speed + 0.25, MOD_LIMITS.speedMin, MOD_LIMITS.speedMax); persist(); dirtyAll(); }, () => { M.speed = 1; persist(); dirtyAll(); });
  row(310, 'JUMP BOOST', `x${M.jump.toFixed(2)}`, () => { M.jump = clamp(M.jump - 0.25, 1, 2); persist(); dirtyAll(); }, () => { M.jump = clamp(M.jump + 0.25, 1, 2); persist(); dirtyAll(); }, () => { M.jump = 1; persist(); dirtyAll(); });
  p.text('FLY', 40, 445, 28); p.text(M.fly ? 'ON  (right stick up/down, or Space/Shift)' : 'OFF', 400, 445, 24, '#00e5ff');
  p.button(40, 480, 300, 70, M.fly ? 'FLY: ON' : 'FLY: OFF', () => { M.fly = !M.fly; persist(); dirtyAll(); }, { active: M.fly });
  p.button(360, 480, 300, 70, 'RESET ALL', () => { Object.assign(M, { fly: false, speed: 1, arm: 1, jump: 1 }); persist(); dirtyAll(); });
  ['Mods are free and work in the hub and in MODDED private rooms.', 'Public quick-match rooms switch them off, and the server',
    'rejects long-arm tags there. Longer arms reach farther in all', 'modded rooms, for you and for everyone else in the lobby.'].forEach((s, i) => p.text(s, 40, 620 + i * 36, 24, '#7f8ca8'));
});
place(modsPanel.mesh, 3.9, 1.7, -3.8);

// cosmetic stand (try-on pedestals)
const standItems = [...HATS.filter((h) => h.id !== 'none').map((h) => ['hat', h]), ...FACES.filter((h) => h.id !== 'none').map((h) => ['face', h])];
const standGroup = new THREE.Group();
standItems.forEach(([slot, it], i) => {
  const a = Math.PI * (0.15 + 0.7 * (i / (standItems.length - 1)));
  const x = 5.4 + Math.cos(a) * 0.0 + 0, z = 1 - 2.5 + (i / (standItems.length - 1)) * 5; // line of pedestals
  const g = new THREE.Group();
  const ped = mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.9, 16), mat(0x27304a), 0, 0.45, 0);
  const item = (slot === 'hat' ? buildHat(it.id) : buildFace(it.id)); item.scale.setScalar(1.8); item.position.set(0, 1.12, slot === 'face' ? 0.2 : 0);
  const lab = labelSprite(`${it.name}`, '#ffffff'); lab.position.set(0, 1.75, 0); lab.scale.set(0.8, 0.2, 1);
  const owned = () => save.owned[slot].includes(it.id);
  const tag = labelSprite(`${it.price}c`, '#ffc93c'); tag.position.set(0, 1.55, 0); tag.scale.set(0.4, 0.1, 1);
  const hit = mesh(new THREE.CylinderGeometry(0.4, 0.4, 1.8, 8), new THREE.MeshBasicMaterial({ visible: false }), 0, 0.9, 0);
  hit.userData.onClick = () => {
    beep(520, 0.08);
    if (owned()) { save.eq[slot] = it.id; tryOn[slot] = null; persist(); sendLook(); game.status = `equipped ${it.name}`; }
    else { tryOn[slot] = it.id; game.status = `trying ${it.name} (${it.price}c, buy in SHOP)`; }
    refreshSelf(); dirtyAll();
  };
  interactables.push(hit);
  g.add(ped, item, lab, tag, hit);
  g.position.set(x, 0, z);
  g.userData.item = item;
  standGroup.add(g);
});
standGroup.rotation.y = 0;
hub.add(standGroup);
{ const s = labelSprite('COSMETIC STAND · point and press to try on', '#00e5ff'); s.position.set(5.4, 2.4, -0.5); s.scale.set(2.6, 0.65, 1); hub.add(s); }

// mirror (front camera view of your avatar, flipped like a mirror)
const mirrorRT = new THREE.WebGLRenderTarget(512, 640);
mirrorRT.texture.colorSpace = THREE.SRGBColorSpace;
mirrorRT.texture.wrapS = THREE.RepeatWrapping; mirrorRT.texture.repeat.x = -1; mirrorRT.texture.offset.x = 1;
const mirrorMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.875), new THREE.MeshBasicMaterial({ map: mirrorRT.texture, toneMapped: false }));
const mirrorFrame = mesh(new THREE.BoxGeometry(1.62, 2.0, 0.06), mat(0xc9a227), 0, 0, -0.045);
const mirrorGroup = new THREE.Group(); mirrorGroup.add(mirrorFrame, mirrorMesh);
place(mirrorGroup, -5.6, 1.6, 2.2);
const mirrorCam = new THREE.PerspectiveCamera(38, 0.8, 0.1, 60);
{ const s = labelSprite('MIRROR', '#00e5ff'); s.position.set(-5.6, 2.75, 2.2); hub.add(s); }

function renderMirror() {
  if (game.room) return;
  const head = new THREE.Vector3(); camera.getWorldPosition(head);
  if (head.distanceTo(mirrorGroup.position) > 14) return;
  mirrorCam.position.copy(mirrorGroup.position).setY(head.y);
  mirrorCam.lookAt(head);
  mirrorCam.updateMatrixWorld();
  const prevXR = renderer.xr.enabled;
  renderer.xr.enabled = false;
  selfAv.setFull(true);
  mirrorGroup.visible = false;
  const l = look(); selfAv.setLook({ ...l, monster: false, id: 0 });
  renderer.setRenderTarget(mirrorRT);
  renderer.render(scene, mirrorCam);
  renderer.setRenderTarget(null);
  mirrorGroup.visible = true;
  selfAv.setFull(false);
  renderer.xr.enabled = prevXR;
}
function refreshSelf() { selfAv.look = ''; }

// ---------------------------------------------------------------- HUD
const hudPanel = mk(0.42, 0.32, 512, 390, (p) => {
  p.text(game.room ? `ROOM ${game.room.code}` : 'HUB', 20, 34, 30, '#00e5ff');
  p.text(`${save.coins}c`, 492, 34, 28, '#ffc93c', 'right');
  if (game.room) {
    const ph = game.phase === 'wait' ? 'waiting for players' : game.phase === 'countdown' ? `starting ${game.left}s` : game.phase === 'end' ? 'round over' : game.room.mode === 'casual' ? 'casual' : `${game.left}s left`;
    p.text(`${MODES[game.room.mode]} · ${MAP_NAMES[game.room.level - 1]}`, 20, 78, 24);
    p.text(ph, 20, 112, 26, '#ffffff');
    p.text(game.role === 'monster' ? 'YOU ARE THE MONSTER' : game.immune ? 'immune' : 'survivor', 20, 150, 26, game.role === 'monster' ? '#ff5a5a' : '#62d26f');
    p.text(game.room.modded ? 'mods ON' : 'mods off', 20, 184, 22, game.room.modded ? '#62d26f' : '#7f8ca8');
    game.chat.slice(-3).forEach((s, i) => p.text(s, 20, 222 + i * 30, 20, '#9fb0cc'));
    p.button(20, 318, 230, 56, 'LEAVE', leaveRoom, { size: 26 });
  } else p.text(game.status, 20, 90, 20, '#9fb0cc');
});
hudPanel.mesh.userData.hud = true;
scene.add(hudPanel.mesh);

// ---------------------------------------------------------------- networking
function wsSend(o) { if (game.local) { local.handle(o); return; } if (net.ws && net.ws.readyState === 1) net.ws.send(JSON.stringify(o)); }
function connect() {
  if (net.ws && net.ws.readyState <= 1) return Promise.resolve();
  const q = new URLSearchParams(location.search).get('server');
  const url = q || (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host;
  return new Promise((resolve, reject) => {
    game.status = 'connecting…'; dirtyAll();
    const ws = new WebSocket(url);
    net.ws = ws;
    ws.onopen = () => { sendLook(); resolve(); };
    ws.onerror = () => { game.status = 'cannot reach server'; dirtyAll(); reject(new Error('ws')); };
    ws.onclose = () => { if (game.room) exitRoom('disconnected'); };
    ws.onmessage = (e) => onMsg(JSON.parse(e.data));
  });
}
async function joinFlow(msg) {
  if (msg.t === 'join' && code.length !== 4) { game.status = 'enter a 4 digit code'; dirtyAll(); return; }
  try { await connect(); } catch { return; }
  wsSend({ ...msg, mode: save.sel.mode, level: save.sel.level });
  game.status = 'joining…'; dirtyAll();
}
function leaveRoom() { wsSend({ t: 'leave' }); }
function startLocal() { local.start(save.sel.mode, save.sel.level); }

function enterRoom(m) {
  game.room = { code: m.code, mode: m.mode, level: m.level, modded: m.modded };
  net.id = m.id; game.role = 'survivor'; game.phase = m.mode === 'casual' ? 'play' : 'wait'; game.chat = [];
  hub.visible = false;
  const map = genMap(m.level);
  game.boxes = map.boxes;
  const g = new THREE.Group();
  map.boxes.forEach((b) => g.add(mesh(new THREE.BoxGeometry(...b.s), mat(b.col), ...b.c)));
  scene.add(g); game.mapGroup = g;
  scene.background = new THREE.Color([0x16324a, 0x2a2147, 0x45281f, 0x14363a, 0x0b0f24][m.level - 1]);
  scene.fog = new THREE.Fog(scene.background, 25, 80);
  me.pos = [...map.spawns[0]]; me.vel = [0, 0, 0];
  game.status = '';
  dirtyAll();
}
function exitRoom(reason) {
  game.local = false;
  game.room = null; game.phase = 'hub'; game.role = 'survivor';
  if (game.mapGroup) { scene.remove(game.mapGroup); game.mapGroup = null; }
  for (const r of game.players.values()) scene.remove(r.av.group, r.label);
  game.players.clear();
  scene.background = HUB_SKY; scene.fog = null;
  hub.visible = true; game.boxes = HUB_BOXES;
  me.pos = [0, 0, 0]; me.vel = [0, 0, 0];
  game.status = reason || ''; code = '';
  dirtyAll();
}
function onMsg(m) {
  switch (m.t) {
    case 'joined': enterRoom(m); break;
    case 'left': exitRoom('left room'); break;
    case 'error': game.status = m.msg; dirtyAll(); break;
    case 'spawn': me.pos = [...m.pos]; me.vel = [0, 0, 0]; break;
    case 'phase': game.phase = m.phase; game.left = m.seconds; dirtyAll(); if (m.phase === 'play') beep(440, 0.25); break;
    case 'chat': game.chat.push(m.msg); dirtyAll(); break;
    case 'tag': beep(180, 0.25, 'sawtooth', 0.08); break;
    case 'reward': save.coins += m.coins; persist(); game.chat.push(`+${m.coins} coins`); beep(990, 0.2, 'triangle'); dirtyAll(); break;
    case 's': onState(m); break;
  }
}
function onState(m) {
  if (!game.room) return;
  if (m.ph !== game.phase || m.left !== game.left) { game.phase = m.ph; game.left = m.left; hudPanel.dirty = true; }
  const seen = new Set();
  for (const p of m.p) {
    if (p.id === net.id) {
      if (p.r !== game.role || !!p.im !== game.immune) { game.role = p.r; game.immune = !!p.im; hudPanel.dirty = true; }
      continue;
    }
    seen.add(p.id);
    let r = game.players.get(p.id);
    if (!r) {
      r = { av: new Avatar(), label: labelSprite(p.n), cur: null, name: p.n };
      scene.add(r.av.group, r.label); game.players.set(p.id, r);
    }
    r.av.setLook({ hat: p.hat, face: p.face, mon: p.mon, monster: p.r === 'monster', immune: p.im, id: p.id });
    r.tgt = p;
    if (!r.cur) r.cur = { h: [...p.h], l: [...p.l], r: [...p.rt], y: p.y };
  }
  for (const [id, r] of game.players) if (!seen.has(id)) { scene.remove(r.av.group, r.label); game.players.delete(id); }
}
function updateRemotes() {
  for (const r of game.players.values()) {
    if (!r.tgt) continue;
    const k = 0.35;
    for (const [a, b] of [['h', 'h'], ['l', 'l'], ['r', 'rt']]) for (let i = 0; i < 3; i++) r.cur[a][i] += (r.tgt[b][i] - r.cur[a][i]) * k;
    r.cur.y += (r.tgt.y - r.cur.y) * k;
    const v = (a) => new THREE.Vector3(...a);
    r.av.update(v(r.cur.h), v(r.cur.l), v(r.cur.r), r.cur.y);
    r.label.position.set(r.cur.h[0], r.cur.h[1] + 0.35, r.cur.h[2]);
    r.label.material.opacity = 1;
  }
}


// ---------------------------------------------------------------- offline room: same message flow as the server, bots instead of players
const BOT_NAMES = ['Zed', 'Mo', 'Pix', 'Rue', 'Kai', 'Lux'];
const local = {
  bots: [], phase: 'wait', end: 0, roundStart: 0, t: 0, sendT: 0, mode: 'tag', level: 1, me: { role: 'survivor', imm: 0, h: [0, 1.6, 0], l: [0, 1, 0], r: [0, 1, 0], yaw: 0, tags: 0 },
  emit(m) { onMsg(m); },
  start(mode, level) {
    game.local = true; this.mode = mode; this.level = level; this.t = 0;
    const map = genMap(level); this.boxes = map.boxes; this.map = map;
    this.bots = Array.from({ length: 4 }, (_, i) => ({
      id: 101 + i, n: BOT_NAMES[i], r: 'survivor', imm: 0, tags: 0, pos: [...map.spawns[i + 1]], vel: [0, 0, 0], way: null,
      hat: HATS[1 + ((i * 2) % (HATS.length - 1))].id, face: FACES[i % FACES.length].id, mon: i % MONSTERS.length, dir: [0, 0],
    }));
    this.emit({ t: 'joined', id: 1, code: 'BOTS', mode, level, modded: true, priv: true });
    this.emit({ t: 'chat', msg: `${this.bots.length} bots joined` });
    if (mode === 'casual') this.phase = 'play'; else this.setPhase('countdown', 3);
  },
  setPhase(ph, sec) { this.phase = ph; this.end = this.t + sec; this.emit({ t: 'phase', phase: ph, seconds: sec }); },
  stop() { game.local = false; this.bots = []; this.emit({ t: 'left' }); },
  handle(m) {
    if (m.t === 'pose') { Object.assign(this.me, { h: m.h, l: m.l, r: m.r, yaw: m.yaw }); } else if (m.t === 'leave') this.stop();
  },
  begin() {
    const all = [this.me, ...this.bots];
    all.forEach((p) => { p.r = 'survivor'; p.imm = 0; p.tags = 0; });
    this.me.role = 'survivor';
    const first = all[Math.floor(Math.random() * all.length)];
    if (first === this.me) this.me.role = 'monster'; else first.r = 'monster';
    this.roundStart = this.t;
    this.bots.forEach((b, i) => { b.pos = [...this.map.spawns[i + 1]]; b.vel = [0, 0, 0]; });
    this.emit({ t: 'spawn', pos: this.map.spawns[0] });
    this.emit({ t: 'chat', msg: `${first === this.me ? 'You are' : first.n + ' is'} the monster` });
    this.setPhase('play', 90);
  },
  role(p) { return p === this.me ? this.me.role : p.r; },
  setRole(p, r) { if (p === this.me) this.me.role = r; else p.r = r; },
  finish(reason) {
    const mine = this.me.role === 'survivor';
    this.emit({ t: 'reward', coins: mine ? (this.mode === 'infection' ? 40 : 25) : 8 + this.me.tags * 6, reason });
    this.setPhase('end', 6);
  },
  tick(dt) {
    this.t += dt;
    const all = [this.me, ...this.bots];
    if (this.phase === 'countdown' && this.t >= this.end) this.begin();
    else if (this.phase === 'end' && this.t >= this.end) this.setPhase('countdown', 3);
    else if (this.phase === 'play' && this.mode !== 'casual') {
      if (this.t - this.roundStart > 3) this.detectTags(all);
      const surv = all.filter((p) => this.role(p) === 'survivor');
      if (surv.length === 0 && this.mode === 'infection') this.finish('allinfected');
      else if (this.t >= this.end) this.finish('time');
      else if (!all.some((p) => this.role(p) === 'monster')) this.setRole(surv[0], 'monster');
    }
    for (const b of this.bots) this.moveBot(b, dt);
    this.sendT += dt;
    if (this.sendT >= 0.05) {
      this.sendT = 0;
      const pl = [{ id: 1, n: save.name, r: this.me.role, h: this.me.h, l: this.me.l, rt: this.me.r, y: this.me.yaw, hat: save.eq.hat, face: save.eq.face, mon: save.eq.mon, im: this.me.imm > this.t ? 1 : 0 }];
      for (const b of this.bots) {
        const hd = [b.pos[0], b.pos[1] + 1.6, b.pos[2]];
        const reach = b.r === 'monster' ? 0.55 : 0.1;
        const fx = b.dir[0]; const fz = b.dir[1];
        pl.push({ id: b.id, n: b.n, r: b.r, h: hd, l: [hd[0] + fx * reach - fz * 0.25, hd[1] - 0.6, hd[2] + fz * reach + fx * 0.25], rt: [hd[0] + fx * reach + fz * 0.25, hd[1] - 0.6, hd[2] + fz * reach - fx * 0.25], y: Math.atan2(-fx, -fz), hat: b.hat, face: b.face, mon: b.mon, im: b.imm > this.t ? 1 : 0 });
      }
      this.emit({ t: 's', ph: this.phase, left: Math.max(0, Math.ceil(this.end - this.t)), p: pl });
    }
  },
  detectTags(all) {
    const monsters = all.filter((p) => this.role(p) === 'monster');
    for (const m of monsters) {
      const mh = m === this.me ? [this.me.h, this.me.l, this.me.r] : (() => { const hd = [m.pos[0], m.pos[1] + 1.6, m.pos[2]]; return [hd, [hd[0] + m.dir[0] * 0.55, hd[1] - 0.6, hd[2] + m.dir[1] * 0.55]]; })();
      for (const s of all) {
        if (this.role(s) !== 'survivor' || (s === this.me ? this.me.imm : s.imm) > this.t) continue;
        const hd = s === this.me ? this.me.h : [s.pos[0], s.pos[1] + 1.6, s.pos[2]];
        const ch = [hd[0], hd[1] - 0.45, hd[2]];
        if (!mh.some((q) => Math.hypot(q[0] - hd[0], q[1] - hd[1], q[2] - hd[2]) < 0.6 || Math.hypot(q[0] - ch[0], q[1] - ch[1], q[2] - ch[2]) < 0.6)) continue;
        this.setRole(s, 'monster'); m.tags++;
        if (this.mode === 'tag') { this.setRole(m, 'survivor'); if (m === this.me) this.me.imm = this.t + 3; else m.imm = this.t + 3; }
        this.emit({ t: 'tag', by: 0, to: 0 });
        break;
      }
    }
  },
  moveBot(b, dt) {
    const meHead = this.me.h;
    const others = [{ role: this.me.role, imm: this.me.imm, p: [meHead[0], 0, meHead[2]] }, ...this.bots.filter((x) => x !== b).map((x) => ({ role: x.r, imm: x.imm, p: x.pos }))];
    let tx = null; let tz = null; let flee = false;
    if (this.phase !== 'play') { b.vel[0] = b.vel[2] = 0; } else {
      if (b.r === 'monster' && this.mode !== 'casual') {
        const prey = others.filter((o) => o.role === 'survivor' && o.imm <= this.t).sort((p, q) => Math.hypot(p.p[0] - b.pos[0], p.p[2] - b.pos[2]) - Math.hypot(q.p[0] - b.pos[0], q.p[2] - b.pos[2]))[0];
        if (prey) { tx = prey.p[0]; tz = prey.p[2]; }
      } else if (this.mode !== 'casual') {
        const m = others.filter((o) => o.role === 'monster').sort((p, q) => Math.hypot(p.p[0] - b.pos[0], p.p[2] - b.pos[2]) - Math.hypot(q.p[0] - b.pos[0], q.p[2] - b.pos[2]))[0];
        if (m && Math.hypot(m.p[0] - b.pos[0], m.p[2] - b.pos[2]) < 12) { tx = b.pos[0] - (m.p[0] - b.pos[0]); tz = b.pos[2] - (m.p[2] - b.pos[2]); flee = true; }
      }
      if (tx === null) {
        if (!b.way || Math.hypot(b.way[0] - b.pos[0], b.way[1] - b.pos[2]) < 1.5) b.way = [(Math.random() - 0.5) * 50, (Math.random() - 0.5) * 50];
        [tx, tz] = b.way;
      }
      const dx = tx - b.pos[0]; const dz = tz - b.pos[2]; const d = Math.hypot(dx, dz) || 1;
      b.dir = [dx / d, dz / d];
      const sp = (b.r === 'monster' ? 3.3 : 3.0) * (flee ? 1 : 0.8);
      b.vel[0] = b.dir[0] * sp; b.vel[2] = b.dir[1] * sp;
    }
    const px = b.pos[0]; const pz = b.pos[2];
    const ground = stepBody(b.pos, b.vel, dt, this.boxes);
    if (ground && this.phase === 'play' && (Math.hypot(b.pos[0] - px, b.pos[2] - pz) < dt * 0.5 || Math.random() < 0.004)) b.vel[1] = BODY.jump;
    b.pos[0] = Math.max(-32, Math.min(32, b.pos[0])); b.pos[2] = Math.max(-32, Math.min(32, b.pos[2]));
  },
};

// ---------------------------------------------------------------- input
const keys = new Set();
addEventListener('keydown', (e) => { keys.add(e.code); });
addEventListener('keyup', (e) => keys.delete(e.code));
const mouse = { x: 0, y: 0, down: false, moved: 0, inside: false, id: -1 };
// touch: left 40% of the screen = move stick, rest = drag to look / tap to press panels
const touch = { stickId: -1, ox: 0, oy: 0, mx: 0, my: 0, jump: false, reach: false, on: matchMedia('(pointer: coarse)').matches };
const stickEl = document.getElementById('stick'); const knobEl = document.getElementById('knob');
if (touch.on) document.body.classList.add('touch');
renderer.domElement.style.touchAction = 'none';
renderer.domElement.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'touch' && e.clientX < innerWidth * 0.4 && touch.stickId < 0) {
    touch.stickId = e.pointerId; touch.ox = e.clientX; touch.oy = e.clientY; touch.mx = touch.my = 0;
    stickEl.style.display = 'block'; stickEl.style.left = e.clientX - 60 + 'px'; stickEl.style.top = e.clientY - 60 + 'px'; knobEl.style.transform = 'translate(0,0)';
    return;
  }
  if (mouse.down) return;
  mouse.down = true; mouse.id = e.pointerId; mouse.moved = 0; mouse.x = e.clientX; mouse.y = e.clientY;
});
addEventListener('pointerup', (e) => {
  if (e.pointerId === touch.stickId) { touch.stickId = -1; touch.mx = touch.my = 0; stickEl.style.display = 'none'; return; }
  if (mouse.down && e.pointerId === mouse.id) {
    if (mouse.moved < 6 && !renderer.xr.isPresenting) clickRay(deskRay(e.clientX, e.clientY));
    mouse.down = false;
  }
});
addEventListener('pointercancel', (e) => {
  if (e.pointerId === touch.stickId) { touch.stickId = -1; touch.mx = touch.my = 0; stickEl.style.display = 'none'; }
  if (e.pointerId === mouse.id) mouse.down = false;
});
addEventListener('pointermove', (e) => {
  if (e.pointerId === touch.stickId) {
    const dx = e.clientX - touch.ox; const dy = e.clientY - touch.oy; const d = Math.hypot(dx, dy) || 1; const k = Math.min(d, 60) / 60;
    touch.mx = (dx / d) * k; touch.my = (dy / d) * k;
    knobEl.style.transform = `translate(${(dx / d) * Math.min(d, 60)}px,${(dy / d) * Math.min(d, 60)}px)`;
    return;
  }
  mouse.inside = true;
  if (mouse.down && e.pointerId === mouse.id) {
    const dx = e.clientX - mouse.x; const dy = e.clientY - mouse.y; mouse.moved += Math.abs(dx) + Math.abs(dy);
    if (mouse.moved >= 6) { me.yaw -= dx * 0.004; me.pitch = Math.max(-1.3, Math.min(1.3, me.pitch - dy * 0.004)); }
  }
  mouse.x = e.clientX; mouse.y = e.clientY;
});
for (const [id, k] of [['jumpBtn', 'jump'], ['reachBtn', 'reach']]) {
  const el = document.getElementById(id);
  el.addEventListener('pointerdown', (e) => { e.stopPropagation(); touch[k] = true; });
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) el.addEventListener(ev, () => { touch[k] = false; });
}
const ray = new THREE.Raycaster();
function deskRay(x, y) {
  ray.setFromCamera(new THREE.Vector2((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1), camera);
  return ray;
}
function pick(r) {
  const live = interactables.filter((o) => o.visible && isVisibleChain(o));
  const hits = r.intersectObjects(live, false);
  return hits[0] || null;
}
function isVisibleChain(o) { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; }
function clickRay(r) {
  const h = pick(r);
  if (!h) return;
  const o = h.object;
  if (o.userData.panel) { const p = o.userData.panel; const i = p.indexAt(h.uv); if (i >= 0) p.click(i); }
  else if (o.userData.onClick) o.userData.onClick();
}
function hoverRay(r) {
  const h = pick(r);
  for (const p of panels) if (!h || h.object.userData.panel !== p) p.setHover(-1);
  if (h && h.object.userData.panel) h.object.userData.panel.setHover(h.object.userData.panel.indexAt(h.uv));
}

// VR controllers
const ctrl = [0, 1].map((i) => {
  const c = renderer.xr.getController(i);
  const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, -3)]), new THREE.LineBasicMaterial({ color: 0x00e5ff }));
  c.add(line);
  c.addEventListener('selectstart', () => { if (c.userData.rayHand) clickRay(controllerRay(c)); });
  rig.add(c);
  const grip = renderer.xr.getControllerGrip(i);
  rig.add(grip);
  c.addEventListener('connected', (e) => { c.userData.hand = e.data.handedness; grip.userData.hand = e.data.handedness; c.userData.rayHand = true; });
  return { c, grip };
});
const tmpM = new THREE.Matrix4();
function controllerRay(c) {
  tmpM.identity().extractRotation(c.matrixWorld);
  ray.ray.origin.setFromMatrixPosition(c.matrixWorld);
  ray.ray.direction.set(0, 0, -1).applyMatrix4(tmpM);
  ray.far = 20;
  return ray;
}
function readPads() {
  const out = { mx: 0, my: 0, turn: 0, vy: 0, jump: false };
  const s = renderer.xr.getSession();
  if (!s) return out;
  for (const src of s.inputSources) {
    const gp = src.gamepad; if (!gp) continue;
    const a = gp.axes; const x = a[2] ?? a[0] ?? 0; const y = a[3] ?? a[1] ?? 0;
    if (src.handedness === 'left') { out.mx = Math.abs(x) > 0.15 ? x : 0; out.my = Math.abs(y) > 0.15 ? y : 0; }
    else if (src.handedness === 'right') { out.turn = Math.abs(x) > 0.6 ? Math.sign(x) : 0; out.vy = Math.abs(y) > 0.2 ? -y : 0; out.jump = !!gp.buttons[4]?.pressed; }
  }
  return out;
}

// ---------------------------------------------------------------- per-frame
const clock = new THREE.Clock();
let snapLatch = 0; let poseT = 0; let hudT = 0;
const headW = new THREE.Vector3(); const tmpV = new THREE.Vector3();
const handW = [new THREE.Vector3(), new THREE.Vector3()];

function frame() {
  const dt = Math.min(clock.getDelta(), 0.05);
  const xr = renderer.xr.isPresenting;
  const M = mods();

  // input
  let mx = 0; let my = 0; let vyIn = 0; let jump = false; let turn = 0;
  if (xr) { const p = readPads(); mx = p.mx; my = p.my; jump = p.jump; turn = p.turn; vyIn = p.vy; }
  else {
    mx = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0) + touch.mx;
    my = (keys.has('KeyS') ? 1 : 0) - (keys.has('KeyW') ? 1 : 0) + touch.my;
    mx = Math.max(-1, Math.min(1, mx)); my = Math.max(-1, Math.min(1, my));
    jump = keys.has('Space') || touch.jump; vyIn = (keys.has('Space') || touch.jump ? 1 : 0) - (keys.has('ShiftLeft') ? 1 : 0);
  }
  if (xr && turn && !snapLatch) {
    camera.getWorldPosition(headW);
    me.yaw -= turn * Math.PI / 4;
    rig.rotation.y = me.yaw; rig.updateMatrixWorld(true);
    camera.getWorldPosition(tmpV);
    me.pos[0] += headW.x - tmpV.x; me.pos[2] += headW.z - tmpV.z;
    snapLatch = 1;
  }
  if (!turn) snapLatch = 0;

  // yaw used for movement: head yaw in VR, view yaw on desktop
  rig.rotation.y = me.yaw;
  if (!xr) { camera.position.set(0, 1.6, 0); camera.rotation.set(me.pitch, 0, 0); }
  camera.updateMatrixWorld(true);
  camera.getWorldPosition(headW);
  const fwd = camera.getWorldDirection(tmpV.set(0, 0, 0)).clone();
  const hy = Math.atan2(-fwd.x, -fwd.z);
  const mon = MONSTERS[save.eq.mon] || MONSTERS[0];
  const speed = 3.2 * M.speed * (game.role === 'monster' && game.room ? mon.speed : 1);
  const sx = Math.cos(hy); const sz = -Math.sin(hy);
  const fx = -Math.sin(hy); const fz = -Math.cos(hy);
  me.vel[0] = (sx * mx + fx * -my) * speed;
  me.vel[2] = (sz * mx + fz * -my) * speed;
  const paused = game.room && (game.phase === 'countdown' || game.phase === 'wait') && game.room.mode !== 'casual' && false;
  if (M.fly) { me.vel[1] = (xr ? vyIn : vyIn) * speed; }
  else if (jump && me.ground) me.vel[1] = BODY.jump * M.jump;
  if (!paused) me.ground = stepBody(me.pos, me.vel, dt, game.boxes, M.fly);
  const B = game.room ? 33 : 33;
  me.pos[0] = Math.max(-B, Math.min(B, me.pos[0])); me.pos[2] = Math.max(-B, Math.min(B, me.pos[2]));
  if (me.pos[1] < -10) { me.pos[1] = 5; me.vel[1] = 0; }
  rig.position.set(me.pos[0], me.pos[1], me.pos[2]);
  rig.updateMatrixWorld(true);
  camera.getWorldPosition(headW);

  // hands (world), with the arm-length mod applied about each shoulder
  const raw = [new THREE.Vector3(), new THREE.Vector3()]; // [left,right]
  if (xr) {
    ctrl.forEach(({ grip }) => { const h = grip.userData.hand; if (h === 'left') grip.getWorldPosition(raw[0]); else if (h === 'right') grip.getWorldPosition(raw[1]); });
  } else {
    const reach = keys.has('KeyE') || touch.reach ? 0.95 : 0.55;
    for (const [i, s] of [[0, -1], [1, 1]]) raw[i].set(0.22 * s, -0.35, -reach).applyMatrix4(camera.matrixWorld);
  }
  const hands = raw.map((p, i) => {
    const s = i === 0 ? -1 : 1;
    const sh = new THREE.Vector3(headW.x + Math.cos(hy) * 0.2 * s, headW.y - 0.3, headW.z - Math.sin(hy) * 0.2 * s);
    return sh.clone().add(p.clone().sub(sh).multiplyScalar(M.arm));
  });
  const l = look();
  selfAv.setLook({ ...l, monster: game.role === 'monster' && !!game.room, immune: game.immune, id: net.id });
  selfAv.update(headW, hands[0], hands[1], hy);
  selfAv.setFull(false);
  selfAv.handL.visible = selfAv.handR.visible = true;

  // network pose
  poseT += dt;
  if (game.room && poseT > 0.05) {
    poseT = 0;
    const r2 = (v) => [Math.round(v.x * 100) / 100, Math.round(v.y * 100) / 100, Math.round(v.z * 100) / 100];
    wsSend({ t: 'pose', h: r2(headW), l: r2(hands[0]), r: r2(hands[1]), yaw: hy });
  }
  if (game.local) local.tick(dt);
  updateRemotes();

  // HUD placement
  if (xr) {
    const g = ctrl.find((c) => c.grip.userData.hand === 'left');
    if (g) { g.grip.getWorldPosition(hudPanel.mesh.position); g.grip.getWorldQuaternion(hudPanel.mesh.quaternion); hudPanel.mesh.rotateX(-Math.PI / 2.6); hudPanel.mesh.translateY(0.12); hudPanel.mesh.translateZ(-0.05); }
  } else {
    hudPanel.mesh.position.set(-0.55, 0.28, -0.95).applyMatrix4(camera.matrixWorld);
    hudPanel.mesh.quaternion.copy(camera.getWorldQuaternion(new THREE.Quaternion()));
  }
  hudT += dt;
  if (hudT > 0.5) { hudT = 0; hudPanel.dirty = true; }

  // pointing
  if (xr) {
    let any = null;
    for (const { c } of ctrl) if (c.userData.hand === 'right' || !any) any = c;
    if (any) hoverRay(controllerRay(any));
  } else if (mouse.inside && !mouse.down) hoverRay(deskRay(mouse.x, mouse.y));
  for (const p of panels) if (p.dirty) p.redraw();

  // spinning propellers on the stand
  standGroup.children.forEach((g) => g.userData.item.traverse((o) => { if (o.userData.spin) o.rotation.y += 0.1; }));

  renderMirror();
  renderer.render(scene, camera);
}
game.boxes = HUB_BOXES;
renderer.setAnimationLoop(frame);

// ---------------------------------------------------------------- VR button + desktop help
const vrBtn = $('vr');
const msg = $('msg');
if (navigator.xr) {
  navigator.xr.isSessionSupported('immersive-vr').then((ok) => {
    if (!ok) { msg.textContent = 'VR not available here: desktop mode'; return; }
    vrBtn.disabled = false; msg.textContent = 'tap ENTER VR in your headset browser';
    vrBtn.onclick = async () => {
      const s = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'bounded-floor'] });
      await renderer.xr.setSession(s);
      s.addEventListener('end', () => { camera.position.set(0, 1.6, 0); });
    };
  });
} else msg.textContent = 'no WebXR in this browser: desktop mode';

// debug / test hook (read-only helpers for automated tests)
window.__jim = {
  save: () => save, game, me, net, panels, code: (c) => { code = c; dirtyAll(); },
  click: (panel, label) => { const p = { play: playPanel, shop: shopPanel, mods: modsPanel, hud: hudPanel }[panel]; p.redraw(); const i = p.buttons.findIndex((b) => b.label === label); if (i < 0) return false; p.click(i); return true; },
  labels: (panel) => ({ play: playPanel, shop: shopPanel, mods: modsPanel, hud: hudPanel }[panel]).buttons.map((b) => b.label),
  touch, setPose: (x, z) => { me.pos[0] = x; me.pos[2] = z; },
  hands: () => ({ L: selfAv.handL.position.toArray(), R: selfAv.handR.position.toArray(), head: selfAv.head.position.toArray() }),
};
