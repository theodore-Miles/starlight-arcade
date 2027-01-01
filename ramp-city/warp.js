// The city is laid out on a grid, then the whole world is bent smoothly so that streets curve and meet at angles.
// A few districts keep a straight grid (they are only shifted and turned). The river gets one big curve.
// Everything in the game (driving, traffic, lights) works on the grid; only what you see is bent.
const C = Math.cos, S = Math.sin, X = Math.exp;
const sm = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
export const GRIDS = [[-320, -80, -160, 80], [-140, 20, 330, 560]]; // x0, x1, z0, z1: these districts keep a straight grid
const F = 220, AR = 90, AW = 34;
const out = (x, z) => (1 - sm(720, 900, Math.abs(x))) * (1 - (z < 0 ? sm(1150, 1350, -z) : sm(720, 900, z)));
export function D(x, z) {
  let m = 1; for (const [x0, x1, z0, z1] of GRIDS) m *= 1 - (1 - sm(0, F, Math.max(x0 - x, x - x1, 0))) * (1 - sm(0, F, Math.max(z0 - z, z - z1, 0)));
  const g = X(-(((x - 200) / 300) ** 2)), g2 = X(-(((x - 200) / 210) ** 2)), o = out(x, z);
  return [(AR * g * C(Math.PI * z / 1250) + m * AW * S(z / 140 + x / 392 + 1) * (1 - g2)) * o, m * AW * S(x / 150 + z / 450 + 2) * o];
}
export const W = (x, z) => { const d = D(x, z); return [x + d[0], z + d[1]]; };
// how far the world is turned at a point (radians, counter-clockwise seen from above in x-z)
export function turn(x, z) { const a = D(x, z), b = D(x + 1, z), c = D(x, z + 1), jxx = 1 + b[0] - a[0], jzx = b[1] - a[1], jxz = c[0] - a[0], jzz = 1 + c[1] - a[1]; return Math.atan2(jzx - jxz, jxx + jzz); }
// from a bent (world) point back to the grid
export function unW(x, z) { let p = [x, z]; for (let i = 0; i < 8; i++) { const d = D(p[0], p[1]); p = [x - d[0], z - d[1]]; } return p; }
const n = v => (Number.isInteger(v) ? v + '.0' : String(v));
export const GLSL = `
vec2 warpD(vec2 p){ float x = p.x, z = p.y, m = 1.0;
${GRIDS.map(([x0, x1, z0, z1]) => `  m *= 1.0 - (1.0 - smoothstep(0.0, ${n(F)}, max(max(${n(x0)} - x, x - ${n(x1)}), 0.0))) * (1.0 - smoothstep(0.0, ${n(F)}, max(max(${n(z0)} - z, z - ${n(z1)}), 0.0)));`).join('\n')}
  float g = exp(-pow((x - 200.0) / 300.0, 2.0)), g2 = exp(-pow((x - 200.0) / 210.0, 2.0));
  float o = (1.0 - smoothstep(720.0, 900.0, abs(x))) * (1.0 - (z < 0.0 ? smoothstep(1150.0, 1350.0, -z) : smoothstep(720.0, 900.0, z)));
  return vec2(${n(AR)} * g * cos(3.14159265 * z / 1250.0) + m * ${n(AW)} * sin(z / 140.0 + x / 392.0 + 1.0) * (1.0 - g2), m * ${n(AW)} * sin(x / 150.0 + z / 450.0 + 2.0)) * o; }
float warpAng(vec2 p){ vec2 a = warpD(p), b = warpD(p + vec2(1.0, 0.0)), c = warpD(p + vec2(0.0, 1.0)); return atan((b.y - a.y) - (c.x - a.x), 2.0 + (b.x - a.x) + (c.y - a.y)); }
`;
// ---- drawing: bend every vertex on the graphics card
const PROJ = `vec4 mvPosition = vec4( transformed, 1.0 );
#ifdef USE_INSTANCING
  mvPosition = instanceMatrix * mvPosition;
#endif
mvPosition = modelMatrix * mvPosition; mvPosition.xz += warpD(mvPosition.xz); vec4 wrpW = mvPosition;
mvPosition = viewMatrix * mvPosition; gl_Position = projectionMatrix * mvPosition;`;
const WPOS = `#if defined( USE_ENVMAP ) || defined( DISTANCE ) || defined ( USE_SHADOWMAP ) || defined ( USE_TRANSMISSION ) || NUM_SPOT_LIGHT_COORDS > 0
  vec4 worldPosition = wrpW;
#endif`;
const NROT = `{ vec4 wq = vec4(position, 1.0);
#ifdef USE_INSTANCING
  wq = instanceMatrix * wq;
#endif
  wq = modelMatrix * wq; float wa = warpAng(wq.xz), wc = cos(wa), ws = sin(wa); vec3 nw = (vec4(transformedNormal, 0.0) * viewMatrix).xyz; nw.xz = vec2(wc * nw.x - ws * nw.z, ws * nw.x + wc * nw.z); transformedNormal = (viewMatrix * vec4(nw, 0.0)).xyz; }`;
export function inject(s, SC) {
  if (!s.vertexShader.includes('#include <project_vertex>')) return;
  s.vertexShader = s.vertexShader.replace(/void\s+main\s*\(\s*\)\s*\{/, GLSL + '\nvoid main() {').replace('#include <project_vertex>', PROJ).replace('#include <worldpos_vertex>', WPOS).replace('#include <defaultnormal_vertex>', SC.defaultnormal_vertex + '\n' + NROT);
}
// split long triangles so that bent roads and walls curve smoothly (only edges that run sideways need splitting)
export function tessellate(g, max = 12) {
  const names = Object.keys(g.attributes), A = names.map(n => ({ n, s: g.attributes[n].itemSize, a: Array.from(g.attributes[n].array) })), P = A[names.indexOf('position')].a;
  const work = g.index ? Array.from(g.index.array) : Array.from({ length: g.attributes.position.count }, (_, i) => i), out = [], cache = new Map(); let count = g.attributes.position.count, split = 0;
  const hl = (i, j) => Math.hypot(P[i * 3] - P[j * 3], P[i * 3 + 2] - P[j * 3 + 2]);
  const mid = (i, j) => { const key = i < j ? i * 1e7 + j : j * 1e7 + i; let m = cache.get(key); if (m !== undefined) return m; m = count++; for (const o of A) for (let k = 0; k < o.s; k++) o.a.push((o.a[i * o.s + k] + o.a[j * o.s + k]) / 2); cache.set(key, m); return m; };
  for (let t = 0; t < work.length; t += 3) { const a = work[t], b = work[t + 1], c = work[t + 2], ab = hl(a, b), bc = hl(b, c), ca = hl(c, a), m = Math.max(ab, bc, ca);
    if (m <= max) { out.push(a, b, c); continue; } split++;
    if (m === ab) { const q = mid(a, b); work.push(a, q, c, q, b, c); } else if (m === bc) { const q = mid(b, c); work.push(a, b, q, a, q, c); } else { const q = mid(c, a); work.push(a, b, q, q, b, c); } }
  if (!split) return;
  for (const o of A) { const old = g.attributes[o.n]; g.setAttribute(o.n, new (old.isInterleavedBufferAttribute ? Object.getPrototypeOf(old).constructor : old.constructor)(new Float32Array(o.a), o.s, old.normalized)); }
  g.setIndex(out); g.computeBoundingSphere();
}
