// Builds everything you see in the city from layout.js.
import * as THREE from 'three';
import * as L from './layout.js';
import { inject } from './warp.js';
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
  // walls round a polygon of [x, z] points (ordered so the walls face outwards), and a flat lid over it
  polyWalls(P, y0, y1, uv, col, aoBase) { for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]), [ru, rv] = uv(len, y1 - y0), lo = aoBase ? col.map(v => v * .55) : col; this.quad([a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]], [0, 0, ru, rv], lo, col); } }
  polyCap(P, y, s, col) { const cx = P.reduce((t, p) => t + p[0], 0) / P.length, cz = P.reduce((t, p) => t + p[1], 0) / P.length; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], n = this.u.length; this.quad([cx, y, cz], [a[0], y, a[1]], [b[0], y, b[1]], [b[0], y, b[1]], [0, 0, 1, 1], col); [[cx, cz], a, b, b].forEach((p, j) => { this.u[n + j * 2] = p[0] / s; this.u[n + j * 2 + 1] = -p[1] / s; }); } }
  cable(a, b, w, col) { // two crossed ribbons make a thin bar between two points
    for (const o of [[0, w, 0], [0, 0, w]]) this.quad([a[0] - o[0], a[1] - o[1], a[2] - o[2]], [b[0] - o[0], b[1] - o[1], b[2] - o[2]], [b[0] + o[0], b[1] + o[1], b[2] + o[2]], [a[0] + o[0], a[1] + o[1], a[2] + o[2]], [0, 0, 1, 1], col);
  }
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
  const macro = m => { m.onBeforeCompile = s => { inject(s, THREE.ShaderChunk); s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
    vec3 mac = texture2D(map, vMapUv*.093+.37).rgb; float ml = dot(mac, vec3(.333)); vec3 avg = textureLod(map, vMapUv, 9.).rgb; diffuseColor.rgb *= mix(1., ml/dot(avg,vec3(.333)), .75);`); }; return m; };
  const M = { asphalt: macro(pbr('asphalt', { color: 0xfff6ea, normalScale: new THREE.Vector2(.8, .8) })), pave: macro(pbr('pave', { roughness: .88 }, false)), conc: pbr('conc', { roughness: .9 }, false), grass: macro(pbr('grass', { roughness: .95, normalScale: new THREE.Vector2(1.4, 1.4) }, false)), shop: pbr('shop'), ramp: pbr('ramp', { roughness: .55, metalness: .25 }, false), hazard: pbr('hazard', { roughness: .6 }, false, false) };
  for (const k in FACADE) M[k] = pbr(k);
  M.glass.envMapIntensity = 1.35;
  M.paint = new THREE.MeshStandardMaterial({ vertexColors: true, alphaMap: T('paint_a'), transparent: true, roughness: .7, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, depthWrite: false });
  M.metal = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .42, metalness: .75, side: THREE.DoubleSide });
  M.boards = new THREE.MeshStandardMaterial({ map: T('boards', 1), roughness: .45, emissiveMap: tex.boards, emissive: 0xffffff, emissiveIntensity: .12 });
  M.kerb = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .6 });
  return M;
}

export function buildCity(scene, M, tex, treeData) {
  const G = {}; const g = k => G[k] ||= new Geo();
  // ground: road slab everywhere, raised blocks on top
  const E1 = L.SIZE + 8, E2 = L.SIZE + 40, XC = L.riverX(0), R0 = XC - 32, R1 = XC + 32;
  { const P = L.PARK; // asphalt everywhere except the river, the big park and the two neighbourhoods
    let rects = [[-E2, -E2, E2, E2]]; for (const H of [P, L.RES, L.RES2, ...L.blocks.filter(b => b.t === 'W').map(b => ({ x0: b.x - 32, x1: b.x + 32, z0: b.z - 32, z1: b.z + 32 })), { x0: L.brokenSpan[0] - .5, x1: L.brokenSpan[1] + .5, z0: L.BROKEN - 8, z1: L.BROKEN + 8 }]) rects = rects.flatMap(([a, b, c, d]) => { if (H.x1 <= a || H.x0 >= c || H.z1 <= b || H.z0 >= d) return [[a, b, c, d]]; const o = []; if (H.x0 > a) o.push([a, b, H.x0, d]); if (H.x1 < c) o.push([H.x1, b, c, d]); const x0 = Math.max(a, H.x0), x1 = Math.min(c, H.x1); if (H.z0 > b) o.push([x0, b, x1, H.z0]); if (H.z1 < d) o.push([x0, H.z1, x1, d]); return o; });
    for (const [a, b, c, d] of rects) g('asphalt').flat(a, b, c, d, 0, 8); }
  { const Q = L.RES; g('asphalt').flat(392, Q.z0, 408, Q.z1, 0, 8); g('asphalt').flat(Q.x0, -8, 392, 8, 0, 8); g('asphalt').flat(408, -8, Q.x1, 8, 0, 8); }
  // the river: banks that follow its bends, a bed, and bridge decks with piers wherever a road crosses it
  const cc = [1.05, 1.02, .96], wallUV = (l, h) => [l / 6, h / 6], RP = L.riverPath, rh = L.RH, roff = (p, d, y) => [p[0] - p[3] * d, y, p[1] + p[2] * d];
  for (let i = 0; i < RP.length - 3; i += 3) { const p = RP[i], q = RP[i + 3]; if (Math.abs(p[1]) > E1 && Math.abs(q[1]) > E1) continue; const len = q[4] - p[4];
    g('conc').quad(roff(q, rh, -7), roff(p, rh, -7), roff(p, rh, L.KERB), roff(q, rh, L.KERB), [0, 0, len / 6, 1.2], [.42, .42, .4], cc); g('conc').quad(roff(p, -rh, -7), roff(q, -rh, -7), roff(q, -rh, L.KERB), roff(p, -rh, L.KERB), [0, 0, len / 6, 1.2], [.42, .42, .4], cc);
    for (const s of [1, -1]) g('conc').quad(roff(p, s * rh, L.KERB + .01), roff(q, s * rh, L.KERB + .01), roff(q, s * (rh + 1.2), L.KERB + .01), roff(p, s * (rh + 1.2), L.KERB + .01), [0, 0, 1, .2], [1.1, 1.08, 1]);
    g('conc').quad(roff(p, rh, -7), roff(q, rh, -7), roff(q, -rh, -7), roff(p, -rh, -7), [0, 0, 10, len / 6], [.3, .32, .3]); }
  for (const br of L.bridges) { const m = (br.a + br.b) / 2, len = br.b - br.a, [x, z, w, d] = br.ax === 'ew' ? [m, br.r, len, 16.8] : [br.r, m, 16.8, len];
    g('conc').walls(x, z, w, d, -1.8, 0, wallUV, [.8, .78, .74]); for (let t = br.a + 10; t < br.b - 4; t += 16) g('conc').box(br.ax === 'ew' ? t : br.r, br.ax === 'ew' ? br.r : t, br.ax === 'ew' ? 2.2 : 12, br.ax === 'ew' ? 12 : 2.2, -7, -1.8, 6, [.75, .73, .7]); }
  // boulevards: asphalt a little above the pavement, kerb edges, centre and edge lines
  { const Y = L.BLV_Y, hw = L.BH, A = g('asphalt'), K = g('kerb'), PT = g('paint'), off = (p, d, y) => [p[0] - p[3] * d, y, p[1] + p[2] * d];
    for (const b of L.boulevards) { const P = b.pts; for (let i = 0; i + 2 < P.length; i += 2) { const p = P[i], q = P[i + 2];
      A.quad(off(p, hw, Y), off(q, hw, Y), off(q, -hw, Y), off(p, -hw, Y), [0, 0, 1, 1]); { const n = A.u.length - 8; [off(p, hw, Y), off(q, hw, Y), off(q, -hw, Y), off(p, -hw, Y)].forEach((v, j) => { A.u[n + j * 2] = v[0] / 8; A.u[n + j * 2 + 1] = -v[2] / 8; }); }
      for (const s of [1, -1]) { K.quad(off(q, s * hw, -.05), off(p, s * hw, -.05), off(p, s * hw, Y), off(q, s * hw, Y), [0, 0, 1, .1], [.8, .8, .78]); if (s < 0) { const t = K.p.length - 12; } }
      const onRoad = Math.abs(p[0] - Math.round(p[0] / 80) * 80) < 8.5 || Math.abs(p[1] - Math.round(p[1] / 80) * 80) < 8.5;
      if (!onRoad) { for (const s of [1, -1]) PT.quad(off(p, s * (hw - .45), Y + .012), off(q, s * (hw - .45), Y + .012), off(q, s * (hw - .6), Y + .012), off(p, s * (hw - .6), Y + .012), [0, 0, 1, 1], [.86, .86, .82]);
        if (i % 8 < 4) for (const s of [.12, -.12]) PT.quad(off(p, s - .06, Y + .012), off(q, s - .06, Y + .012), off(q, s + .06, Y + .012), off(p, s + .06, Y + .012), [0, 0, 1, 1], [.86, .58, .1]); } } } }
  // riverside parks: grass and paving laid on a fine grid so it follows the curving bank
  for (const b of L.blocks.filter(b => b.t === 'W')) for (let i = 0; i < 32; i++) for (let j = 0; j < 32; j++) { const x0 = b.x - 32 + i * 2, z0 = b.z - 32 + j * 2, cx = x0 + 1, cz = z0 + 1, rv = L.riverAt(cx, cz); if (rv && rv.d < rh + .4) continue; const ring = Math.max(Math.abs(cx - b.x), Math.abs(cz - b.z)) > 28; g(ring ? 'pave' : 'grass').flat(x0, z0, x0 + 2, z0 + 2, L.KERB, ring ? 4 : 5); }
  // the big park: one lawn, kerbs round the edge, a lake with a stone edge, and a path round the lake
  { const P = L.PARK, K = L.LAKE;
    // lawn from the lake shore out to the park's edge (corner angles added so the edge is exact)
    const ang = []; for (let i = 0; i < 128; i++) ang.push(i / 128 * 6.283); for (const [X, Z] of [[P.x0, P.z0], [P.x1, P.z0], [P.x1, P.z1], [P.x0, P.z1]]) ang.push((Math.atan2((Z - K.z) / K.rz, (X - K.x) / K.rx) + 6.283) % 6.283); ang.sort((a, b) => a - b);
    const shore = a => [K.x + Math.cos(a) * K.rx, K.z + Math.sin(a) * K.rz], edge = a => { const dx = Math.cos(a) * K.rx, dz = Math.sin(a) * K.rz, tx = dx > 0 ? (P.x1 - K.x) / dx : dx < 0 ? (P.x0 - K.x) / dx : 1e9, tz = dz > 0 ? (P.z1 - K.z) / dz : dz < 0 ? (P.z0 - K.z) / dz : 1e9, t = Math.min(tx, tz); return [K.x + dx * t, K.z + dz * t]; };
    const lawn = g('grass'); for (let i = 0; i < ang.length; i++) { const a = ang[i], b = ang[(i + 1) % ang.length] + (i === ang.length - 1 ? 6.283 : 0), pts = [shore(a), shore(b), edge(b), edge(a)], n = lawn.u.length;
      lawn.quad(...pts.map(([x, z]) => [x, L.KERB, z]), [0, 0, 1, 1]); pts.forEach(([x, z], j) => { lawn.u[n + j * 2] = x / 5; lawn.u[n + j * 2 + 1] = -z / 5; }); } g('conc').walls((P.x0 + P.x1) / 2, (P.z0 + P.z1) / 2, P.x1 - P.x0, P.z1 - P.z0, 0, L.KERB + .002, wallUV, [1.15, 1.12, 1.05]);
    const N = 64, at = (a, k) => [K.x + Math.cos(a) * (K.rx + k), K.z + Math.sin(a) * (K.rz + k)];
    for (let i = 0; i < N; i++) { const a = i / N * 6.283, b = (i + 1) / N * 6.283, [x0, z0] = at(a, 0), [x1, z1] = at(b, 0), y = L.KERB;
      g('conc').quad([x0, -7, z0], [x1, -7, z1], [x1, y, z1], [x0, y, z0], [0, 0, 1, 1.2], [.5, .5, .48], [1, .98, .92]);
      const [p0, q0] = at(a, 5), [p1, q1] = at(b, 5), [r0, s0] = at(a, 9), [r1, s1] = at(b, 9); g('pave').quad([p0, y + .012, q0], [p1, y + .012, q1], [r1, y + .012, s1], [r0, y + .012, s0], [0, 0, 1, 1], [1.1, 1, .86]);
      const [c0, d0] = at(a, 1.2); g('conc').quad([x0, y + .01, z0], [x1, y + .01, z1], [...at(b, 1.2)].flatMap((v, j) => j ? [y + .01, v] : [v]), [c0, y + .01, d0], [0, 0, 1, .2], [1.1, 1.08, 1]); }
    g('conc').flat(K.x - K.rx, K.z - K.rz, K.x + K.rx, K.z + K.rz, -7, 6, [.3, .32, .3]);
  }
  // the tunnel hill: a grassy hill, concrete portals and a lit tunnel inside
  { const H = L.HILL, n = 48, pos = [], uv = [], col = [], idx = [];
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const x = H.x0 + (H.x1 - H.x0) * i / n, z = H.z0 + (H.z1 - H.z0) * j / n; pos.push(x, L.hillHeight(x, z), z); uv.push(x / 5, -z / 5); col.push(1, 1, 1); }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
    const hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); hg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); hg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); hg.setIndex(idx); hg.computeVertexNormals();
    const hill = new THREE.Mesh(hg, M.grass); hill.castShadow = hill.receiveShadow = true; scene.add(hill);
    const R0 = H.road - 8, R1 = H.road + 8, pc = [1.02, 1, .95], step = 6;
    for (const z of [H.z0, H.z1]) { const out = z === H.z0 ? -1 : 1;
      for (let x = H.x0; x < H.x1 - .01; x += step) { const xa = x, xb = Math.min(x + step, H.x1); for (const [u0, u1] of [[xa, Math.min(xb, R0)], [Math.max(xa, R1), xb]]) { if (u1 - u0 < .01) continue; const ha = Math.min(H.portal, L.hillHeight(u0 + .01, z + .01 * -out)), hb = Math.min(H.portal, L.hillHeight(u1 - .01, z + .01 * -out));
        if (out < 0) g('conc').quad([u1, 0, z], [u0, 0, z], [u0, ha, z], [u1, hb, z], [0, 0, (u1 - u0) / 6, H.portal / 6], pc); else g('conc').quad([u0, 0, z], [u1, 0, z], [u1, hb, z], [u0, ha, z], [0, 0, (u1 - u0) / 6, H.portal / 6], pc); } }
      if (out < 0) g('conc').quad([R1, H.roof, z], [R0, H.roof, z], [R0, H.portal, z], [R1, H.portal, z], [0, 0, 16 / 6, .3], pc); else g('conc').quad([R0, H.roof, z], [R1, H.roof, z], [R1, H.portal, z], [R0, H.portal, z], [0, 0, 16 / 6, .3], pc);
      g('metal').box(H.road, z + out * .35, 17, .3, H.portal - .2, H.portal + .5, 1, [.55, .2, .12]); }
    g('conc').quad([R0, 0, H.z1], [R0, 0, H.z0], [R0, H.roof, H.z0], [R0, H.roof, H.z1], [0, 0, (H.z1 - H.z0) / 6, H.roof / 6], [.3, .3, .3], [.5, .49, .47]);
    g('conc').quad([R1, 0, H.z0], [R1, 0, H.z1], [R1, H.roof, H.z1], [R1, H.roof, H.z0], [0, 0, (H.z1 - H.z0) / 6, H.roof / 6], [.3, .3, .3], [.5, .49, .47]);
    g('conc').quad([R0, H.roof, H.z0], [R1, H.roof, H.z0], [R1, H.roof, H.z1], [R0, H.roof, H.z1], [0, 0, 16 / 6, (H.z1 - H.z0) / 6], [.45, .45, .45]);
    const glow = new Geo(); for (let z = H.z0 + 5; z < H.z1 - 3; z += 9) for (const s of [-1, 1]) glow.box(H.road + s * 5, z, .5, 3.2, H.roof - .12, H.roof - .02, 1, [1, 1, 1]);
    scene.add(glow.build(new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffd9a0).multiplyScalar(2.4) }), false)); }
  // the underground tunnel: ramp blocks, ramps down, a long lit tunnel under the city
  { const U = L.UNDER, P = L.tunnelPath, N = P.length, h = U.half, f = L.underFloor, K = L.KERB, wc = [.55, .54, .51], lo = [.3, .3, .3];
    for (const b of L.blocks.filter(b => b.t === 'U')) { const xa = b.x - h, xb = b.x + h, m = b.z < 0 ? [-472 + U.ramp, b.z + 32] : [b.z - 32, 472 - U.ramp]; g('pave').flat(b.x - 32, b.z - 32, xa - .4, b.z + 32, K, 4); g('pave').flat(xb + .4, b.z - 32, b.x + 32, b.z + 32, K, 4); g('pave').flat(xa - .4, m[0], xb + .4, m[1], K, 4); }
    const off = (p, d, y) => [p[0] - p[3] * d, y, p[1] + p[2] * d], idx = []; for (let i = 0; i < N; i += (P[i][4] < U.ramp || P[i][4] > L.TLEN - U.ramp || (i > 312 && i < 600)) ? 2 : 12) idx.push(i); if (idx[idx.length - 1] !== N - 1) idx.push(N - 1);
    for (let k = 0; k < idx.length - 1; k++) { const p = P[idx[k]], q = P[idx[k + 1]], y0 = f(p[4]), y1 = f(q[4]), open = p[4] < U.ramp - .1 || p[4] >= L.TLEN - U.ramp - .1, top = open ? K : U.roof, fl = g('asphalt'), n = fl.u.length, qd = [off(p, h, y0), off(q, h, y1), off(q, -h, y1), off(p, -h, y0)], len = q[4] - p[4];
      fl.quad(...qd, [0, 0, 1, 1]); qd.forEach((v, j) => { fl.u[n + j * 2] = v[0] / 8; fl.u[n + j * 2 + 1] = -v[2] / 8; });
      g('conc').quad(off(q, h, y1), off(p, h, y0), off(p, h, top), off(q, h, top), [0, 0, len / 6, 1.2], lo, wc); g('conc').quad(off(p, -h, y0), off(q, -h, y1), off(q, -h, top), off(p, -h, top), [0, 0, len / 6, 1.2], lo, wc);
      if (!open) g('conc').quad(off(p, -h, U.roof), off(q, -h, U.roof), off(q, h, U.roof), off(p, h, U.roof), [0, 0, 16 / 6, len / 6], [.4, .4, .4]);
      else for (const s of [-1, 1]) { const a = off(p, s * (h + .2), 0), b2 = off(q, s * (h + .2), 0); g('conc').box((a[0] + b2[0]) / 2, (a[2] + b2[2]) / 2, Math.abs(a[0] - b2[0]) + .4, Math.abs(a[2] - b2[2]) + .4, K, K + .85, 6, [1.05, 1.02, .96]); g('metal').box((a[0] + b2[0]) / 2, (a[2] + b2[2]) / 2, Math.abs(a[0] - b2[0]) + .42, Math.abs(a[2] - b2[2]) + .42, K + .85, K + 1, 1, [.6, .62, .64]); } }
    const pn = P.find(p => p[4] >= U.ramp), ps = P.find(p => p[4] >= L.TLEN - U.ramp); g('conc').quad(off(pn, -h, U.roof), off(pn, h, U.roof), off(pn, h, K + 1.2), off(pn, -h, K + 1.2), [0, 0, 16 / 6, .5], [1, .98, .92]); g('conc').quad(off(ps, h, U.roof), off(ps, -h, U.roof), off(ps, -h, K + 1.2), off(ps, h, K + 1.2), [0, 0, 16 / 6, .5], [1, .98, .92]);
    const glow = new Geo(); for (let i = 0; i < N; i += 12) { const p = P[i]; if (p[4] < U.ramp + 6 || p[4] > L.TLEN - U.ramp - 3) continue; for (const s of [-1, 1]) { const c = off(p, s * 4.5, 0), l = Math.abs(p[2]) > .7; glow.box(c[0], c[2], l ? 3.6 : .5, l ? .5 : 3.6, U.roof - .12, U.roof - .02, 1, [1, 1, 1]); } }
    scene.add(glow.build(new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffd9a0).multiplyScalar(2.4) }), false));
    const c = document.createElement('canvas'); c.width = 512; c.height = 96; const x = c.getContext('2d'); x.fillStyle = '#17693a'; x.fillRect(0, 0, 512, 96); x.strokeStyle = '#f2f2ea'; x.lineWidth = 5; x.strokeRect(8, 8, 496, 80); x.fillStyle = '#f7f7f0'; x.font = 'bold 54px "Barlow Condensed", Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('UNDERGROUND TUNNEL', 256, 50, 470);
    const tt = new THREE.CanvasTexture(c); tt.colorSpace = THREE.SRGBColorSpace; for (const [sx, z, rot] of [[U.x, -469, Math.PI], [U.xEnd, 469, 0]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(14, 2.6), new THREE.MeshStandardMaterial({ map: tt, roughness: .5 })); m.position.set(sx, 6.4, z); m.rotation.y = rot; scene.add(m); for (const s of [-1, 1]) g('metal').box(sx + s * 8.6, z, .3, .3, 0, 7.6, 1, [.25, .26, .27]); g('metal').box(sx, z - (rot ? -.2 : .2), 17.4, .2, 7.5, 7.7, 1, [.25, .26, .27]); } }
  // plazas, parking lots and building sites
  { const W = [.9, .9, .86], fw = new THREE.MeshStandardMaterial({ color: 0x3f7f8f, roughness: .08, metalness: .2 }), spray = new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: .55, roughness: .2 });
    for (const q of L.fountains) { const K = L.KERB, R = 5, n = 24; for (let i = 0; i < n; i++) { const a = i / n * 6.283, b = (i + 1) / n * 6.283, p = r2 => [q.x + Math.cos(a) * r2, q.z + Math.sin(a) * r2], o = r2 => [q.x + Math.cos(b) * r2, q.z + Math.sin(b) * r2], [ax, az] = p(R), [bx, bz] = o(R), [cx2, cz2] = p(R - .5), [dx, dz] = o(R - .5);
        g('conc').quad([ax, K, az], [bx, K, bz], [bx, K + .8, bz], [ax, K + .8, az], [0, 0, 1, .2], [.9, .88, .82]); g('conc').quad([ax, K + .8, az], [bx, K + .8, bz], [dx, K + .8, dz], [cx2, K + .8, cz2], [0, 0, 1, .1], [1.05, 1.03, .98]); }
      const wm = new THREE.Mesh(new THREE.CircleGeometry(R - .5, 32).rotateX(-Math.PI / 2), fw); wm.position.set(q.x, K + .6, q.z); scene.add(wm); g('conc').box(q.x, q.z, 1.4, 1.4, K, K + 2.2, 6, [1.05, 1.03, .98]); g('conc').box(q.x, q.z, 3, 3, K + 2.2, K + 2.5, 6, [1.05, 1.03, .98]);
      const sp = new THREE.Mesh(new THREE.ConeGeometry(1.6, 3.2, 16, 1, true), spray); sp.position.set(q.x, K + 4, q.z); sp.rotation.x = Math.PI; scene.add(sp); for (const [a, b] of [[-9, 0], [9, 0], [0, -9], [0, 9]]) g('metal').box(q.x + a, q.z + b, Math.abs(b) ? 3 : .6, Math.abs(a) ? 3 : .6, K + .4, K + .5, 1, [.45, .3, .18]); }
    const PT = g('paint'); for (const b of L.blocks.filter(b => b.t === 'K')) for (const row of [-10, 10]) { for (let k = -7; k <= 8; k++) PT.flat(b.x + (k - .5) * 3.2 - .06, b.z + row - 2.75, b.x + (k - .5) * 3.2 + .06, b.z + row + 2.75, L.KERB + .012, 3.1, W); PT.flat(b.x - 24, b.z + row - (row > 0 ? 2.75 : -2.75) - .06, b.x + 24, b.z + row - (row > 0 ? 2.75 : -2.75) + .06, L.KERB + .012, 3.1, W); }
    // tower cranes: a lattice mast, a long lattice jib with a trolley and hook, a counter-jib with concrete weights, and the operator's cab
    const Y = [.78, .56, .05], DK = [.18, .19, .2]; for (const c of L.sites) { const mx = c.x + 18, mz = c.z - 18, H = 38, M = g('metal'), a = .9, bar = (p, q, w = .07, col = Y) => M.cable(p, q, w, col);
      for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) M.box(mx + sx * a, mz + sz * a, .22, .22, 0, H, 1, Y);
      for (let y = 0; y < H - .1; y += 2.4) for (const [p, q] of [[[-1, -1], [1, -1]], [[1, -1], [1, 1]], [[1, 1], [-1, 1]], [[-1, 1], [-1, -1]]]) { const P = [mx + p[0] * a, y, mz + p[1] * a], Q = [mx + q[0] * a, y + 2.4, mz + q[1] * a], Q0 = [mx + q[0] * a, y, mz + q[1] * a]; bar(P, Q); bar(P, Q0, .06); }
      M.box(mx, mz, 1, 1, -.2, .6, 1, [.5, .5, .5]); g('conc').box(mx, mz, 4.5, 4.5, 0, .5, 6, [.75, .74, .72]);
      M.box(mx, mz, 2.6, 2.6, H, H + .9, 1, Y); // slewing ring and platform
      const J = 32, CJ = 11, yb = H + .9, jt = yb + 1.8; // jib along +x: two bottom chords and a top chord, zigzag bracing
      for (const s of [-1, 1]) M.box(mx + J / 2, mz + s * .75, J, .16, yb, yb + .16, 1, Y); M.box(mx + J / 2, mz, J, .16, jt - .16, jt, 1, Y);
      for (let x = 0; x < J - .1; x += 2) { for (const s of [-1, 1]) { bar([mx + x, yb, mz + s * .75], [mx + x + 1, jt, mz]); bar([mx + x + 2, yb, mz + s * .75], [mx + x + 1, jt, mz]); } bar([mx + x, yb + .08, mz - .75], [mx + x, yb + .08, mz + .75], .05); }
      for (const s of [-1, 1]) M.box(mx - CJ / 2, mz + s * .9, CJ, .3, yb, yb + .5, 1, Y); M.box(mx - CJ / 2, mz, CJ, 1.6, yb + .1, yb + .2, 1, [.35, .35, .36]); // counter-jib with walkway
      for (let k = 0; k < 3; k++) g('conc').box(mx - CJ + 1.2 + k * 1.3, mz, 1.15, 2.2, yb - 2.2, yb + .3, 6, [.62, .62, .6]);
      M.box(mx - 3, mz, 2.2, 1.6, yb + .2, yb + 1.6, 1, [.86, .86, .82]); // hoist machinery
      const top = yb + 7; for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) bar([mx + sx * .8, yb, mz + sz * .8], [mx, top, mz], .1); // cat head
      for (const s of [-.12, .12]) { bar([mx, top, mz + s], [mx + J * .72, jt, mz + s], .035, DK); bar([mx, top, mz + s], [mx - CJ + .5, yb + .5, mz + s], .035, DK); } // pendant ties
      M.box(mx + 1.5, mz + 1.9, 2, 2.2, H - 1.6, H + .8, 1, Y); g('glass').box(mx + 2.55, mz + 1.9, .06, 1.9, H - .8, H + .6, 2, [.25, .32, .36]); g('glass').box(mx + 1.5, mz + 3.02, 1.7, .06, H - .8, H + .6, 2, [.25, .32, .36]); // cab
      const tx = mx + 19; M.box(tx, mz, 1.8, 1.9, yb - .5, yb, 1, [.3, .3, .32]); const hy = H - 14; for (const s of [-.22, .22]) bar([tx, yb - .5, mz + s], [tx, hy + 1, mz + s], .025, DK); // trolley and hoist ropes
      M.box(tx, mz, .8, .55, hy, hy + 1.1, 1, [.92, .62, .06]); M.box(tx, mz, .16, .16, hy - .9, hy, 1, DK); M.box(tx + .2, mz, .5, .12, hy - 1.05, hy - .9, 1, DK); // hook block and hook
      M.box(mx + J - .4, mz, .5, 1.7, yb, jt, 1, [.86, .25, .1]); // red tip
      for (const [a, b, w, d, hh] of [[-6, -8, 5, 3, 1.5], [-6, -8, 5, 3, 3], [4, 16, 6, 2, 1]]) g('conc').box(c.x + a, c.z + b, w, d, hh - 1.5, hh, 6, [.75, .72, .68]); }
  }
  // the Speedway: grass, an oval track with kerbs and barriers, a start line, grandstands and a big sign
  { const N = L.NORTH, T = L.TRACK, cz = (T.zS + T.zN) / 2, h = T.half, K = g('kerb');
    g('grass').flat(-900, -1400, 900, -L.SIZE - 40, 0, 5); g('asphalt').flat(-8, T.zS, 8, -L.SIZE - 8, .015, 8);
    const pts = []; const add = (px, pz, hx, hz, arc) => pts.push({ px, pz, hx, hz, arc });
    for (let x = 0; x < T.xb; x += 10) add(x, T.zS, 1, 0, 0); for (let a = 90; a > -90; a -= 3) { const r = a * Math.PI / 180; add(T.xb + Math.cos(r) * T.R, cz + Math.sin(r) * T.R, Math.sin(r), -Math.cos(r), 1); }
    for (let x = T.xb; x > T.xa; x -= 10) add(x, T.zN, -1, 0, 0); for (let a = -90; a > -270; a -= 3) { const r = a * Math.PI / 180; add(T.xa + Math.cos(r) * T.R, cz + Math.sin(r) * T.R, Math.sin(r), -Math.cos(r), 1); }
    for (let x = T.xa; x <= 0.01; x += 10) add(x, T.zS, 1, 0, 0);
    const off = (p, d, y) => [p.px - p.hz * d, y, p.pz + p.hx * d], RED = [.85, .1, .08], WH = [.92, .92, .9];
    for (let i = 0; i < pts.length - 1; i++) { const p = pts[i], q = pts[i + 1], tr = g('asphalt'), n = tr.u.length, qd = [off(p, h, .02), off(q, h, .02), off(q, -h, .02), off(p, -h, .02)];
      tr.quad(...qd, [0, 0, 1, 1]); qd.forEach((v, j) => { tr.u[n + j * 2] = v[0] / 8; tr.u[n + j * 2 + 1] = -v[2] / 8; });
      const col = p.arc ? (i % 2 ? RED : WH) : WH, kw = p.arc ? 1.4 : .35; for (const [a, b] of [[h, h + kw], [-h - kw, -h]]) K.quad(off(p, b, .03), off(q, b, .03), off(q, a, .03), off(p, a, .03), [0, 0, 1, 1], col);
      const B = h + 4; if (!(p.pz === T.zS && Math.abs(p.px) < 11 && Math.abs(q.px) < 11)) { const a0 = off(p, B, 0), a1 = off(q, B, 0); g('conc').quad([a0[0], 0, a0[2]], [a1[0], 0, a1[2]], [a1[0], 1, a1[2]], [a0[0], 1, a0[2]], [0, 0, 2, .2], [.9, .9, .88]); g('conc').quad([a1[0], 0, a1[2]], [a0[0], 0, a0[2]], [a0[0], 1, a0[2]], [a1[0], 1, a1[2]], [0, 0, 2, .2], [.9, .9, .88]); const b0 = off(p, B + .6, 1), b1 = off(q, B + .6, 1); g('conc').quad([a0[0], 1, a0[2]], [a1[0], 1, a1[2]], b1, b0, [0, 0, 2, .1], [1, 1, .98]); } }
    // start / finish: checkers on the road and a banner overhead
    const c = document.createElement('canvas'); c.width = 512; c.height = 128; const x = c.getContext('2d'); for (let i = 0; i < 32; i++) for (let j = 0; j < 4; j++) { x.fillStyle = (i + j) % 2 ? '#111' : '#f4f4f0'; x.fillRect(i * 16, j * 16, 16, 16); } x.fillStyle = '#c4161c'; x.fillRect(0, 64, 512, 64); x.fillStyle = '#fff'; x.font = 'bold 50px "Barlow Condensed", Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('START  /  FINISH', 256, 98);
    const ct = new THREE.CanvasTexture(c); ct.colorSpace = THREE.SRGBColorSpace; const chk = new THREE.Mesh(new THREE.PlaneGeometry(2 * h, 2.4).rotateX(-Math.PI / 2).rotateY(Math.PI / 2), new THREE.MeshBasicMaterial({ map: ct })); chk.geometry.attributes.uv.array.forEach((v, i, a) => { if (i % 2) a[i] = .5 + v * .5; }); chk.position.set(0, .04, T.zS); scene.add(chk);
    const ban = new THREE.Mesh(new THREE.PlaneGeometry(2 * h + 3, 3), new THREE.MeshStandardMaterial({ map: ct, side: 2, roughness: .5 })); ban.position.set(0, 7.2, T.zS); ban.rotation.y = -Math.PI / 2; scene.add(ban); for (const s of [-1, 1]) g('metal').box(0, T.zS + s * (h + 1.8), .4, .4, 0, 8.8, 1, [.85, .85, .85]);
    // grandstands full of fans
    for (const s of [-1, 1]) for (let k = 0; k < 6; k++) { const z0 = T.zS + h + 7 + k * 4, y = 1 + k * 1.1; g('conc').box(s * 125, z0 + 2, 190, 4, 0, y, 6, [.8, .8, .82]); for (let i = 0; i < 64; i++) { const px = s * 125 - 94 + i * 3 + (rnd() - .5), cc = [[.8, .2, .15], [.15, .3, .7], [.9, .8, .2], [.9, .9, .9], [.2, .5, .3]][Math.floor(rnd() * 5)]; if (rnd() < .8) g('metal').box(px, z0 + 2.5, .7, .6, y, y + .9, 1, cc); } }
    // outer walls, and the big sign in the middle
    g('conc').walls(0, (N.z0 + N.z1) / 2, N.x1 - N.x0 + 1, N.z1 - N.z0, 0, 3, (w, hh) => [w / 6, hh / 6], [.95, .93, .88]);
    const sc = document.createElement('canvas'); sc.width = 1024; sc.height = 256; const s2 = sc.getContext('2d'); s2.fillStyle = '#c4161c'; s2.fillRect(0, 0, 1024, 256); s2.fillStyle = '#fff'; s2.font = 'italic 800 120px "Barlow Condensed", Arial, sans-serif'; s2.textAlign = 'center'; s2.textBaseline = 'middle'; s2.fillText('RAMP CITY SPEEDWAY', 512, 132, 980);
    const st = new THREE.CanvasTexture(sc); st.colorSpace = THREE.SRGBColorSpace; const sign = new THREE.Mesh(new THREE.PlaneGeometry(40, 10), new THREE.MeshStandardMaterial({ map: st, side: 2, roughness: .5, emissive: 0xffffff, emissiveMap: st, emissiveIntensity: .15 })); sign.position.set(0, 13, cz + 30); scene.add(sign); for (const s of [-1, 1]) g('metal').box(s * 16, cz + 30.2, .6, .6, 0, 18, 1, [.3, .3, .32]); }
  // Pinewood: lawns, curvy streets with pavements, driveways and houses
  { const Q = L.RES, hw = L.STREET_HALF; for (const [x0, x1] of [[Q.x0, 392], [408, Q.x1]]) for (const [z0, z1] of [[Q.z0, -8], [8, Q.z1]]) { }
    // the hilly lawns: a grid of heights for each part of the neighbourhoods
    const Rq = L.RES2, parts = [...[[Q.x0, 392], [408, Q.x1]].flatMap(([x0, x1]) => [[Q.z0, -8], [8, Q.z1]].map(([z0, z1]) => [x0, z0, x1, z1])), [Rq.x0, Rq.z0, Rq.x1, Rq.z1]];
    for (const [x0, z0, x1, z1] of parts) { const nx = Math.round((x1 - x0) / 2), nz = Math.round((z1 - z0) / 2), pos = [], uv = [], col = [], idx = [];
      for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const x = x0 + (x1 - x0) * i / nx, z = z0 + (z1 - z0) * j / nz; pos.push(x, L.resHeight(x, z), z); uv.push(x / 5, -z / 5); col.push(1, 1, 1); }
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
      const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); tg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); tg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); tg.setIndex(idx); tg.computeVertexNormals();
      const lawn = new THREE.Mesh(tg, M.grass); lawn.receiveShadow = true; scene.add(lawn); }
    const off = (p, d, y) => { const x = p[0] - p[3] * d, z = p[1] + p[2] * d; return [x, y + L.resHeight(x, z), z]; };
    for (const ln of L.lanes) for (let i = 0; i < ln.pts.length - 2; i += 2) { const p = ln.pts[i], q = ln.pts[i + 2], st = g('asphalt'), n = st.u.length, qd = [off(p, hw, .02), off(q, hw, .02), off(q, -hw, .02), off(p, -hw, .02)]; st.quad(...qd, [0, 0, 1, 1]); qd.forEach((v, j) => { st.u[n + j * 2] = v[0] / 8; st.u[n + j * 2 + 1] = -v[2] / 8; });
      for (const [a, b] of [[hw + 2.2, hw], [-hw, -hw - 2.2]]) { const pv = g('pave'), m = pv.u.length, q2 = [off(p, a, .04), off(q, a, .04), off(q, b, .04), off(p, b, .04)]; pv.quad(...q2, [0, 0, 1, 1], [1.05, 1.02, .95]); q2.forEach((v, j) => { pv.u[m + j * 2] = v[0] / 4; pv.u[m + j * 2 + 1] = -v[2] / 4; }); } }
    for (const d of L.drives) { const P = (x, z) => [x, L.resHeight(x, z) + .06, z]; g('conc').quad(P(d.x0 - d.tx * 1.5, d.z0 - d.tz * 1.5), P(d.x1 - d.tx * 1.5, d.z1 - d.tz * 1.5), P(d.x1 + d.tx * 1.5, d.z1 + d.tz * 1.5), P(d.x0 + d.tx * 1.5, d.z0 + d.tz * 1.5), [0, 0, .5, 2], [1.08, 1.06, 1]); }
    // house walls: siding with windows and a front door, drawn once; each house gets its own colour, size and direction
    const face = (door, rows) => { const c = document.createElement('canvas'); c.width = 256; c.height = 256; const x = c.getContext('2d'); x.fillStyle = '#f4f2ec'; x.fillRect(0, 0, 256, 256); x.fillStyle = 'rgba(0,0,0,.07)'; for (let y = 0; y < 256; y += 10) x.fillRect(0, y, 256, 2);
      const win = (wx, wy, ww, wh) => { x.fillStyle = '#fff'; x.fillRect(wx - 5, wy - 5, ww + 10, wh + 10); x.fillStyle = '#3b4a55'; x.fillRect(wx, wy, ww, wh); x.fillStyle = 'rgba(255,255,255,.25)'; x.fillRect(wx, wy, ww / 2, wh); x.fillStyle = '#fff'; x.fillRect(wx + ww / 2 - 2, wy, 4, wh); x.fillRect(wx, wy + wh / 2 - 2, ww, 4); x.fillStyle = '#57606a'; x.fillRect(wx - 10, wy, 6, wh); x.fillRect(wx + ww + 4, wy, 6, wh); };
      for (let r = 0; r < rows; r++) { const top = 256 - (r + 1) * 256 / rows + (rows > 1 ? 28 : 70), wh = rows > 1 ? 60 : 80; if (door && r === 0) { win(26, top, 50, wh); win(180, top, 50, wh); x.fillStyle = '#fff'; x.fillRect(102, 256 - (rows > 1 ? 118 : 150), 52, rows > 1 ? 118 : 150); x.fillStyle = '#7a2e22'; x.fillRect(108, 256 - (rows > 1 ? 112 : 144), 40, rows > 1 ? 112 : 144); } else { win(40, top, 56, wh); win(160, top, 56, wh); } }
      x.fillStyle = 'rgba(0,0,0,.18)'; x.fillRect(0, 246, 256, 10); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return new THREE.MeshStandardMaterial({ map: t, roughness: .85 }); };
    const rc = document.createElement('canvas'); rc.width = 128; rc.height = 128; const rx = rc.getContext('2d'); rx.fillStyle = '#d8d8d8'; rx.fillRect(0, 0, 128, 128); for (let y = 0; y < 128; y += 12) for (let xx = (y / 12 % 2) * 8; xx < 128; xx += 16) { rx.fillStyle = `hsl(0 0% ${62 + Math.random() * 30}%)`; rx.fillRect(xx, y, 14, 10); }
    const rt = new THREE.CanvasTexture(rc); rt.wrapS = rt.wrapT = THREE.RepeatWrapping; rt.repeat.set(3, 2); const roofMat = new THREE.MeshStandardMaterial({ map: rt, roughness: .9, side: 2 }), plain = new THREE.MeshStandardMaterial({ color: 0xf2f0ea, roughness: .9 });
    const box = new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0), tri = new THREE.Shape([[-.58, 0], [.58, 0], [0, 1]].map(p => new THREE.Vector2(...p))), roofG = new THREE.ExtrudeGeometry(tri, { depth: 1.08, bevelEnabled: false }).translate(0, 0, -.54).rotateY(Math.PI / 2), chim = new THREE.BoxGeometry(.08, .9, .12).translate(.28, .7, -.15);
    const o = new THREE.Object3D(), col = new THREE.Color();
    for (const two of [false, true]) { const list = L.houses.filter(h => h.two === two); if (!list.length) continue; const side = face(false, two ? 2 : 1), mats = [side, side, plain, plain, face(true, two ? 2 : 1), side];
      const walls = new THREE.InstancedMesh(box, mats, list.length), roofs = new THREE.InstancedMesh(roofG, roofMat, list.length), chims = new THREE.InstancedMesh(chim, new THREE.MeshStandardMaterial({ color: 0x8a4a38, roughness: .9 }), list.length);
      list.forEach((h, i) => { o.position.set(h.x, h.y - .4, h.z); o.rotation.set(0, h.yaw, 0); o.scale.set(h.w, h.h + .4, h.d); o.updateMatrix(); walls.setMatrixAt(i, o.matrix); walls.setColorAt(i, col.setRGB(...h.body));
        o.position.y = h.y + h.h; o.scale.set(h.w, 2.6, h.d); o.updateMatrix(); roofs.setMatrixAt(i, o.matrix); roofs.setColorAt(i, col.setRGB(...h.roof)); chims.setMatrixAt(i, o.matrix); });
      for (const m of [walls, roofs, chims]) { m.castShadow = m.receiveShadow = true; scene.add(m); } } }
  // the elevated railway: a concrete deck on pillars, two rails, and a station on the north and south sides
  { const P = L.railPath, H = L.RAIL.h, off = (p, d, y) => [p[0] - p[3] * d, y, p[1] + p[2] * d], dc = [.82, .8, .76];
    for (let i = 0; i < P.length - 1; i++) { const p = P[i], q = P[i + 1], len = q[4] - p[4];
      g('conc').quad(off(p, 2.5, H), off(q, 2.5, H), off(q, -2.5, H), off(p, -2.5, H), [0, 0, 1, len / 6], dc); g('conc').quad(off(p, -2.5, H - 1.1), off(q, -2.5, H - 1.1), off(q, 2.5, H - 1.1), off(p, 2.5, H - 1.1), [0, 0, 1, len / 6], [.6, .6, .58]);
      g('conc').quad(off(q, 2.5, H - 1.1), off(p, 2.5, H - 1.1), off(p, 2.5, H + .5), off(q, 2.5, H + .5), [0, 0, len / 6, .3], dc); g('conc').quad(off(p, -2.5, H - 1.1), off(q, -2.5, H - 1.1), off(q, -2.5, H + .5), off(p, -2.5, H + .5), [0, 0, len / 6, .3], dc);
      for (const s of [-.75, .75]) g('metal').quad(off(p, s + .05, H + .16), off(q, s + .05, H + .16), off(q, s - .05, H + .16), off(p, s - .05, H + .16), [0, 0, 1, 1], [.55, .55, .56]);
      if (i % 2 === 0) g('metal').quad(off(p, 1.2, H + .06), off(q, 1.2, H + .06), off(q, -1.2, H + .06), off(p, -1.2, H + .06), [0, 0, 1, 1], [.28, .22, .18]); }
    for (const [x, z] of L.railPillars) { const base = Math.min(0, L.ground(x, z, 1).h); g('conc').box(x, z, 1.3, 1.3, base, H - 1.05, 6, [.85, .83, .78]); g('conc').box(x, z, 2.2, 4.6, H - 1.6, H - 1.05, 6, [.85, .83, .78]); }
    for (const z of [-L.RAIL.a, L.RAIL.a]) { for (const s of [-1, 1]) { g('conc').box(0, z + s * 4.6, 70, 4, H - 1.1, H + .9, 6, [.92, .9, .86]); g('pave').flat(-35, z + s * 4.6 - 2, 35, z + s * 4.6 + 2, H + .91, 4, [1.1, 1.05, .95]); g('metal').box(0, z + s * 4.6 - s * 1.9, 70, .12, H + .92, H + 1.02, 1, [.95, .8, .1]); for (let x = -30; x <= 30; x += 10) g('metal').box(x, z + s * 5.6, .25, .25, H + .9, H + 4.4, 1, [.3, .31, .33]); g('metal').box(0, z + s * 5, 72, 3.4, H + 4.4, H + 4.6, 1, [.5, .2, .16]); }
      for (const x of [-34, 34]) for (const s of [-1, 1]) g('conc').box(x, z + s * 4.6, 2.5, 3, 0, H - 1.1, 6, [.85, .83, .78]); } }
  for (const s of L.solids) if (s.k === 'rail') { g('conc').box((s.x0 + s.x1) / 2, (s.z0 + s.z1) / 2, s.x1 - s.x0, s.z1 - s.z0, 0, .85, 6, cc); g('metal').box((s.x0 + s.x1) / 2, (s.z0 + s.z1) / 2, s.x1 - s.x0 + .02, s.z1 - s.z0 + .02, .85, 1.0, 1, [.6, .62, .64]); }
  { const T = [R0 + 16, R1 - 16], top = 30, cy = x => x < T[0] ? 1 + (top - 1) * (x - R0) / 16 : x > T[1] ? 1 + (top - 1) * (R1 - x) / 16 : top - 21 * (1 - ((x - XC) / 16) ** 2), tc = [.86, .3, .2];
    for (const x of T) { for (const s of [-1, 1]) g('conc').box(x, s * 9.4, 1.5, 1.5, -7, top + 1, 6, [.95, .93, .88]); g('conc').box(x, 0, 1.3, 20.3, top - 2.5, top - .5, 6, [.95, .93, .88]); g('conc').box(x, 0, 1.3, 20.3, 12, 13.4, 6, [.95, .93, .88]); }
    for (const s of [-1, 1]) { const z = s * 9.4; for (let x = R0; x < R1; x += 2) g('metal').cable([x, cy(x), z], [x + 2, cy(x + 2), z], .16, tc); for (let x = T[0] + 2; x < T[1] - 1; x += 2.5) g('metal').box(x, z, .07, .07, 1.0, cy(x), 1, tc); } }
  for (const b of L.blocks) {
    const a = L.BLOCK_HALF, l = L.LOT_HALF, { x, z, t } = b; if (t === 'W' || t === 'G' || t === 'H' || t === 'U' || t === 'Y') continue;
    const dim = t === 'S' || t === 'D' ? [.72, .71, .7] : t === 'C' ? [.66, .5, .36] : t === 'Q' ? [1.08, 1.03, .94] : undefined, top = t === 'P' ? 'grass' : t === 'S' || t === 'D' || t === 'C' ? 'conc' : t === 'K' ? 'asphalt' : 'pave';
    g('pave').flat(x - a, z - a, x + a, z - l, L.KERB, 4); g('pave').flat(x - a, z + l, x + a, z + a, L.KERB, 4); g('pave').flat(x - a, z - l, x - l, z + l, L.KERB, 4); g('pave').flat(x + l, z - l, x + a, z + l, L.KERB, 4);
    g(top).flat(x - l, z - l, x + l, z + l, L.KERB, top === 'grass' ? 5 : 6, dim);
    g('conc').walls(x, z, 2 * a, 2 * a, 0, L.KERB + .002, (w, h) => [w / 6, h / 6], [1.15, 1.12, 1.05]);
    if (t === 'P') { for (const [w, d] of [[4, 56], [56, 4]]) g('pave').flat(x - w / 2, z - d / 2, x + w / 2, z + d / 2, L.KERB + .012 + w * 1e-4, 4, [1.1, 1, .85]); g('conc').box(x, z, 9, 9, L.KERB, .55, 6, [1.1, 1.08, 1]); g('conc').box(x, z, 3, 3, .55, 2.2, 6, [1.1, 1.08, 1]); g('metal').box(x, z, .9, .9, 2.2, 5.2, 1, [.5, .36, .2]); }
  }
  for (const s of [-1, 1]) { g('pave').flat(s > 0 ? E1 : -E2, -E2, s > 0 ? E2 : -E1, E2, L.KERB, 4); g('pave').flat(-E1, s > 0 ? E1 : -E2, E1, s > 0 ? E2 : -E1, L.KERB, 4); }
  // road paint
  const W = [.86, .86, .82], Y = [.86, .58, .10], P = g('paint'), mark = (x, z, w, d, c) => { if (L.isWater(x, z) || L.inPark(x, z, 2) || (L.inRes(x, z, 2) && !L.onThrough(x, z))) return; const k = P.p.length; P.flat(x - w / 2, z - d / 2, x + w / 2, z + d / 2, .012, 3.1, c); };
  for (const r of L.ROADS) for (const c of L.CENTRES) for (const swap of [0, 1]) {
    const m = (u, v, w, d, col) => swap ? mark(v, u, d, w, col) : mark(u, v, w, d, col);
    for (const s of [-.16, .16]) m(r + s, c, .12, 54, Y);
    for (const s of [-1, 1]) { m(r + s * 5.5, c, .1, 54, W); m(r + s * 4, c + s * (swap ? 1 : -1) * 27.6, 7, .4, W); for (let k = 0; k < 9; k++) m(r - 6.8 + k * 1.7, c + s * 30.2, .62, 3, W); }
  }
  // buildings
  const domes = [];
  for (const b of L.buildings) {
    const [tw, th, bays, fl] = FACADE[b.type], y0 = b.y0 || .1; let y = y0;
    if (b.shop && !b.y0) { g('shop').walls(b.x, b.z, b.w + .3, b.d + .3, .1, 4.8, l => [Math.max(1, Math.round(l / 6)) / 4, 1], [1, 1, 1]); g('conc').flat(b.x - b.w / 2 - .15, b.z - b.d / 2 - .15, b.x + b.w / 2 + .15, b.z + b.d / 2 + .15, 4.8, 6); y = 4.8; }
    const fh = th / fl, floors = Math.max(1, Math.round((b.h - y) / fh)), uvF = l => Math.max(1, Math.round(l / (tw / bays))) / bays;
    const cc = b.type === 'glass' || b.type === 'grid' ? [.5, .52, .55] : b.type === 'brick' ? [.95, .85, .72] : [1.15, 1.1, 1];
    const pts = (sc, pad = 0) => { const w = b.w * sc + pad, d = b.d * sc + pad, x0 = b.x - w / 2, x1 = b.x + w / 2, z0 = b.z - d / 2, z1 = b.z + d / 2;
      if (b.shape === 'round') return Array.from({ length: 20 }, (_, i) => { const a = -i / 20 * 6.283; return [b.x + Math.cos(a) * w / 2, b.z + Math.sin(a) * d / 2]; });
      if (b.shape === 'chamfer') { const c = Math.min(w, d) * .2; return [[x0 + c, z1], [x1 - c, z1], [x1, z1 - c], [x1, z0 + c], [x1 - c, z0], [x0 + c, z0], [x0, z0 + c], [x0, z1 - c]]; }
      return [[x0, z1], [x1, z1], [x1, z0], [x0, z0]]; };
    const secs = b.shape === 'tier' ? [[y, y + (b.h - y) * .55, 1], [y + (b.h - y) * .55, y + (b.h - y) * .8, .78], [y + (b.h - y) * .8, b.h, .56]] : [[y, b.h, 1]];
    let topSc = 1; for (const [ya, yb, sc] of secs) { const P = pts(sc), fl2 = Math.max(1, Math.round((yb - ya) / fh)); g(b.type).polyWalls(P, ya, yb, (l, hh) => [uvF(l), fl2 / fl], b.tint, ya < 1);
      g('conc').polyWalls(pts(sc, .7), yb - .6, yb + .8, (l, hh) => [l / 6, hh / 6], cc); g('conc').polyCap(pts(sc, .7), yb + .8, 6, yb < b.h - .1 ? [.55, .54, .53] : cc); topSc = sc; }
    const top = b.h + .8, TP = pts(topSc);
    if (b.roofStyle === 'gable') { // a pitched roof, its ridge along the long side
      const ov = .6, along = b.w >= b.d, w = b.w + ov * 2, d = b.d + ov * 2, x0 = b.x - w / 2, x1 = b.x + w / 2, z0 = b.z - d / 2, z1 = b.z + d / 2, rh = top + Math.min(b.w, b.d) * .33, rc = [[.42, .2, .16], [.3, .3, .32], [.36, .3, .24]][Math.floor(rnd() * 3)];
      if (along) { g('metal').quad([x0, top, z1], [x1, top, z1], [x1, rh, b.z], [x0, rh, b.z], [0, 0, 1, 1], rc); g('metal').quad([x1, top, z0], [x0, top, z0], [x0, rh, b.z], [x1, rh, b.z], [0, 0, 1, 1], rc); g(b.type).quad([x0 + ov, top, z0], [x0 + ov, top, z1], [x0 + ov, rh, b.z], [x0 + ov, rh, b.z], [0, 0, .3, .3], b.tint); g(b.type).quad([x1 - ov, top, z1], [x1 - ov, top, z0], [x1 - ov, rh, b.z], [x1 - ov, rh, b.z], [0, 0, .3, .3], b.tint); }
      else { g('metal').quad([x1, top, z1], [x1, top, z0], [b.x, rh, z0], [b.x, rh, z1], [0, 0, 1, 1], rc); g('metal').quad([x0, top, z0], [x0, top, z1], [b.x, rh, z1], [b.x, rh, z0], [0, 0, 1, 1], rc); g(b.type).quad([x0, top, z1 - ov], [x1, top, z1 - ov], [b.x, rh, z1 - ov], [b.x, rh, z1 - ov], [0, 0, .3, .3], b.tint); g(b.type).quad([x1, top, z0 + ov], [x0, top, z0 + ov], [b.x, rh, z0 + ov], [b.x, rh, z0 + ov], [0, 0, .3, .3], b.tint); }
    } else if (b.roofStyle === 'dome') { const r2 = Math.min(b.w, b.d) * .3, drum = Array.from({ length: 20 }, (_, i) => { const a = -i / 20 * 6.283; return [b.x + Math.cos(a) * r2, b.z + Math.sin(a) * r2]; }); g('conc').polyWalls(drum, top, top + 2.5, (l, hh) => [l / 6, hh / 6], cc); domes.push([b.x, top + 2.5, b.z, r2]); }
    else if (!b.podium) { if (b.shape === 'box' || b.shape === 'chamfer') for (let k = 0; k < 4; k++) { const s2 = 1.5 + rnd() * 2.5, h2 = 1.2 + rnd() * 2.4, sc = b.shape === 'tier' ? .56 : 1; g(k ? 'metal' : 'conc').box(b.x + (rnd() - .5) * (b.w * sc - 8), b.z + (rnd() - .5) * (b.d * sc - 8), s2 * 1.4, s2, top, top + h2, 3, k ? [.45, .46, .47] : [.9, .86, .8]); }
      if (b.crown === 'pyramid') { const apex = [b.x, top + b.h * .13, b.z]; for (let i = 0; i < TP.length; i++) { const a = TP[i], c2 = TP[(i + 1) % TP.length]; g('metal').quad([a[0], top, a[1]], [c2[0], top, c2[1]], apex, apex, [0, 0, 1, 1], b.type === 'glass' ? [.35, .45, .5] : [.4, .42, .44]); } g('metal').box(b.x, b.z, .3, .3, apex[1], apex[1] + 8, 1, [.5, .5, .52]); }
      else if (b.crown === 'spire') { const sw = Math.min(b.w, b.d) * topSc * .22; g('metal').box(b.x, b.z, sw, sw, top, top + 7, 1, [.55, .57, .6]); const apex = [b.x, top + 7 + b.h * .22, b.z]; for (const [a, c2] of [[[-1, 1], [1, 1]], [[1, 1], [1, -1]], [[1, -1], [-1, -1]], [[-1, -1], [-1, 1]]]) g('metal').quad([b.x + a[0] * sw / 2, top + 7, b.z + a[1] * sw / 2], [b.x + c2[0] * sw / 2, top + 7, b.z + c2[1] * sw / 2], apex, apex, [0, 0, 1, 1], [.62, .64, .67]); }
      else if (b.h > 60) g('metal').box(b.x, b.z, .35, .35, b.h, b.h + 16, 3, [.4, .4, .42]); }
    if (b.type === 'ribbon' && b.shape === 'box' && !b.y0 && b.h < 45) for (let f = 1; f < floors; f++) { const yy = y + f * fh; for (const s of [-1, 1]) g('conc').box(b.x, b.z + s * (b.d / 2 + .45), b.w * .5, .9, yy - .1, yy + .12, 6, cc); }
  }
  if (domes.length) { const dm = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 24, 12, 0, 6.283, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x5f9a86, roughness: .45, metalness: .6 }), domes.length), o = new THREE.Object3D(); domes.forEach(([x, y, z, r], i) => { o.position.set(x, y, z); o.scale.setScalar(r); o.updateMatrix(); dm.setMatrixAt(i, o.matrix); }); dm.castShadow = dm.receiveShadow = true; scene.add(dm); }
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
  for (let s = 0; s < 4; s++) for (let a = -(L.SIZE + 38); a < L.SIZE + 38; a += 28) { const h = 18 + rnd() * 34, t = types[Math.floor(rnd() * 6)], [tw, th, bays, fl] = FACADE[t], c = a + 14, sg = s % 2 ? 1 : -1, x = s < 2 ? c : sg * (L.SIZE + 26), z = s < 2 ? sg * (L.SIZE + 26) : c, col = [.8 + rnd() * .4, .85 + rnd() * .25, .85 + rnd() * .2];
    if (Math.abs(x) > L.SIZE + 12 && Math.abs(z) > L.SIZE + 12 && s >= 2) continue; if (s === 0 && Math.abs(c) < 22) continue;
    g('shop').walls(x, z, 28.2, 28.2, .1, 4.8, () => [5 / 4, 1], [1, 1, 1]); g(t).walls(x, z, 28, 28, 4.8, h, l => [Math.round(28 / (tw / bays)) / bays, Math.round((h - 4.8) / (th / fl)) / fl], col); g('conc').box(x, z, 28.7, 28.7, h - .6, h + .8, 6, [.9, .87, .8]); }
  for (let k = 0; k < 230; k++) { const a = rnd() * 6.283, r = L.SIZE + 90 + rnd() * 460, w = 22 + rnd() * 24, h = 25 + Math.pow(rnd(), 2.2) * 190 * (1 - Math.abs(r - L.SIZE - 240) / 700), t = types[1 + Math.floor(rnd() * 4)], [tw, th] = FACADE[t], x = Math.cos(a) * r, z = Math.sin(a) * r; if (Math.max(Math.abs(x), Math.abs(z)) < L.SIZE + 65 || (Math.abs(x) < 820 && z < -560)) continue;
    g('far_' + t).walls(x, z, w, w, 0, h, (l, hh) => [l / tw, Math.round(hh / th * 3) / 3], [1, 1, 1]); g('conc').flat(x - w / 2, z - w / 2, x + w / 2, z + w / 2, h, 6, [.6, .6, .6]); }
  // street lamps
  const lampG = new Geo(); for (const l of L.lamps) { const c = [.16, .17, .18], dx = Math.sin(l.r), dz = Math.cos(l.r), Y = l.y || 0; lampG.box(l.x, l.z, .34, .34, Y, Y + .9, 1, c); lampG.box(l.x, l.z, .15, .15, Y + .9, Y + 7.4, 1, c); lampG.box(l.x + dx * 1.1, l.z + dz * 1.1, Math.abs(dx) * 2.2 + .12, Math.abs(dz) * 2.2 + .12, Y + 7.3, Y + 7.42, 1, c); lampG.box(l.x + dx * 2.1, l.z + dz * 2.1, .3 + Math.abs(dx) * .5, .3 + Math.abs(dz) * .5, Y + 7.2, Y + 7.34, 1, [.5, .5, .5]); }
  scene.add(lampG.build(M.metal));
  // traffic lights on ring crossings
  const tl = g('metal'), heads = L.signals, m4 = new THREE.Matrix4(), c3 = new THREE.Color(), pc = [.12, .13, .13];
  for (const s of heads) { tl.box(s.px, s.pz, .2, .2, .1, 6, 1, pc); if (s.ax === 'ns') tl.box((s.px + s.hx) / 2, s.pz, Math.abs(s.px - s.hx), .13, 5.8, 5.95, 1, pc); else tl.box(s.px, (s.pz + s.hz) / 2, .13, Math.abs(s.pz - s.hz), 5.8, 5.95, 1, pc); tl.box(s.hx, s.hz, .42, .42, 4.9, 6.1, 1, [.1, .1, .1]); }
  // three lamps (red, amber, green) on both faces of every head
  const lamps = new THREE.InstancedMesh(new THREE.PlaneGeometry(.26, .26), new THREE.MeshBasicMaterial({ side: 2 }), heads.length * 6), LC = [0xff2a1a, 0xffa81a, 0x2aff8a], LIT = [2, 1, 0];
  heads.forEach((s, i) => { for (let k = 0; k < 3; k++) for (let q = 0; q < 2; q++) { const sg = q ? 1 : -1, y = 5.85 - k * .37; if (s.ax === 'ns') m4.makeRotationY(sg > 0 ? 0 : Math.PI).setPosition(s.hx, y, s.hz + sg * .22); else m4.makeRotationY(sg * Math.PI / 2).setPosition(s.hx + sg * .22, y, s.hz); lamps.setMatrixAt(i * 6 + k * 2 + q, m4); lamps.setColorAt(i * 6 + k * 2 + q, c3.set(LC[k])); } });
  lamps.frustumCulled = false; scene.add(lamps); let lastL = -1, ov = null; const setOverride = o => { ov = o; lastL = -1; };
  const lights = t => { const q = Math.floor(t * 4); if (q === lastL) return; lastL = q; heads.forEach((s, i) => { let st = L.light(s.x, s.z, s.ax, t); if (ov && s.x === ov.x && s.z === ov.z) st = s.ax === ov.ax ? ov.st : 2; for (let k = 0; k < 3; k++) { c3.set(LC[k]).multiplyScalar(LIT[k] === st ? 3 : .06); lamps.setColorAt(i * 6 + k * 2, c3); lamps.setColorAt(i * 6 + k * 2 + 1, c3); } }); lamps.instanceColor.needsUpdate = true; };
  lights(0);
  // water
  const wt = tex.water_n; wt.wrapS = wt.wrapT = THREE.RepeatWrapping; wt.repeat.set(4, 4 * (2 * E1) / 64);
  const water = { material: new THREE.MeshStandardMaterial({ color: 0x17363d, roughness: .13, metalness: .2, envMapIntensity: .6, normalMap: wt, normalScale: new THREE.Vector2(.5, .5) }) };
  // the river: one ribbon along its bends; its ripples slide downstream, and logs and leaves float along with the current
  const wtR = wt.clone(); wtR.repeat.set(1, 1); wtR.needsUpdate = true; const riverMat = new THREE.MeshStandardMaterial({ color: 0x1a3a40, roughness: .12, metalness: .2, envMapIntensity: .6, normalMap: wtR, normalScale: new THREE.Vector2(.55, .55) });
  { const RP = L.riverPath, pos = [], uv = [], idx = []; RP.forEach((p, i) => { if (i % 2) return; for (const s of [-1, 1]) { pos.push(p[0] + p[3] * s * L.RH, L.WATER, p[1] - p[2] * s * L.RH); uv.push(s > 0 ? 2 : 0, p[4] / 16); } });
    for (let k = 0; k < pos.length / 6 - 1; k++) { const a = k * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); rg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); rg.setIndex(idx); rg.computeVertexNormals(); if (rg.attributes.normal.getY(0) < 0) { const ix = rg.index.array; for (let k = 0; k < ix.length; k += 3) { const t = ix[k + 1]; ix[k + 1] = ix[k + 2]; ix[k + 2] = t; } rg.computeVertexNormals(); }
    const rm = new THREE.Mesh(rg, riverMat); rm.receiveShadow = true; scene.add(rm); }
  const floats = [], logG = new THREE.CylinderGeometry(.22, .22, 2.4, 8).rotateZ(Math.PI / 2), leafG = new THREE.CircleGeometry(.5, 8).rotateX(-Math.PI / 2);
  const logs = new THREE.InstancedMesh(logG, new THREE.MeshStandardMaterial({ color: 0x5a3e28, roughness: .9 }), 24), leaves = new THREE.InstancedMesh(leafG, new THREE.MeshStandardMaterial({ color: 0x4f7a2e, roughness: .8, side: 2 }), 50);
  for (let i = 0; i < 74; i++) floats.push({ s: rnd() * L.riverPath[L.riverPath.length - 1][4], side: (rnd() - .5) * 1.6 * L.RH, v: 2.2 + rnd() * 1.6, spin: rnd() * 6, log: i < 24 }); for (const m of [logs, leaves]) { m.frustumCulled = false; m.castShadow = true; scene.add(m); }
  const fo = new THREE.Object3D(), RL = L.riverPath[L.riverPath.length - 1][4];
  const riverFlow = (t, dt) => { wtR.offset.y = -t * .22; let li = 0, fi = 0; for (const f of floats) { f.s = (f.s + f.v * dt) % RL; const RP = L.riverPath; let lo = 0, hi = RP.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (RP[m][4] <= f.s) lo = m; else hi = m; } const p = RP[lo], side = f.side * (1 - .25 * Math.sin(f.s * .02 + f.spin));
      fo.position.set(p[0] - p[3] * side, L.WATER + .06 + Math.sin(t * 1.5 + f.spin) * .03, p[1] + p[2] * side); fo.rotation.set(0, Math.atan2(p[2], p[3]) + f.spin + t * .1 * (f.log ? .3 : 1), 0); fo.scale.setScalar(Math.abs(p[1]) > L.SIZE + 8 ? 0 : 1); fo.updateMatrix(); if (f.log) logs.setMatrixAt(li++, fo.matrix); else leaves.setMatrixAt(fi++, fo.matrix); }
    logs.instanceMatrix.needsUpdate = leaves.instanceMatrix.needsUpdate = true; };
  const lake = new THREE.Mesh(new THREE.CircleGeometry(1, 64).rotateX(-Math.PI / 2), water.material); lake.scale.set(L.LAKE.rx, 1, L.LAKE.rz); lake.position.set(L.LAKE.x, L.WATER, L.LAKE.z); lake.receiveShadow = true; scene.add(lake);
  // green street-name blades on each crossing's traffic-light pole
  { const names = [...L.AVENUES, ...L.STREETS], N = names.length, c = document.createElement('canvas'); c.width = 512; c.height = 64 * N; const x = c.getContext('2d');
    names.forEach((n, r) => { const y = r * 64; x.fillStyle = '#17693a'; x.fillRect(0, y, 512, 64); x.strokeStyle = '#f2f2ea'; x.lineWidth = 4; x.strokeRect(6, y + 6, 500, 52); x.fillStyle = '#f7f7f0'; x.font = 'bold 38px "Barlow Condensed", Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(n.toUpperCase(), 256, y + 33, 470); });
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; const sg = new Geo(), W = 1.75, Hh = .25, uv = r => [0, 1 - (r + 1) / N, 1, 1 - r / N];
    for (const s of L.signals) { if (s.ax !== 'ns') continue; const a = L.ROADS.indexOf(s.x), b = L.AVENUES.length + L.ROADS.indexOf(s.z), px = s.px, pz = s.pz;
      for (const [y, r, along] of [[3.3, a, "z"], [3.9, b, "x"]]) { const y0 = y - Hh, y1 = y + Hh;
        if (along === 'z') { sg.quad([px + .03, y0, pz + W], [px + .03, y0, pz - W], [px + .03, y1, pz - W], [px + .03, y1, pz + W], uv(r)); sg.quad([px - .03, y0, pz - W], [px - .03, y0, pz + W], [px - .03, y1, pz + W], [px - .03, y1, pz - W], uv(r)); }
        else { sg.quad([px - W, y0, pz + .03], [px + W, y0, pz + .03], [px + W, y1, pz + .03], [px - W, y1, pz + .03], uv(r)); sg.quad([px + W, y0, pz - .03], [px - W, y0, pz - .03], [px - W, y1, pz - .03], [px + W, y1, pz - .03], uv(r)); } } }
    scene.add(sg.build(new THREE.MeshStandardMaterial({ map: t, roughness: .45, metalness: .1 }), false)); }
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
    leaf.onBeforeCompile = s => { inject(s, THREE.ShaderChunk); s.uniforms.wind = wind; s.vertexShader = 'uniform float wind;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      float ph = instanceMatrix[3].x + position.x*.15; transformed.xz += vec2(sin(wind*1.7+ph), cos(wind*1.3+ph))*position.y*.006;`); s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
      normal = normalize(vNormal);`).replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      reflectedLight.directDiffuse += diffuseColor.rgb*vec3(.05,.075,.0);`); };
    const list = L.trees.filter(q => q.k === k), A = new THREE.InstancedMesh(mk(t.b), bark, list.length), B = new THREE.InstancedMesh(lg, leaf, list.length), o = new THREE.Object3D();
    const ms = [], cs = []; list.forEach((q, i) => { const s = 11.5 / H * q.s; o.position.set(q.x, q.y ?? .1, q.z); o.rotation.y = q.r; o.scale.set(s, s * 1.05, s); if (q.street) o.scale.set(s * .85, s * 1.35, s * .85); o.updateMatrix(); ms.push(o.matrix.clone()); cs.push(new THREE.Color().setHSL(.2 + rnd() * .06, .25, .72 + rnd() * .2)); A.setMatrixAt(i, o.matrix); B.setMatrixAt(i, o.matrix); B.setColorAt(i, cs[i]); }); sets.push({ A, B, ms, cs });
    for (const m of [A, B]) { m.castShadow = m.receiveShadow = true; m.frustumCulled = false; scene.add(m); }
    B.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: lt, alphaTest: .42, side: THREE.DoubleSide });
  });
  // draw only trees near the camera and roughly in front of it
  const f = new THREE.Vector3(); const cull = cam => { cam.getWorldDirection(f); for (const { A, B, ms, cs } of sets) { let n = 0; for (let i = 0; i < ms.length; i++) { const e = ms[i].elements, dx = e[12] - cam.position.x, dz = e[14] - cam.position.z, d = dx * f.x + dz * f.z; if (d < -22 || dx * dx + dz * dz > 160 * 160) continue; A.setMatrixAt(n, ms[i]); B.setMatrixAt(n, ms[i]); B.setColorAt(n, cs[i]); n++; } A.count = B.count = n; A.instanceMatrix.needsUpdate = B.instanceMatrix.needsUpdate = B.instanceColor.needsUpdate = true; } };
  return { wind, cull, lights, setOverride, water: wt, riverFlow };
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
        } else { p.t += dt; p.v[1] -= 11 * dt; p.x += p.v[0] * dt; p.y += p.v[1] * dt; p.z += p.v[2] * dt; const g = L.ground(p.x, p.z, p.y + 1).h; if (Math.max(Math.abs(p.x), Math.abs(p.z)) > L.SIZE + 11) { p.v[0] *= -.4; p.v[2] *= -.4; }
          if (p.y < g + .2) { p.y = g + .2; p.v[1] = Math.abs(p.v[1]) * .35; const f = Math.exp(-dt * 5); p.v[0] *= f; p.v[2] *= f; p.w = p.w.map(e => e * f); }
          for (let i = 0; i < 3; i++) p.rot[i] += p.w[i] * dt; if (p.t > 14) { p.v = null; p.x = p.home.x; p.z = p.home.z; p.y = L.ground(p.x, p.z, 1).h; p.rot = [0, p.rot[1], 0]; } place(p); }
      }
    }
  };
}
