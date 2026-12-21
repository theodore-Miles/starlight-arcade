// Builds everything you see in the city from layout.js.
import * as THREE from 'three';
import * as L from './layout.js';
const { rnd } = L;

class Geo { // collects quads into one mesh
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; }
  quad(a, b, c, d, uv, col = [1, 1, 1], col2 = col) { // a,b bottom; c,d top (counter-clockwise)
    const k = this.p.length / 3, e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], f = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    const n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], l = Math.hypot(...n) || 1;
    this.p.push(...a, ...b, ...c, ...d); for (let q = 0; q < 4; q++) { this.n.push(n[0] / l, n[1] / l, n[2] / l); this.c.push(...(q < 2 ? col : col2)); }
    const [u0, v0, u1, v1] = uv; this.u.push(u0, v0, u1, v0, u1, v1, u0, v1); this.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  flat(x0, z0, x1, z1, y, s, col) { const k = this.p.length / 3; for (const [x, z] of [[x0, z1], [x1, z1], [x1, z0], [x0, z0]]) { this.p.push(x, y, z); this.n.push(0, 1, 0); this.u.push(x / s, -z / s); this.c.push(...(col || [1, 1, 1])); } this.i.push(k, k + 1, k + 2, k, k + 2, k + 3); }
  // four walls; uv(width,height) gives texture repeats
  walls(x, z, w, d, y0, y1, uv, col, aoBase = 0) {
    const a = x - w / 2, b = x + w / 2, c = z - d / 2, e = z + d / 2, lo = aoBase ? col.map(v => v * .5) : col;
    const side = (p, q, len) => { const [ru, rv, v0 = 0] = uv(len, y1 - y0); const m = aoBase ? Math.min(y0 + 4, y1) : y0;
      if (aoBase && m < y1) { const vm = v0 + rv * (m - y0) / (y1 - y0); this.quad([p[0], y0, p[1]], [q[0], y0, q[1]], [q[0], m, q[1]], [p[0], m, p[1]], [0, v0, ru, vm], lo, col); this.quad([p[0], m, p[1]], [q[0], m, q[1]], [q[0], y1, q[1]], [p[0], y1, p[1]], [0, vm, ru, v0 + rv], col); }
      else this.quad([p[0], y0, p[1]], [q[0], y0, q[1]], [q[0], y1, q[1]], [p[0], y1, p[1]], [0, v0, ru, v0 + rv], lo, col); };
    side([a, e], [b, e], w); side([b, c], [a, c], w); side([b, e], [b, c], d); side([a, c], [a, e], d);
  }
  box(x, z, w, d, y0, y1, s, col) { this.walls(x, z, w, d, y0, y1, (l, h) => [l / s, h / s], col || [1, 1, 1]); this.flat(x - w / 2, z - d / 2, x + w / 2, z + d / 2, y1, s, col); }
  build(mat, cast = true) {
    const g = new THREE.BufferGeometry(); const f = (n, a, s) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, s));
    f('position', this.p, 3); f('normal', this.n, 3); f('uv', this.u, 2); f('color', this.c, 3); g.setIndex(this.i); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat); m.castShadow = cast; m.receiveShadow = true; return m;
  }
}
const FACADE = { brick: [12, 10.5, 4, 3], glass: [12, 12, 8, 3], stone: [14, 12, 4, 3], ribbon: [12, 10.5, 4, 3], grid: [14, 11, 4, 3] }; // tile metres, bays, floors

export function makeMaterials(tex, aniso) {
  const T = (n, srgb) => { const t = tex[n]; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  const pbr = (n, o = {}, orm = true, nrm = true) => { const m = new THREE.MeshStandardMaterial({ map: T(n + '_c', 1), vertexColors: true, roughness: 1, metalness: 0, ...o }); if (nrm) m.normalMap = T(n + '_n'); if (orm) { m.roughnessMap = m.metalnessMap = T(n + '_o'); m.metalness = 1; } return m; };
  // second, larger sampling of the same texture hides tiling on big ground areas
  const macro = m => { m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
    vec3 mac = texture2D(map, vMapUv*.093+.37).rgb; float ml = dot(mac, vec3(.333)); vec3 avg = textureLod(map, vMapUv, 9.).rgb; diffuseColor.rgb *= mix(1., ml/dot(avg,vec3(.333)), .75);`); }; return m; };
  const M = { asphalt: macro(pbr('asphalt', { color: 0xfff6ea, normalScale: new THREE.Vector2(.8, .8) })), pave: macro(pbr('pave', { roughness: .88 }, false)), conc: pbr('conc', { roughness: .9 }, false), grass: macro(pbr('grass', { roughness: .95, normalScale: new THREE.Vector2(1.4, 1.4) }, false)), shop: pbr('shop'), ramp: pbr('ramp', { roughness: .55, metalness: .25 }, false), hazard: pbr('hazard', { roughness: .6 }, false, false) };
  for (const k in FACADE) M[k] = pbr(k);
  M.glass.envMapIntensity = 1.35;
  M.paint = new THREE.MeshStandardMaterial({ vertexColors: true, alphaMap: T('paint_a'), transparent: true, roughness: .7, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, depthWrite: false });
  M.metal = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .42, metalness: .75, side: THREE.DoubleSide });
  M.boards = new THREE.MeshStandardMaterial({ map: T('boards', 1), roughness: .45, emissiveMap: tex.boards, emissive: 0xffffff, emissiveIntensity: .12 });
  return M;
}

export function buildCity(scene, M, tex, treeData) {
  const G = {}; const g = k => G[k] ||= new Geo();
  // ground: road slab everywhere, raised blocks on top
  for (let x = -7; x < 7; x++) for (let z = -7; z < 7; z++) g('asphalt').flat(x * 40, z * 40, x * 40 + 40, z * 40 + 40, 0, 8);
  for (const b of L.blocks) {
    const a = L.BLOCK_HALF, l = L.LOT_HALF, { x, z, t } = b;
    const dim = t === 'S' || t === 'D' ? [.72, .71, .7] : undefined, top = t === 'P' ? 'grass' : t === 'S' || t === 'D' ? 'conc' : 'pave';
    g('pave').flat(x - a, z - a, x + a, z - l, L.KERB, 4); g('pave').flat(x - a, z + l, x + a, z + a, L.KERB, 4); g('pave').flat(x - a, z - l, x - l, z + l, L.KERB, 4); g('pave').flat(x + l, z - l, x + a, z + l, L.KERB, 4);
    g(top).flat(x - l, z - l, x + l, z + l, L.KERB, top === 'grass' ? 5 : 6, dim);
    g('conc').walls(x, z, 2 * a, 2 * a, 0, L.KERB + .002, (w, h) => [w / 6, h / 6], [1.15, 1.12, 1.05]);
    if (t === 'P') { for (const [w, d] of [[4, 56], [56, 4]]) g('pave').flat(x - w / 2, z - d / 2, x + w / 2, z + d / 2, L.KERB + .012 + w * 1e-4, 4, [1.1, 1, .85]); g('conc').box(x, z, 9, 9, L.KERB, .55, 6, [1.1, 1.08, 1]); g('conc').box(x, z, 3, 3, .55, 2.2, 6, [1.1, 1.08, 1]); g('metal').box(x, z, .9, .9, 2.2, 5.2, 1, [.5, .36, .2]); }
  }
  for (const s of [-1, 1]) { g('pave').flat(s > 0 ? 248 : -280, -280, s > 0 ? 280 : -248, 280, L.KERB, 4); g('pave').flat(-248, s > 0 ? 248 : -280, 248, s > 0 ? 280 : -248, L.KERB, 4); }
  // road paint
  const W = [.86, .86, .82], Y = [.86, .58, .10], P = g('paint'), mark = (x, z, w, d, c) => { const k = P.p.length; P.flat(x - w / 2, z - d / 2, x + w / 2, z + d / 2, .012, 3.1, c); };
  for (const r of L.ROADS) for (const c of [-200, -120, -40, 40, 120, 200]) for (const swap of [0, 1]) {
    const m = (u, v, w, d, col) => swap ? mark(v, u, d, w, col) : mark(u, v, w, d, col);
    for (const s of [-.16, .16]) m(r + s, c, .12, 54, Y);
    for (const s of [-1, 1]) { m(r + s * 5.5, c, .1, 54, W); m(r + s * 4, c + s * (swap ? 1 : -1) * 27.6, 7, .4, W); for (let k = 0; k < 9; k++) m(r - 6.8 + k * 1.7, c + s * 30.2, .62, 3, W); }
  }
  // buildings
  for (const b of L.buildings) {
    const [tw, th, bays, fl] = FACADE[b.type], y0 = b.y0 || .1; let y = y0;
    if (b.shop && !b.y0) { g('shop').walls(b.x, b.z, b.w + .3, b.d + .3, .1, 4.8, l => [Math.max(1, Math.round(l / 6)) / 4, 1], [1, 1, 1]); g('conc').flat(b.x - b.w / 2 - .15, b.z - b.d / 2 - .15, b.x + b.w / 2 + .15, b.z + b.d / 2 + .15, 4.8, 6); y = 4.8; }
    const fh = th / fl, floors = Math.max(1, Math.round((b.h - y) / fh));
    g(b.type).walls(b.x, b.z, b.w, b.d, y, b.h, l => [Math.max(1, Math.round(l / (tw / bays))) / bays, floors / fl], b.tint, y < 1);
    const cc = b.type === 'glass' || b.type === 'grid' ? [.5, .52, .55] : b.type === 'brick' ? [.95, .85, .72] : [1.15, 1.1, 1];
    // cornice, roof, parapet, plant
    g('conc').walls(b.x, b.z, b.w + .7, b.d + .7, b.h - .7, b.h + .9, (w, h) => [w / 6, h / 6], cc); g('conc').flat(b.x - b.w / 2 - .35, b.z - b.d / 2 - .35, b.x + b.w / 2 + .35, b.z + b.d / 2 + .35, b.h + .9, 6, cc); g('conc').flat(b.x - b.w / 2 + .3, b.z - b.d / 2 + .3, b.x + b.w / 2 - .3, b.z + b.d / 2 - .3, b.h + .91, 6, [.55, .54, .53]);
    if (!b.podium) { for (let k = 0; k < 4; k++) { const s = 1.5 + rnd() * 2.5, h = 1.2 + rnd() * 2.4; g(k ? 'metal' : 'conc').box(b.x + (rnd() - .5) * (b.w - 8), b.z + (rnd() - .5) * (b.d - 8), s * 1.4, s, b.h + .9, b.h + .9 + h, 3, k ? [.45, .46, .47] : [.9, .86, .8]); }
      if (b.h > 60) g('metal').box(b.x, b.z, .35, .35, b.h, b.h + 16, 3, [.4, .4, .42]); }
    if ((b.type === 'ribbon' || b.type === 'brick') && !b.y0 && b.h < 45) for (let f = 1; f < floors; f++) if (b.type === 'ribbon') { const yy = y + f * fh; for (const s of [-1, 1]) g('conc').box(b.x, b.z + s * (b.d / 2 + .45), b.w * .5, .9, yy - .1, yy + .12, 6, cc); }
  }
  // decks, ramps
  for (const b of L.boxes) {
    g('conc').flat(b.x - b.w / 2, b.z - b.d / 2, b.x + b.w / 2, b.z + b.d / 2, b.h, 6, [.72, .71, .7]);
    if (b.garage) { // open parking floors behind concrete bands
      g('conc').walls(b.x, b.z, b.w, b.d, b.h - 1.1, b.h, (w, h) => [w / 6, h / 6], [1.1, 1.08, 1.02]); g('conc').walls(b.x, b.z, b.w, b.d, 2.2, 3.3, (w, h) => [w / 6, h / 6], [1.1, 1.08, 1.02]); g('conc').walls(b.x, b.z, b.w, b.d, .1, .9, (w, h) => [w / 6, h / 6], [1, .98, .92]); g('conc').walls(b.x, b.z, b.w - 2, b.d - 2, 0, b.h - .1, (w, h) => [w / 6, h / 6], [.09, .09, .1]);
      for (const s of [-1, 1]) { for (let k = -b.w / 2 + .4; k <= b.w / 2; k += (b.w - .8) / Math.round(b.w / 7)) g('conc').box(b.x + k, b.z + s * (b.d / 2 - .4), .7, .8, .1, b.h - .01, 6, [1, .98, .92]); for (let k = -b.d / 2 + .4; k <= b.d / 2; k += (b.d - .8) / Math.round(b.d / 7)) g('conc').box(b.x + s * (b.w / 2 - .4), b.z + k, .8, .7, .1, b.h - .01, 6, [1, .98, .92]); }
    } else g('hazard').walls(b.x, b.z, b.w, b.d, 0, b.h, (w, h) => [w / 2.4, h / 2.4], [1, 1, 1]);
  }
  for (const r of L.ramps) {
    const N = r.plain ? 1 : 12, y = t => r.base + r.h * Math.pow(t, r.pow), pt = (s, t) => { const p = L.rampPoint(r, s * r.w / 2, t * r.len); return [p.x, y(t) + .01, p.z]; }, k = r.plain ? 'conc' : 'ramp', side = r.plain ? 'conc' : 'hazard';
    for (let q = 0; q < N; q++) { const a = Math.max(q / N, .002), b = (q + 1) / N, va = a * r.len / r.w, vb = b * r.len / r.w;
      g(k).quad(pt(1, a), pt(-1, a), pt(-1, b), pt(1, b), [0, -va, 1, -vb]);
      for (const s of [-1, 1]) { // side panels, facing outward
        const P0 = s > 0 ? b : a, P1 = s > 0 ? a : b, A = pt(s, P0), B = pt(s, P1), gg = g(side), n = gg.p.length / 3, m = 2.4;
        gg.quad([A[0], r.base, A[2]], [B[0], r.base, B[2]], B, A, [0, 0, 1, 1]);
        [[P0, 0], [P1, 0], [P1, y(P1) - r.base], [P0, y(P0) - r.base]].forEach((e, i) => { gg.u[(n + i) * 2] = e[0] * r.len / m; gg.u[(n + i) * 2 + 1] = e[1] / m; }); } }
    const A = pt(1, 1), B = pt(-1, 1); g(side).quad([B[0], r.base, B[2]], [A[0], r.base, A[2]], A, B, [0, 0, r.w / 2.4, r.h / 2.4]); g(side).quad([A[0], r.base, A[2]], [B[0], r.base, B[2]], B, A, [0, 0, r.w / 2.4, r.h / 2.4]);
    // steel edge rails
    if (!r.plain) for (const s of [-1, 1]) for (let q = 0; q < 12; q++) { const a = pt(s, q / 12), b = pt(s, (q + 1) / 12); for (const o of [0]) g('metal').quad([a[0], a[1], a[2]], [b[0], b[1], b[2]], [b[0], b[1] + .12, b[2]], [a[0], a[1] + .12, a[2]], [0, 0, 1, 1], [.8, .8, .8]); }
  }
  // the wall of buildings around the map, then a hazy skyline
  const types = ['brick', 'stone', 'ribbon', 'grid', 'glass', 'brick'];
  for (let s = 0; s < 4; s++) for (let a = -278; a < 278; a += 28) { const h = 18 + rnd() * 34, t = types[Math.floor(rnd() * 6)], [tw, th, bays, fl] = FACADE[t], c = a + 14, sg = s % 2 ? 1 : -1, x = s < 2 ? c : sg * 266, z = s < 2 ? sg * 266 : c, col = [.8 + rnd() * .4, .85 + rnd() * .25, .85 + rnd() * .2];
    if (Math.abs(x) > 252 && Math.abs(z) > 252 && s >= 2) continue;
    g('shop').walls(x, z, 28.2, 28.2, .1, 4.8, () => [5 / 4, 1], [1, 1, 1]); g(t).walls(x, z, 28, 28, 4.8, h, l => [Math.round(28 / (tw / bays)) / bays, Math.round((h - 4.8) / (th / fl)) / fl], col); g('conc').box(x, z, 28.7, 28.7, h - .6, h + .8, 6, [.9, .87, .8]); }
  for (let k = 0; k < 170; k++) { const a = rnd() * 6.283, r = 330 + rnd() * 460, w = 22 + rnd() * 24, h = 25 + Math.pow(rnd(), 2.2) * 190 * (1 - Math.abs(r - 480) / 700), t = types[1 + Math.floor(rnd() * 4)], [tw, th] = FACADE[t], x = Math.cos(a) * r, z = Math.sin(a) * r; if (Math.max(Math.abs(x), Math.abs(z)) < 305) continue;
    g('far_' + t).walls(x, z, w, w, 0, h, (l, hh) => [l / tw, Math.round(hh / th * 3) / 3], [1, 1, 1]); g('conc').flat(x - w / 2, z - w / 2, x + w / 2, z + w / 2, h, 6, [.6, .6, .6]); }
  // street lamps
  const lampG = new Geo(); for (const l of L.lamps) { const c = [.16, .17, .18], dx = Math.sin(l.r), dz = Math.cos(l.r); lampG.box(l.x, l.z, .34, .34, .15, .9, 1, c); lampG.box(l.x, l.z, .15, .15, .9, 7.4, 1, c); lampG.box(l.x + dx * 1.1, l.z + dz * 1.1, Math.abs(dx) * 2.2 + .12, Math.abs(dz) * 2.2 + .12, 7.3, 7.42, 1, c); lampG.box(l.x + dx * 2.1, l.z + dz * 2.1, .3 + Math.abs(dx) * .5, .3 + Math.abs(dz) * .5, 7.2, 7.34, 1, [.5, .5, .5]); }
  scene.add(lampG.build(M.metal));
  // traffic lights on ring crossings
  const tl = g('metal'), heads = []; for (const x of L.ROADS) for (const z of L.ROADS) for (const s of [-1, 1]) { const px = x + s * 10.5, pz = z + s * 10.5; if (Math.max(Math.abs(px), Math.abs(pz)) > 251) continue; const c = [.12, .13, .13]; tl.box(px, pz, .2, .2, .1, 6, 1, c); tl.box(px - s * 3.4, pz, 6.8, .13, 5.8, 5.95, 1, c); tl.box(px - s * 6.6, pz, .42, .42, 4.9, 6.1, 1, [.1, .1, .1]); heads.push([px - s * 6.6, pz]); }
  const lg = new THREE.PlaneGeometry(.26, .26), lm = [0xff2a1a, 0xffa81a, 0x2aff8a]; const cols = new THREE.InstancedMesh(lg, new THREE.MeshBasicMaterial({ side: 2 }), heads.length * 2); const m4 = new THREE.Matrix4(), c3 = new THREE.Color(); heads.forEach(([x, z], i) => [1, -1].forEach((s, q) => { const k = i % 2 ? 2 : 0; m4.makeRotationY(s > 0 ? 0 : Math.PI).setPosition(x, 5.85 - k * .37, z + s * .22); cols.setMatrixAt(i * 2 + q, m4); cols.setColorAt(i * 2 + q, c3.set(lm[k]).multiplyScalar(3)); })); scene.add(cols);
  // billboards
  const bb = []; L.buildings.filter(b => b.h < 34 && !b.y0).slice(0, 14).forEach((b, i) => { const gm = new THREE.PlaneGeometry(13, 6.5), v = 1 - (i % 4 + 1) / 4, uv = gm.attributes.uv; for (let q = 0; q < 4; q++) uv.setY(q, v + uv.getY(q) / 4); const m = new THREE.Mesh(gm, M.boards), f = i % 4; m.position.set(b.x, b.h + 6.2, b.z); const rx = [0, 1, 0, -1][f], rz = [1, 0, -1, 0][f]; m.position.x += rx * (b.w / 2 - 1.5); m.position.z += rz * (b.d / 2 - 1.5); m.rotation.y = Math.atan2(rx, rz); m.castShadow = true; scene.add(m); for (const s of [-4.5, 4.5]) g('metal').box(m.position.x + rz * s - rx * .3, m.position.z - rx * s - rz * .3, .25, .25, b.h, b.h + 9.4, 1, [.25, .25, .26]); g('metal').box(m.position.x - rx * .2, m.position.z - rz * .2, Math.abs(rz) * 13.4 + .22, Math.abs(rx) * 13.4 + .22, b.h + 2.8, b.h + 9.6, 1, [.2, .2, .21]); m.position.x += rx * .05; m.position.z += rz * .05; });
  for (const k in G) { const far = k.startsWith('far_'), mesh = G[k].build(M[far ? k.slice(4) : k], !far && !['asphalt', 'pave', 'grass', 'paint'].includes(k)); if (far) mesh.receiveShadow = false; scene.add(mesh); }

  // trees
  const bark = new THREE.MeshStandardMaterial({ map: tex.bark_c, normalMap: tex.bark_n, roughness: 1 }); tex.bark_c.colorSpace = THREE.SRGBColorSpace; tex.bark_c.wrapS = tex.bark_c.wrapT = tex.bark_n.wrapS = tex.bark_n.wrapT = THREE.RepeatWrapping;
  const wind = { value: 0 }, sets = [];
  treeData.forEach((t, k) => {
    const mk = d => { const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(d.p, 3)); q.setAttribute('normal', new THREE.Float32BufferAttribute(d.n, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(d.u, 2)); q.setIndex(d.i); return q; };
    const lt = tex[k ? 'leaf_oak' : 'leaf_ash']; lt.colorSpace = THREE.SRGBColorSpace;
    const lg = mk(t.l), lp = lg.attributes.position, ln = lg.attributes.normal; lg.computeBoundingBox(); const ctr = lg.boundingBox.getCenter(new THREE.Vector3()), H = lg.boundingBox.max.y, v = new THREE.Vector3();
    for (let i = 0; i < lp.count; i++) { v.set(lp.getX(i) - ctr.x, (lp.getY(i) - ctr.y) * .9 + 6, lp.getZ(i) - ctr.z).normalize(); ln.setXYZ(i, v.x, v.y, v.z); } // rounded normals light the crown softly
    const leaf = new THREE.MeshStandardMaterial({ map: lt, alphaTest: .42, side: THREE.DoubleSide, roughness: .75, color: k ? 0x9aa860 : 0xa4b666, envMapIntensity: .55 });
    leaf.onBeforeCompile = s => { s.uniforms.wind = wind; s.vertexShader = 'uniform float wind;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      float ph = instanceMatrix[3].x + position.x*.15; transformed.xz += vec2(sin(wind*1.7+ph), cos(wind*1.3+ph))*position.y*.006;`); s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
      normal = normalize(vNormal);`).replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      reflectedLight.directDiffuse += diffuseColor.rgb*vec3(.05,.075,.0);`); };
    const list = L.trees.filter(q => q.k === k), A = new THREE.InstancedMesh(mk(t.b), bark, list.length), B = new THREE.InstancedMesh(lg, leaf, list.length), o = new THREE.Object3D();
    const ms = [], cs = []; list.forEach((q, i) => { const s = 11.5 / H * q.s; o.position.set(q.x, .1, q.z); o.rotation.y = q.r; o.scale.set(s, s * 1.05, s); if (q.street) o.scale.set(s * .85, s * 1.35, s * .85); o.updateMatrix(); ms.push(o.matrix.clone()); cs.push(new THREE.Color().setHSL(.2 + rnd() * .06, .25, .72 + rnd() * .2)); A.setMatrixAt(i, o.matrix); B.setMatrixAt(i, o.matrix); B.setColorAt(i, cs[i]); }); sets.push({ A, B, ms, cs });
    for (const m of [A, B]) { m.castShadow = m.receiveShadow = true; m.frustumCulled = false; scene.add(m); }
    B.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: lt, alphaTest: .42, side: THREE.DoubleSide });
  });
  // draw only trees near the camera and roughly in front of it
  const f = new THREE.Vector3(); const cull = cam => { cam.getWorldDirection(f); for (const { A, B, ms, cs } of sets) { let n = 0; for (let i = 0; i < ms.length; i++) { const e = ms[i].elements, dx = e[12] - cam.position.x, dz = e[14] - cam.position.z, d = dx * f.x + dz * f.z; if (d < -22 || dx * dx + dz * dz > 180 * 180) continue; A.setMatrixAt(n, ms[i]); B.setMatrixAt(n, ms[i]); B.setColorAt(n, cs[i]); n++; } A.count = B.count = n; A.instanceMatrix.needsUpdate = B.instanceMatrix.needsUpdate = B.instanceColor.needsUpdate = true; } };
  return { wind, cull };
}

// Small things you can knock over. Returns {list, hit, update}.
export function buildProps(scene) {
  const std = (c, r = .6, m = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, vertexColors: true });
  const paint = (g, fn) => { const p = g.attributes.position, c = []; for (let i = 0; i < p.count; i++) c.push(...fn(p.getX(i), p.getY(i), p.getZ(i))); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); return g; };
  const lathe = (pts, seg = 14) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), seg), o1 = () => [1, 1, 1];
  const orange = [.95, .2, .03], white = [.85, .85, .82];
  const kinds = {
    cone: [paint(lathe([[0, .7], [.05, .7], [.09, .52], [.0905, .52], [.14, .34], [.1405, .34], [.2, .05], [.32, .05], [.32, 0], [0, 0]], 18), (x, y) => y > .34 && y < .53 ? white : orange), std(0xffffff, .55), 10, .35],
    barrel: [paint(lathe([[0, .9], [.28, .9], [.3, .88], [.3, .62], [.315, .6], [.3, .58], [.3, .32], [.315, .3], [.3, .28], [.3, .02], [.28, 0], [0, 0]]), (x, y) => y > .3 && y < .6 ? [.9, .88, .8] : [.75, .09, .05]), std(0xffffff, .45, .4), 25, .45],
    bin: [paint(lathe([[0, 1.05], [.2, 1.02], [.3, .9], [.31, .88], [.28, .86], [.25, .05], [.25, 0], [0, 0]]), () => [.1, .16, .12]), std(0xffffff, .45, .5), 20, .4],
    hydrant: [paint(lathe([[0, .85], [.08, .82], [.15, .7], [.17, .68], [.13, .64], [.13, .48], [.2, .46], [.2, .4], [.13, .38], [.13, .1], [.19, .08], [.19, 0], [0, 0]]), () => [.7, .1, .05]), std(0xffffff, .4, .3), 30, .35],
    box: [paint(new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0), (x, y, z) => { const e = (Math.abs(x) > .4) + (y > .9 || y < .1) + (Math.abs(z) > .4); return [.55, .38, .21].map(v => v * (e > 1 ? 1 : .85)); }), std(0xffffff, .85), 15, .6]
  };
  const o = new THREE.Object3D(), all = [];
  for (const k in kinds) {
    const [g, m, value, r] = kinds[k], list = L.props.filter(p => p.t === k); if (!list.length) continue;
    const im = new THREE.InstancedMesh(g, m, list.length); im.castShadow = im.receiveShadow = true; im.frustumCulled = false; scene.add(im);
    list.forEach((p, i) => all.push({ home: p, im, i, r, value, x: p.x, y: L.ground(p.x, p.z, 1).h, z: p.z, v: null, rot: [0, rnd() * 6, 0], w: [0, 0, 0], t: 0, half: g.boundingBox }));
  }
  const place = p => { o.position.set(p.x, p.y, p.z); o.rotation.set(...p.rot); o.scale.setScalar(1); o.updateMatrix(); p.im.setMatrixAt(p.i, o.matrix); p.im.instanceMatrix.needsUpdate = true; };
  all.forEach(place);
  return {
    update(dt, car, onHit) {
      for (const p of all) {
        if (!p.v) { const dx = p.x - car.p[0], dz = p.z - car.p[2]; if (Math.abs(dx) > 4 || Math.abs(dz) > 4 || Math.abs(car.p[1] - p.y - .4) > 1.3) continue;
          const lx = dx * car.R[0] + dz * car.R[2], lz = dx * car.F[0] + dz * car.F[2]; if (Math.abs(lx) > 1 + p.r || lz > 2.4 + p.r || lz < -2.1 - p.r) continue;
          const s = Math.hypot(car.v[0], car.v[2]); if (s < 1.5) continue; p.v = [car.v[0] * 1.15 + car.R[0] * lx * 3, 2 + s * .16 + Math.random() * 2, car.v[2] * 1.15 + car.R[2] * lx * 3]; p.w = [Math.random() * 14 - 7, Math.random() * 10 - 5, Math.random() * 14 - 7]; p.t = 0; car.v[0] *= .985; car.v[2] *= .985; onHit(p, s);
        } else { p.t += dt; p.v[1] -= 11 * dt; p.x += p.v[0] * dt; p.y += p.v[1] * dt; p.z += p.v[2] * dt; const g = L.ground(p.x, p.z, p.y + 1).h; if (Math.max(Math.abs(p.x), Math.abs(p.z)) > 251) { p.v[0] *= -.4; p.v[2] *= -.4; }
          if (p.y < g + .2) { p.y = g + .2; p.v[1] = Math.abs(p.v[1]) * .35; const f = Math.exp(-dt * 5); p.v[0] *= f; p.v[2] *= f; p.w = p.w.map(e => e * f); }
          for (let i = 0; i < 3; i++) p.rot[i] += p.w[i] * dt; if (p.t > 14) { p.v = null; p.x = p.home.x; p.z = p.home.z; p.y = L.ground(p.x, p.z, 1).h; p.rot = [0, p.rot[1], 0]; } place(p); }
      }
    }
  };
}
