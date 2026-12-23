// JavaScript ES module / Node 18+ / end-to-end checks of lobbies, rounds, tags, rewards and shared physics
import assert from 'node:assert/strict';
import { WebSocket } from 'ws';
import { createGameServer } from '../server/server.js';
import { genMap, stepBody, MONSTERS, HATS } from '../shared/data.js';

const srv = await createGameServer({ port: 0, quiet: true });
const url = `ws://127.0.0.1:${srv.port}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0;
const ok = (name) => { pass++; console.log('PASS', name); };

function client(name) {
  const ws = new WebSocket(url);
  const c = { ws, name, id: 0, state: null, events: [], phase: 'none', rewards: [], spawns: [] };
  ws.on('message', (d) => {
    const m = JSON.parse(d);
    if (m.t === 'joined') Object.assign(c, { id: m.id, code: m.code, modded: m.modded, mode: m.mode, level: m.level });
    else if (m.t === 's') { c.state = m; c.phase = m.ph; }
    else if (m.t === 'reward') c.rewards.push(m);
    else if (m.t === 'spawn') c.spawns.push(m.pos);
    else if (m.t === 'error') c.error = m.msg;
    else c.events.push(m);
  });
  c.send = (o) => ws.send(JSON.stringify(o));
  c.pose = (h, l = h, r = h) => c.send({ t: 'pose', h, l, r, yaw: 0 });
  return new Promise((res) => ws.on('open', () => res(c)));
}
async function until(fn, ms = 12000) { const e = Date.now() + ms; while (Date.now() < e) { if (fn()) return; await sleep(25); } throw new Error('timeout: ' + fn); }

// physics
{
  const map = genMap(3);
  const pos = [0, 5, 0], vel = [0, 0, 0];
  for (let i = 0; i < 200; i++) stepBody(pos, vel, 1 / 60, [map.boxes[0]]);
  assert.ok(Math.abs(pos[1]) < 1e-6, 'lands on ground');
  const wallBox = { c: [2, 1, 0], s: [1, 2, 4], col: 0 };
  const p2 = [0, 0, 0], v2 = [3, 0, 0];
  for (let i = 0; i < 120; i++) stepBody(p2, v2, 1 / 60, [map.boxes[0], wallBox]);
  assert.ok(p2[0] <= 1.5 - 0.28 + 1e-6, 'blocked by wall, got ' + p2[0]);
  for (let L = 1; L <= 5; L++) assert.equal(genMap(L).spawns.length, 10);
  assert.equal(MONSTERS.length, 5);
  assert.ok(HATS.length >= 6);
  ok('physics + 5 maps + 5 monsters + cosmetics catalog');
}

// quick match groups same mode/level, separates others
const a = await client('A'), b = await client('B'), c3 = await client('C');
for (const x of [a, b, c3]) x.send({ t: 'look', name: x.name, hat: 'crown', face: 'shades', mon: 2 });
a.send({ t: 'quick', mode: 'infection', level: 2 });
b.send({ t: 'quick', mode: 'infection', level: 2 });
c3.send({ t: 'quick', mode: 'tag', level: 2 });
await until(() => a.code && b.code && c3.code);
assert.equal(a.code, b.code); assert.notEqual(a.code, c3.code);
ok('quick match lobbies by mode+level');

// countdown -> play with exactly one monster
await until(() => a.phase === 'countdown' && b.phase === 'countdown');
a.pose([-10, 1.6, -10]); b.pose([10, 1.6, 10]); // spawn far apart
await until(() => a.phase === 'play' && b.phase === 'play', 9000);
await sleep(120);
let roles = a.state.p.map((p) => p.r);
assert.equal(roles.filter((r) => r === 'monster').length, 1);
assert.equal(a.state.p.find((p) => p.id === a.id).hat, 'crown');
ok('round starts with one monster; cosmetics sync');

// infection tag: put the monster on the survivor
const mon = a.state.p.find((p) => p.r === 'monster').id === a.id ? a : b;
const sur = mon === a ? b : a;
sur.pose([10, 1.6, 10]); mon.pose([-10, 1.6, -10]);
await sleep(3300); // spawn grace
mon.pose([-10, 1.6, -10]);
assert.equal(a.state.p.filter((p) => p.r === 'monster').length, 1, 'far apart: no tag');
mon.pose([10.2, 1.6, 10]);
await until(() => a.state.p.every((p) => p.r === 'monster'));
ok('infection tag converts survivor');
await until(() => a.rewards.length && b.rewards.length);
assert.ok(a.rewards[0].coins > 0);
ok('round end rewards coins');

// reach rules: unmodded room rejects an over-long arm, modded accepts it
{
  const m1 = await client('M1'), s1 = await client('S1');
  m1.send({ t: 'create', mode: 'infection', level: 1, modded: false });
  await until(() => m1.code);
  s1.send({ t: 'join', code: m1.code });
  await until(() => s1.code === m1.code);
  await until(() => m1.phase === 'play', 12000);
  const mm = m1.state.p.find((p) => p.r === 'monster').id === m1.id ? m1 : s1;
  const ss = mm === m1 ? s1 : m1;
  ss.pose([5, 1.6, 5]); mm.pose([0, 1.6, 0], [4.9, 1.6, 5], [4.9, 1.6, 5]); // hands 6m from head: fake long arms
  await sleep(3800);
  assert.equal(m1.state.p.filter((p) => p.r === 'monster').length, 1, 'unmodded: long arm rejected');
  ok('unmodded room rejects long-arm tags');

  const m2 = await client('M2'), s2 = await client('S2');
  m2.send({ t: 'create', mode: 'infection', level: 1, modded: true });
  await until(() => m2.code && m2.modded);
  s2.send({ t: 'join', code: m2.code });
  await until(() => s2.code === m2.code);
  await until(() => m2.phase === 'play', 12000);
  const mm2 = m2.state.p.find((p) => p.r === 'monster').id === m2.id ? m2 : s2;
  const ss2 = mm2 === m2 ? s2 : m2;
  ss2.pose([5, 1.6, 5]); mm2.pose([0, 1.6, 0], [4.9, 1.6, 5], [4.9, 1.6, 5]);
  await until(() => m2.state.p.every((p) => p.r === 'monster'));
  ok('modded room accepts long-arm tags');
}

// bad code, leave, empty room cleanup
{
  const x = await client('X');
  x.send({ t: 'join', code: '0000' });
  await until(() => x.error);
  ok('bad join code rejected');
  x.send({ t: 'create', mode: 'casual', level: 5 });
  await until(() => x.code);
  const before = srv.rooms.size;
  x.send({ t: 'leave' });
  await until(() => srv.rooms.size === before - 1);
  ok('empty room removed after leave');
}
console.log(`\nall passed: ${pass}`);
await srv.close();
process.exit(0);
