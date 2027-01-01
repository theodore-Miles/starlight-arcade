// Multiplayer: everyone who has the game open at the same time drives in the same city.
// Each player sends their own car's position about 15 times a second; other cars are drawn smoothly between updates.
import * as THREE from 'three';
import { W, turn } from './warp.js';
import { CARS } from './cars-data.js';
import * as L from './layout.js';

const num = (v, lo, hi, d = 0) => typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d;
const usd = n => '$' + Math.round(n).toLocaleString('en-US');

export function startNet(G) {
  const others = new Map(); let room = null, user = null, myId = null, sendT = 0, honks = 0, ann = null, started = performance.now();
  const names = {}, wantNames = new Set(); let lookup = 0;
  const net = { myPeer: () => room?.peers().find(p => p.sameTab)?.peer || null, others, update, collide, honk, announce, dots, list: () => [...others.values()], online: () => !!room && room.connected() };

  (async () => {
    const cl = window.claude; if (!cl?.use) return;
    try { user = await cl.use('user'); myId = user ? await user.id() : null; } catch { }
    try { room = await cl.use('room'); } catch { room = null; }
    if (room) G.onlineChanged?.(true);
  })();

  function nameOf(o) { return (o.by && names[o.by]) || o.nm || 'Player'; }
  async function resolveNames() { if (!user || !wantNames.size || performance.now() - lookup < 1000) return; lookup = performance.now(); try { const ids = [...wantNames], ps = await user.profiles(ids); for (const id of ids) { names[id] = (ps?.[id]?.name || '').slice(0, 24); wantNames.delete(id); } } catch { } }

  function tag(text) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 64; const x = c.getContext('2d');
    x.font = 'bold 30px "Barlow Condensed", Arial, sans-serif'; const w = Math.min(244, x.measureText(text).width + 28);
    x.fillStyle = 'rgba(15,16,18,.72)'; x.beginPath(); x.roundRect(128 - w / 2, 8, w, 48, 10); x.fill(); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, 128, 33, 230);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true })); s.scale.set(3.2, .8, 1); s.renderOrder = 10; return s;
  }
  function build(o, id) { // a fresh model of their car, painted their colour
    if (o.model) G.scene.remove(o.model.root);
    o.id = id; o.model = G.build(id); o.mat = G.paintMat.clone(); o.mat.color.setHex(o.paint);
    o.model.root.traverse(m => { if (m.isMesh && m.material === G.paintMat) m.material = o.mat; });
    G.scene.add(o.model.root); o.model.root.add(o.tag); o.tag.position.y = CARS[id].high - CARS[id].ride + 1.1;
  }
  function remove(peer) { const o = others.get(peer); if (!o) return; G.scene.remove(o.model.root); o.mat.dispose(); o.tag.material.map.dispose(); o.tag.material.dispose(); others.delete(peer); G.toast(nameOf(o) + ' left the city'); }

  const qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
  function update(dt, playing) {
    if (!room) return; const now = performance.now();
    // send my car
    if ((sendT += dt) > .066) { sendT = 0; const c = G.car, r = v => Math.round(v * 100) / 100;
      room.presence({ p: c.p.map(r), q: c.q.map(v => Math.round(v * 1000) / 1000), v: c.v.map(r), c: c.id, k: G.paintMat.color.getHex(), f: c.flying ? 1 : 0, n: G.nitroOn() ? 1 : 0, pl: playing ? 1 : 0, m: Math.round(G.save.money), best: Math.round(G.save.best), h: honks, a: ann, u: myId, nm: G.myName?.() || null, ...(G.extra?.() || {}) }).catch(() => { }); }
    // everyone else
    const seen = new Set();
    for (const p of room.peers()) {
      if (p.sameTab || p.kind !== 'viewer') continue; const pr = p.presence; if (!pr || !Array.isArray(pr.p) || !Array.isArray(pr.q)) continue; seen.add(p.peer);
      let o = others.get(p.peer); const by = p.by || (typeof pr.u === 'string' ? pr.u : null); if (by && !(by in names)) wantNames.add(by);
      if (!o) { o = { peer: p.peer, by, paint: 0xa30d12, tag: tag('...'), shown: '', p: [0, 0, 0], q: [0, 0, 0, 1], v: [0, 0, 0], tp: [0, 0, 0], tq: [0, 0, 0, 1], t: now, spin: 0, h: num(pr.h, 0, 1e9), at: num(pr.a?.t, 0, 1e15), fly: 0, fresh: 1 }; others.set(p.peer, o); }
      if (o.last !== pr) { o.last = pr; const E = L.SIZE + 30;
        o.tp = [num(pr.p[0], -E, E), num(pr.p[1], -20, 400), num(pr.p[2], L.NORTH.z0 - 30, E)]; const q = [0, 1, 2, 3].map(i => num(pr.q[i], -1, 1)), ql = Math.hypot(...q) || 1; o.tq = q.map(v => v / ql);
        o.v = Array.isArray(pr.v) ? [0, 1, 2].map(i => num(pr.v[i], -120, 120)) : [0, 0, 0]; o.t = now; o.flying = !!pr.f; o.playing = !!pr.pl; o.money = num(pr.m, 0, 1e12); o.nm = typeof pr.nm === 'string' ? pr.nm.replace(/[\p{Cc}\p{Cf}]/gu, '').slice(0, 16) : ''; o.best = num(pr.best, 0, 1e12);
        const id = CARS[pr.c] ? pr.c : 'gt', paint = num(pr.k, 0, 0xffffff, 0xa30d12) | 0; if (paint !== o.paint) { o.paint = paint; if (o.mat) o.mat.color.setHex(paint); }
        if (!o.model || o.id !== id) build(o, id);
        if (o.fresh) { o.p = [...o.tp]; o.q = [...o.tq]; o.fresh = 0; o.joinAt = now; }
        const h = num(pr.h, 0, 1e9); if (h > o.h) { const d = Math.hypot(o.p[0] - G.car.p[0], o.p[2] - G.car.p[2]); if (d < 120) G.play('horn', Math.max(.15, 1 - d / 120)); } o.h = h;
        const at = num(pr.a?.t, 0, 1e15); if (at > o.at && typeof pr.a?.x === 'string' && now - started > 3000) G.toast(nameOf(o) + ': ' + pr.a.x.slice(0, 60)); o.at = at; }
      const nm = nameOf(o) + (o.playing ? '' : ' (paused)'); if (nm !== o.shown) { o.shown = nm; const t = tag(nm); o.model?.root.remove(o.tag); o.tag.material.map.dispose(); o.tag = t; if (o.model) { o.model.root.add(t); t.position.y = CARS[o.id].high - CARS[o.id].ride + 1.1; } }
    }
    for (const o of others.values()) if (o.joinAt && ((o.by && names[o.by]) || now - o.joinAt > 3000)) { o.joinAt = 0; G.toast(nameOf(o) + ' joined the city'); }
    for (const k of [...others.keys()]) if (!seen.has(k)) remove(k);
    resolveNames();
    // move each car smoothly toward where it should be now
    const f = 1 - Math.exp(-dt * 12);
    for (const o of others.values()) { if (!o.model) continue; const ahead = Math.min(.3, (now - o.t) / 1000), tx = o.tp.map((v, i) => v + o.v[i] * ahead);
      if (Math.hypot(tx[0] - o.p[0], tx[2] - o.p[2]) > 25) o.p = tx; else for (let i = 0; i < 3; i++) o.p[i] += (tx[i] - o.p[i]) * f;
      qa.set(...o.q); qb.set(...o.tq); qa.slerp(qb, f); o.q = [qa.x, qa.y, qa.z, qa.w];
      const s = CARS[o.id], root = o.model.root, spd = Math.hypot(o.v[0], o.v[2]); { const w = W(o.p[0], o.p[2]); root.position.set(w[0], o.p[1], w[1]); root.quaternion.copy(qa).premultiply(G.yaw(turn(o.p[0], o.p[2]))); } o.spin += spd * dt / s.r; o.fly += ((o.flying ? 1 : 0) - o.fly) * Math.min(1, dt * 4);
      o.model.wheels.forEach((w, k) => { w.hub.position.y = s.r - s.ride + o.fly * .18; w.hub.rotation.z = (k % 2 ? -1 : 1) * o.fly * Math.PI / 2; w.spin.rotation.x = o.spin; });
      const X = o.model.extra; if (X?.wings) X.wings.forEach(w => { w.visible = o.fly > .04; w.scale.x = w.userData.s * Math.max(.04, o.fly); }); }
  }
  // bump into other players' cars (each player moves only their own car)
  function collide() {
    const c = G.car;
    for (const o of others.values()) { if (!o.model) continue; const s = CARS[o.id], dx = c.p[0] - o.p[0], dz = c.p[2] - o.p[2], dy = c.p[1] - o.p[1], d = Math.hypot(dx, dz), R = 2.3 + (s.half - .95);
      if (d > R || Math.abs(dy) > 1.6 || d < .01) continue; const n = [dx / d, 0, dz / d], vn = (c.v[0] - o.v[0]) * n[0] + (c.v[2] - o.v[2]) * n[2]; c.p[0] += n[0] * (R - d) * .5; c.p[2] += n[2] * (R - d) * .5;
      if (vn < 0) { const j = -vn * (1.3 * s.mass / (s.mass + c.spec.mass)); c.v[0] += n[0] * j; c.v[2] += n[2] * j; c.w[1] += (Math.random() - .5) * j * .3; if (-vn > 3) G.bump(-vn * .7, [c.p[0] - n[0], c.p[1], c.p[2] - n[2]]); } }
  }
  function honk() { honks++; G.play('horn', 1); }
  function announce(x) { ann = { t: Date.now(), x }; }
  function dots() { return [...others.values()].map(o => ({ x: o.p[0], z: o.p[2], c: '#' + o.paint.toString(16).padStart(6, '0') })); }
  return net;
}
