// Arcade rigid-body car: four sprung wheels, tyre grip, air control and solid collisions.
import { ground, near, tunnelAt, UNDER } from './layout.js';
import { CARS } from './cars-data.js';
export const CONFIG = {
  gravity: 10.5, accel: 12, topSpeed: 52, reverse: 14, brake: 20, nitroAccel: 13, nitroTop: 74,
  spring: 52, damper: 6.5, ride: .55, grip: 1.75, driftGrip: .62, steer: .58,
  airAccel: 13, airRate: 5.6, airDamp: 1.5
};
const HX = .92, WF = 1.49, WR = -1.31, IX = 1.75, IY = 1.95, IZ = .55;
export const WHEELS = [[HX, WF], [-HX, WF], [HX, WR], [-HX, WR]];
// Gears: each one tops out at this share of the car's top speed. Low gears pull harder.
export const GEARS = [0, .22, .38, .56, .74, .92, 1.5];
const PULL = [0, 1.38, 1.26, 1.16, 1.1, 1.06, 1.02], BOG = [0, 1, .6, .42, .32, .26, .22];

export class Car {
  constructor() { this.use('gt'); this.reset(0, 0, 0); this.up = { engine: 0, nitro: 0, grip: 0 }; }
  use(id) { // switch to another car's size, weight and power
    const c = this.spec = CARS[id], h = c.ride; this.id = id; this.flying = false; this.manual ??= false; this.gear = 1; this.rpm = .2; this.cut = 0;
    this.wheels = [[c.hx, c.wf], [-c.hx, c.wf], [c.hx, c.wr], [-c.hx, c.wr]]; this.body = []; this.rim = [[-c.half, c.zr], [c.half, c.zr], [-c.half, c.zf], [c.half, c.zf], [-c.half - .05, 0], [c.half + .05, 0], [0, c.zf + .1], [0, c.zr - .1]];
    for (const x of [-c.half, c.half]) for (const z of [c.zr + .05, c.zf - .1]) this.body.push([x, c.r * .8 - h, z]); for (const x of [-.6, .6]) for (const z of [-1.1, .7]) this.body.push([x, c.high - h + .05, z]);
  }
  fly(on) { // the roadster folds out its wings
    if (on && !this.spec.fly) return; this.flying = on;
    if (on) this.fl = { s: Math.max(Math.hypot(this.v[0], this.v[2]), 12), c: .7, t: 0, yaw: Math.atan2(this.F[0], this.F[2]), bob: 0 }; else this.w = [0, 0, 0];
  }
  flyStep(dt, inp) { // simple, friendly flying: gas faster, brake down, drift up, steer to turn
    const S = this.spec, p = this.p, v = this.v, f = this.fl, top = (inp.nitro ? 1.45 : 1) * S.top * (1 + this.up.engine * .05);
    const want = inp.gas ? top : inp.brake ? 10 : 24; f.s += Math.max(-18 * dt, Math.min(14 * dt, want - f.s));
    f.c += ((inp.drift ? 1 : 0) - (inp.brake ? 1 : 0) - f.c) * Math.min(1, dt * 3); f.t += (inp.steer - f.t) * Math.min(1, dt * 4); f.yaw += f.t * 1.5 * dt; f.bob += dt * 2;
    v[0] = Math.sin(f.yaw) * f.s; v[2] = Math.cos(f.yaw) * f.s; v[1] = f.c * 13 + Math.sin(f.bob) * .3; if (p[1] > 180 && v[1] > 0) v[1] = 0;
    const h = a => [Math.sin(a / 2), Math.cos(a / 2)], [ys, yc] = h(f.yaw), [ps, pc] = h(-f.c * .28), [rs, rc] = h(-f.t * .5);
    const a = [yc * ps, ys * pc, -ys * ps, yc * pc]; // yaw then pitch
    this.q = [a[0] * rc + a[1] * rs, a[1] * rc - a[0] * rs, a[3] * rs + a[2] * rc, a[3] * rc - a[2] * rs]; // then roll
    this.w = [0, 0, 0]; this.impact = 0; this.roofHit = 0; this.contact = 0; this.air += dt; this.slip = 0; for (let k = 0; k < 4; k++) this.comp[k] += (-.12 - this.comp[k]) * Math.min(1, dt * 6);
    this.basis(); this.walls(); for (let i = 0; i < 3; i++) p[i] += v[i] * dt;
    const g = ground(p[0], p[2], p[1] + 1); if (p[1] - S.ride < g.h) p[1] = g.h + S.ride; if (this.impact > 6) f.s *= .4;
    this.spin += f.s * dt / S.r * .3; this.basis();
  }
  shift(d) { if (this.cut > 0) return 0; const g = this.gear + d; if (g < 1 || g > 6) return 0; const at = this.rpm; this.gear = g; this.cut = .13; return d > 0 && at > .86 && at < 1.03 ? 2 : 1; }
  reset(x, z, yaw, y) {
    this.p = [x, (y ?? ground(x, z, 2).h) + this.spec.ride, z]; this.v = [0, 0, 0]; this.w = [0, 0, 0];  // w is in the car's own axes
    this.q = [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)]; this.comp = [0, 0, 0, 0]; this.contact = 0; this.air = 0; this.steer = 0; this.spin = 0; this.slip = 0; this.roofHit = 0; this.impact = 0; this.surface = 'road'; this.flying = false; this.basis();
  }
  basis() { // rows of the rotation: R = right (+x), U = up, F = forward (+z)
    const [x, y, z, w] = this.q;
    this.R = [1 - 2 * (y * y + z * z), 2 * (x * y + w * z), 2 * (x * z - w * y)];
    this.U = [2 * (x * y - w * z), 1 - 2 * (x * x + z * z), 2 * (y * z + w * x)];
    this.F = [2 * (x * z + w * y), 2 * (y * z - w * x), 1 - 2 * (x * x + y * y)];
  }
  toWorld(l) { const { R, U, F } = this; return [0, 1, 2].map(i => R[i] * l[0] + U[i] * l[1] + F[i] * l[2]); }
  velAt(r) { const o = this.toWorld(this.w), v = this.v; return [v[0] + o[1] * r[2] - o[2] * r[1], v[1] + o[2] * r[0] - o[0] * r[2], v[2] + o[0] * r[1] - o[1] * r[0]]; }
  impulse(r, j) { // j is an impulse per unit mass
    const { v, w, R, U, F } = this; for (let i = 0; i < 3; i++) v[i] += j[i];
    const t = [r[1] * j[2] - r[2] * j[1], r[2] * j[0] - r[0] * j[2], r[0] * j[1] - r[1] * j[0]];
    w[0] += dot(t, R) / IX; w[1] += dot(t, U) / IY; w[2] += dot(t, F) / IZ;
  }
  invMass(r, n) { const t = [r[1] * n[2] - r[2] * n[1], r[2] * n[0] - r[0] * n[2], r[0] * n[1] - r[1] * n[0]]; return 1 + dot(t, this.R) ** 2 / IX + dot(t, this.U) ** 2 / IY + dot(t, this.F) ** 2 / IZ; }
  get speed() { return dot(this.v, this.F); }
  step(dt, inp) {
    const C = CONFIG, S = this.spec, { p, v, w, up } = this; this.basis();
    if (this.flying) return this.flyStep(dt, inp);
    this.impact = 0; this.roofHit = 0; v[1] -= C.gravity * dt;
    const spd = this.speed, aspd = Math.hypot(...v), power = 1 + up.engine * .14;
    const top = (inp.nitro ? S.top + C.nitroTop - C.topSpeed : S.top) * (1 + up.engine * .05);
    // gearbox: automatic picks for you, manual leaves it to the player
    const vv = Math.max(spd, 0), gt = g => GEARS[g] * S.top * (1 + up.engine * .05); if (this.cut > 0) this.cut -= dt;
    if (!this.manual) { if (this.gear < 6 && vv > gt(this.gear) * .97) this.gear++; else if (this.gear > 1 && vv < gt(this.gear - 1) * .8) this.gear--; }
    const raw = vv / gt(this.gear); this.rpm += (Math.max(.17, spd < -.5 ? -spd / 16 : raw) - this.rpm) * Math.min(1, dt * 18);
    const pull = !this.manual ? 1 : this.cut > 0 ? 0 : raw > 1 ? -.12 : PULL[this.gear] * Math.min(1, BOG[this.gear] + raw * 1.5);
    const maxSteer = C.steer / (1 + aspd * .042); this.steer += (inp.steer * maxSteer - this.steer) * Math.min(1, dt * 9);
    let contact = 0, side = 0;
    this.tick = !this.tick;
    for (let m = 0; m < 4; m++) {
      const k = this.tick ? m : m ^ 1; // alternate sides so the car never pulls to one side
      const [x, z] = this.wheels[k], r = this.toWorld([x, 0, z]), py = p[1] + r[1], g = ground(p[0] + r[0], p[2] + r[2], py - S.ride + .67);
      const n = [g.nx, g.ny, g.nz], un = dot(this.U, n), dist = (py - g.h) * g.ny, c = Math.min(S.ride - dist, .5);
      if (c <= 0 || un < .35) { this.comp[k] += (-.12 - this.comp[k]) * Math.min(1, dt * 12); continue; }
      contact++; this.comp[k] = Math.min(c, .3); this.surface = g.kind;
      const vw = this.velAt(r), vn = dot(vw, n); this.impulse(r, n.map(a => a * Math.max(0, C.spring * c - C.damper * vn) * dt));
      // tyre directions in the ground plane
      const a = k < 2 ? this.steer : 0, cs = Math.cos(a), sn = Math.sin(a); let f = [0, 1, 2].map(i => this.F[i] * cs + this.R[i] * sn);
      const fn = dot(f, n); f = norm(f.map((e, i) => e - n[i] * fn)); const s = cross(n, f);
      const vf = dot(vw, f), vs = dot(vw, s), grip = C.gravity / 4 * (S.grip + up.grip * .14) * (inp.drift && k > 1 ? C.driftGrip * .6 : 1) * (g.kind === 'ramp' ? 1.3 : 1);
      let drive = 0;
      if (inp.gas > 0) drive = spd < top ? S.accel * power * (1 - .55 * vv / top) / 4 * pull : 0;
      if (inp.brake > 0) drive = spd > 1 ? -C.brake / 4 : spd > -C.reverse ? -C.accel * .6 / 4 : 0;
      if (inp.nitro && spd < top && pull >= 0) drive += C.nitroAccel / 4;
      if (inp.drift && k > 1) drive -= Math.sign(vf) * Math.min(Math.abs(vf), 1) * 1.6;
      if (!inp.gas && !inp.brake) drive -= vf * .07;
      const lat = Math.max(-grip, Math.min(grip, -vs * 17)); side += Math.abs(vs);
      const j = f.map((e, i) => (e * drive + s[i] * lat) * dt), rr = r.map((e, i) => e - this.U[i] * e * 0); rr[1] = r[1] - .12;
      this.impulse(rr, j);
    }
    this.slip = contact ? side / contact : 0; this.contact = contact;
    if (contact >= 2) { this.air = 0; const d = Math.exp(-dt * 1.1); w[0] *= d; w[1] *= Math.exp(-dt * 1.6); w[2] *= d; v[1] -= aspd * .035 * dt * (contact === 4 ? 1 : 0); }
    else if (!contact) {
      this.air += dt; const ctl = (i, t) => { if (t) w[i] += Math.max(-C.airAccel * S.flip * dt, Math.min(C.airAccel * S.flip * dt, t * C.airRate * S.flip - w[i])); else w[i] *= Math.exp(-dt * C.airDamp); };
      ctl(0, inp.pitch); ctl(1, inp.yaw); ctl(2, inp.roll);
      // help the car level out just before it lands, unless it is upside down
      const g = ground(p[0] + v[0] * .25, p[2] + v[2] * .25, p[1]), hgt = p[1] - g.h;
      if (!inp.pitch && !inp.roll && v[1] < 0 && hgt < 9 && this.U[1] > .1) { const t = cross(this.U, [g.nx, g.ny, g.nz]), k = 16 * dt; w[0] += dot(t, this.R) * k; w[2] += dot(t, this.F) * k; w[0] *= 1 - dt * 3; w[2] *= 1 - dt * 3; }
    }
    const drag = 1 - dt * .0006 * aspd; v[0] *= drag; v[2] *= drag;
    for (const b of this.body) { // bodywork against surfaces
      const r = this.toWorld(b), px = p[0] + r[0], py = p[1] + r[1], pz = p[2] + r[2], g = ground(px, pz, Math.max(py + .6, p[1])), pen = (g.h - py) * g.ny;
      if (pen <= 0) continue;
      const n = [g.nx, g.ny, g.nz], vp = this.velAt(r), vn = dot(vp, n); for (let i = 0; i < 3; i++) p[i] += n[i] * pen * .35;
      if (b[1] > 0) this.roofHit = 1;
      if (vn < 0) { const j = -vn * 1.08 / this.invMass(r, n); this.impact = Math.max(this.impact, b[1] > 0 ? -vn : -vn * .5); const t = vp.map((e, i) => e - n[i] * vn), tl = Math.hypot(...t) || 1, f = Math.min(j * .28, tl * .3); this.impulse(r, n.map((e, i) => e * j - t[i] / tl * f)); this.scrape = [px, g.h + .05, pz, tl]; }
    }
    this.walls();
    for (let i = 0; i < 3; i++) p[i] += v[i] * dt;
    this.spin += spd * dt / S.r;
    const m = Math.hypot(...w); if (m > 9) for (let i = 0; i < 3; i++) w[i] *= 9 / m;
    const o = this.toWorld(w), [qx, qy, qz, qw] = this.q, h = dt / 2;
    this.q = norm([qx + h * (o[0] * qw + o[1] * qz - o[2] * qy), qy + h * (o[1] * qw + o[2] * qx - o[0] * qz), qz + h * (o[2] * qw + o[0] * qy - o[1] * qx), qw - h * (o[0] * qx + o[1] * qy + o[2] * qz)]);
    this.basis();
  }
  walls() {
    const { p } = this;
    for (const [x, z] of this.rim) {
      const r = this.toWorld([x, 0, z]), px = p[0] + r[0], py = p[1] + r[1], pz = p[2] + r[2], c = near(px, pz);
      if (py < -1) { const t = tunnelAt(px, pz), lim = UNDER.half - .35; if (t && t.d > lim && t.d < 11) { const n = t.side > 0 ? [t.p[3], 0, -t.p[2]] : [-t.p[3], 0, t.p[2]]; this.push(r, n, t.d - lim, 'tunnel'); } }
      for (const s of c.s) if (px > s.x0 && px < s.x1 && pz > s.z0 && pz < s.z1 && py < s.h - .12 && py > s.y0 - .5) {
        const d = [px - s.x0, s.x1 - px, pz - s.z0, s.z1 - pz], i = d.indexOf(Math.min(...d)); this.push(r, i === 0 ? [-1, 0, 0] : i === 1 ? [1, 0, 0] : i === 2 ? [0, 0, -1] : [0, 0, 1], d[i], s);
      }
      for (const q of c.r) if (px > q.x0 && px < q.x1 && pz > q.z0 && pz < q.z1 && py > q.base - .3) {
        const a = q.dir * Math.PI / 2, fx = Math.round(Math.sin(a)), fz = Math.round(Math.cos(a)), al = (px - q.x) * fx + (pz - q.z) * fz, sd = (px - q.x) * fz - (pz - q.z) * fx, h = q.base + q.h * Math.pow(Math.max(al / q.len, 0), q.pow);
        if (h < py + .35) continue;
        const back = q.len - al, lf = q.w / 2 - Math.abs(sd); if (back < lf) this.push(r, [fx, 0, fz], back, q); else { const g = Math.sign(sd); this.push(r, [fz * g, 0, -fx * g], lf, q); }
      }
    }
  }
  push(r, n, pen, what) {
    const { p } = this; p[0] += n[0] * pen; p[2] += n[2] * pen; const rr = [r[0], 0, r[2]], vp = this.velAt(rr), vn = dot(vp, n); if (vn >= 0) return;
    const j = -vn * 1.22 / this.invMass(rr, n), t = vp.map((e, i) => e - n[i] * vn), tl = Math.hypot(t[0], t[2]) || 1, f = Math.min(j * .12, tl * .3);
    this.impact = Math.max(this.impact, -vn); this.hit = what; this.hitN = n; this.hitP = [p[0] + r[0], p[1], p[2] + r[2]]; this.scrape = [p[0] + r[0], p[1], p[2] + r[2], tl];
    this.impulse(rr, [n[0] * j - t[0] / tl * f, 0, n[2] * j - t[2] / tl * f]);
  }
}
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const norm = a => { const l = Math.hypot(...a) || 1; return a.map(e => e / l); };
