// JavaScript ES module / Node 18+ / lobby + round server and static host for the JIMOTHY VR client
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { MAX_PLAYERS, ROUND_SECONDS, MONSTERS, hatIds, faceIds, genMap } from '../shared/data.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TAG_REACH = 0.6;        // metres from monster hand/head to survivor head/chest
const MAX_ARM_UNMODDED = 1.25; // hand may be at most this far from the head in a normal (unmodded) room
const IMMUNE_MS = 3000;
const START_GRACE_MS = 3000; // nobody can be tagged right after spawning
const COUNTDOWN_S = 5;
const END_S = 8;
const TICK_MS = 50;

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml' };

export function createGameServer({ port = 8080, quiet = false } = {}) {
  const rooms = new Map();
  let nextId = 1;

  const httpServer = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    if (url.pathname === '/health') { res.writeHead(200); res.end('ok'); return; }
    let p = url.pathname === '/' ? '/client/index.html' : url.pathname;
    if (!(p.startsWith('/client/') || p.startsWith('/shared/'))) p = '/client' + p;
    const file = path.resolve(ROOT, '.' + p);
    if (!file.startsWith(ROOT + path.sep) || file.includes(path.sep + 'node_modules' + path.sep)) { res.writeHead(403); res.end(); return; }
    fs.readFile(file, (err, buf) => {
      if (err) { res.writeHead(404); res.end('not found'); return; }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
      res.end(buf);
    });
  });
  const wss = new WebSocketServer({ server: httpServer, maxPayload: 4096 });

  const send = (ws, o) => { if (ws.readyState === 1) ws.send(JSON.stringify(o)); };
  const num = (v, d = 0) => (Number.isFinite(v) ? v : d);
  const vec = (a) => (Array.isArray(a) && a.length === 3 ? a.map((x) => Math.max(-100, Math.min(100, num(x)))) : [0, 0, 0]);
  const cleanName = (s) => String(s ?? '').replace(/[^\w \-]/g, '').trim().slice(0, 12) || 'Player';

  function newCode() {
    for (let i = 0; i < 50; i++) {
      const c = String(Math.floor(1000 + Math.random() * 9000));
      if (!rooms.has(c)) return c;
    }
    return String(Date.now() % 10000).padStart(4, '0');
  }

  function makeRoom({ mode, level, priv, modded }) {
    const room = {
      code: newCode(), mode: ['tag', 'infection', 'casual'].includes(mode) ? mode : 'tag',
      level: Math.max(1, Math.min(5, level | 0 || 1)), priv: !!priv, modded: !!modded,
      players: new Map(), phase: 'wait', phaseEnd: 0, roundStart: 0,
    };
    rooms.set(room.code, room);
    return room;
  }

  function joinRoom(ws, room) {
    if (room.players.size >= MAX_PLAYERS) { send(ws, { t: 'error', msg: 'room full' }); return; }
    leave(ws);
    const p = ws.player;
    p.room = room; p.role = 'survivor'; p.immuneUntil = 0; p.tags = 0; p.monsterMs = 0;
    p.pose = { h: [0, 1.6, 0], l: [0, 1, 0], r: [0, 1, 0], yaw: 0 };
    room.players.set(p.id, p);
    send(ws, { t: 'joined', id: p.id, code: room.code, mode: room.mode, level: room.level, modded: room.modded, priv: room.priv });
    for (const q of room.players.values()) send(q.ws, { t: 'chat', msg: `${p.name} joined` });
    if (room.phase === 'play') spawn(room, p);
  }

  function leave(ws) {
    const p = ws.player;
    if (!p || !p.room) return;
    const room = p.room;
    room.players.delete(p.id);
    p.room = null;
    for (const q of room.players.values()) send(q.ws, { t: 'chat', msg: `${p.name} left` });
    if (room.players.size === 0) rooms.delete(room.code);
    else if (room.phase === 'play' && room.mode !== 'casual') checkRound(room);
  }

  function spawn(room, p) {
    const map = genMap(room.level);
    const i = [...room.players.keys()].indexOf(p.id) % map.spawns.length;
    send(p.ws, { t: 'spawn', pos: map.spawns[i] });
  }

  function setPhase(room, phase, seconds) {
    room.phase = phase;
    room.phaseEnd = Date.now() + seconds * 1000;
    for (const p of room.players.values()) send(p.ws, { t: 'phase', phase, seconds });
  }

  function startRound(room) {
    const list = [...room.players.values()];
    list.forEach((p) => { p.role = 'survivor'; p.immuneUntil = 0; p.tags = 0; p.monsterMs = 0; spawn(room, p); });
    const first = list[Math.floor(Math.random() * list.length)];
    first.role = 'monster';
    room.roundStart = Date.now();
    setPhase(room, 'play', ROUND_SECONDS);
    for (const p of list) send(p.ws, { t: 'chat', msg: `${first.name} is the monster` });
  }

  function endRound(room, reason) {
    const survivors = [...room.players.values()].filter((p) => p.role === 'survivor');
    for (const p of room.players.values()) {
      let coins = p.role === 'survivor' ? (room.mode === 'infection' ? 40 : 25) : 8 + p.tags * 6;
      if (reason === 'allinfected' && p.role === 'monster') coins += 20;
      send(p.ws, { t: 'reward', coins, reason: `${reason}${p.role === 'survivor' ? ' (survived)' : ''}` });
    }
    for (const p of room.players.values()) send(p.ws, { t: 'chat', msg: `round over: ${survivors.length} survived` });
    setPhase(room, 'end', END_S);
  }

  function checkRound(room) {
    const ps = [...room.players.values()];
    if (ps.length < 2) { ps.forEach((p) => (p.role = 'survivor')); setPhase(room, 'wait', 0); return; }
    const monsters = ps.filter((p) => p.role === 'monster');
    const survivors = ps.filter((p) => p.role === 'survivor');
    if (monsters.length === 0) { const m = survivors[Math.floor(Math.random() * survivors.length)]; m.role = 'monster'; }
    else if (survivors.length === 0 && room.mode === 'infection') endRound(room, 'allinfected');
  }

  function reachOK(room, p, pt) {
    if (room.modded) return true;
    const h = p.pose.h;
    return Math.hypot(pt[0] - h[0], pt[1] - h[1], pt[2] - h[2]) <= MAX_ARM_UNMODDED;
  }

  function detectTags(room, now) {
    const monsters = [...room.players.values()].filter((p) => p.role === 'monster');
    const survivors = [...room.players.values()].filter((p) => p.role === 'survivor' && p.immuneUntil <= now);
    for (const m of monsters) {
      for (const s of survivors) {
        if (s.role !== 'survivor') continue;
        const head = s.pose.h;
        const chest = [head[0], head[1] - 0.45, head[2]];
        const pts = [m.pose.h];
        if (reachOK(room, m, m.pose.l)) pts.push(m.pose.l);
        if (reachOK(room, m, m.pose.r)) pts.push(m.pose.r);
        const hit = pts.some((q) => Math.hypot(q[0] - head[0], q[1] - head[1], q[2] - head[2]) < TAG_REACH ||
          Math.hypot(q[0] - chest[0], q[1] - chest[1], q[2] - chest[2]) < TAG_REACH);
        if (!hit) continue;
        s.role = 'monster'; m.tags++;
        if (room.mode === 'tag') { m.role = 'survivor'; m.immuneUntil = now + IMMUNE_MS; s.immuneUntil = 0; }
        for (const p of room.players.values()) send(p.ws, { t: 'tag', by: m.id, to: s.id });
        break;
      }
    }
  }

  function tick() {
    const now = Date.now();
    for (const room of rooms.values()) {
      const n = room.players.size;
      if (room.mode === 'casual') { if (room.phase !== 'play') room.phase = 'play'; }
      else if (room.phase === 'wait') {
        if (n >= 2) setPhase(room, 'countdown', COUNTDOWN_S);
      } else if (room.phase === 'countdown') {
        if (n < 2) setPhase(room, 'wait', 0);
        else if (now >= room.phaseEnd) startRound(room);
      } else if (room.phase === 'play') {
        if (now - room.roundStart > START_GRACE_MS) detectTags(room, now);
        for (const p of room.players.values()) if (p.role === 'monster') p.monsterMs += TICK_MS;
        checkRound(room);
        if (room.phase === 'play' && now >= room.phaseEnd) endRound(room, 'time');
      } else if (room.phase === 'end') {
        if (now >= room.phaseEnd) setPhase(room, n >= 2 ? 'countdown' : 'wait', n >= 2 ? COUNTDOWN_S : 0);
      }
      const list = [...room.players.values()].map((p) => ({
        id: p.id, n: p.name, r: p.role, h: p.pose.h, l: p.pose.l, rt: p.pose.r, y: p.pose.yaw,
        hat: p.hat, face: p.face, mon: p.mon, im: p.immuneUntil > now ? 1 : 0,
      }));
      const left = Math.max(0, Math.ceil((room.phaseEnd - now) / 1000));
      for (const p of room.players.values()) send(p.ws, { t: 's', ph: room.phase, left, p: list });
    }
  }
  const timer = setInterval(tick, TICK_MS);

  wss.on('connection', (ws) => {
    ws.player = { id: nextId++, ws, name: 'Player', hat: 'none', face: 'none', mon: 0, room: null };
    ws.on('message', (data) => {
      let m;
      try { m = JSON.parse(data.toString()); } catch { return; }
      const p = ws.player;
      switch (m.t) {
        case 'look':
          p.name = cleanName(m.name);
          p.hat = hatIds.has(m.hat) ? m.hat : 'none';
          p.face = faceIds.has(m.face) ? m.face : 'none';
          p.mon = MONSTERS.some((x) => x.id === m.mon) ? m.mon : 0;
          break;
        case 'quick': {
          let room = [...rooms.values()].find((r) => !r.priv && !r.modded && r.mode === m.mode && r.level === (m.level | 0) && r.players.size < MAX_PLAYERS);
          if (!room) room = makeRoom({ mode: m.mode, level: m.level, priv: false, modded: false });
          joinRoom(ws, room);
          break;
        }
        case 'create': joinRoom(ws, makeRoom({ mode: m.mode, level: m.level, priv: true, modded: !!m.modded })); break;
        case 'join': {
          const room = rooms.get(String(m.code));
          if (!room) send(ws, { t: 'error', msg: 'no room with that code' }); else joinRoom(ws, room);
          break;
        }
        case 'leave': leave(ws); send(ws, { t: 'left' }); break;
        case 'pose':
          if (p.room) p.pose = { h: vec(m.h), l: vec(m.l), r: vec(m.r), yaw: num(m.yaw) };
          break;
      }
    });
    ws.on('close', () => leave(ws));
    ws.on('error', () => {});
  });

  return new Promise((resolve) => {
    httpServer.listen(port, () => {
      if (!quiet) console.log(`JIMOTHY server on :${httpServer.address().port}`);
      resolve({
        port: httpServer.address().port, rooms,
        close: () => new Promise((r) => { clearInterval(timer); for (const c of wss.clients) c.terminate(); wss.close(); httpServer.close(r); }),
      });
    });
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  createGameServer({ port: Number(process.env.PORT) || 8080 });
}
