// City layout: pure data, used by physics, drawing and the minimap. Units are metres.
export const SIZE = 560; // the outermost roads are at +-SIZE
export const ROADS = []; for (let r = -SIZE; r <= SIZE; r += 80) ROADS.push(r);
export const ROAD_HALF = 8, BLOCK_HALF = 32, LOT_HALF = 28, KERB = 0.15, EDGE = SIZE + 12;
export const CENTRES = ROADS.slice(1).map(r => r - 40);
// a river runs north to south through one column of blocks; every east-west road crosses it on a bridge except one
export const RIVER = [168, 232], RIVER_X = 200, BROKEN = -320, WATER = -1.4;
// B buildings, P park, S stunt yard, D parking deck (drivable roof), T towers
// one letter per block, west to east; R is the river
const OLD = ['BBPBTTBRBP', 'PBBBTBBRTB', 'BBBTPBBRBT', 'TBBSBTDRPB', 'BPBBTTDRBB', 'BBPBTTBRTB', 'PBBBBBSRBB', 'BTTBPBBRPB', 'BBPBBTBRBB', 'TBBPBBBRBT'];

let seed = 20261;
export const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
// G: the big park (its inside roads become grass). H: a grassy hill with a road tunnel through it.
export const PARK = { x0: -552, x1: -408, z0: -312, z1: 312 }, LAKE = { x: -480, z: 40, rx: 44, rz: 85 };
export const HILL = { x0: -152, x1: -8, z0: -552, z1: -408, road: -80, top: 18, portal: 8, roof: 6.5 };
const inBox = (b, x, z, m = 0) => x > b.x0 - m && x < b.x1 + m && z > b.z0 - m && z < b.z1 + m;
export const inPark = (x, z, m) => inBox(PARK, x, z, m), inHill = (x, z, m) => inBox(HILL, x, z, m);
const smooth = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
// ---- the river winds through the city from north to south. RH is half its width.
export const RH = 30, riverPath = [];
{ const P = [[200, -640], [200, 640]]; // straight on the grid; the bend of the world (warp.js) gives it one big curve
  for (let i = 0; i < P.length - 1; i++) { const p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(P.length - 1, i + 2)], n = Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]));
    for (let k = 0; k < n; k++) { const t = k / n, t2 = t * t, t3 = t2 * t, f = (a, b, c, d) => .5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3); riverPath.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]); } }
  let s = 0; riverPath.forEach((p, i) => { const q = riverPath[Math.min(riverPath.length - 1, i + 1)], o = riverPath[Math.max(0, i - 1)], l = Math.hypot(q[0] - o[0], q[1] - o[1]) || 1; if (i) s += Math.hypot(p[0] - riverPath[i - 1][0], p[1] - riverPath[i - 1][1]); p.push((q[0] - o[0]) / l, (q[1] - o[1]) / l, s); }); }
const RB = { x0: 80, z0: -650, w: 250, h: 1300 }, rdistR = new Float32Array(RB.w * RB.h).fill(99), ridxR = new Uint16Array(RB.w * RB.h);
riverPath.forEach(([px, pz], id) => { const cx = Math.floor(px - RB.x0), cz = Math.floor(pz - RB.z0); for (let j = cz - 36; j <= cz + 36; j++) for (let i = cx - 36; i <= cx + 36; i++) { if (i < 0 || j < 0 || i >= RB.w || j >= RB.h) continue; const d = Math.hypot(RB.x0 + i + .5 - px, RB.z0 + j + .5 - pz), k = j * RB.w + i; if (d < rdistR[k]) { rdistR[k] = d; ridxR[k] = id; } } });
export function riverAt(x, z) { const i = Math.floor(x - RB.x0), j = Math.floor(z - RB.z0); if (i < 0 || j < 0 || i >= RB.w || j >= RB.h) return null; const k = j * RB.w + i; return rdistR[k] > 40 ? null : { d: rdistR[k], p: riverPath[ridxR[k]] }; }
export function riverX(z) { let best = riverPath[0]; for (const p of riverPath) if (Math.abs(p[1] - z) < Math.abs(best[1] - z)) best = p; return best[0]; }
const onGridRoad = (x, z) => Math.abs(x - Math.round(x / 80) * 80) < 8 || (Math.abs(z - Math.round(z / 80) * 80) < 8 && Math.round(z / 80) * 80 !== BROKEN);
// water: inside the river and not on a road (roads crossing the river are bridges, except the broken one)
export function isWater(x, z) { if (Math.abs(z) > SIZE + 8) return false; const r = riverAt(x, z); return !!r && r.d < RH && !onGridRoad(x, z); }
// does the river touch this block? Those blocks become riverside parks.
export const blockWet = (cx, cz) => { for (let a = -32; a <= 32; a += 4) for (let b = -32; b <= 32; b += 4) { const r = riverAt(cx + a, cz + b); if (r && r.d < RH + 1) return true; } return false; };
export function hillHeight(x, z) { // rises gently from the side roads, with a concrete portal wall at each tunnel end
  const H = HILL, dx = Math.min(x - H.x0, H.x1 - x), dz = Math.min(z - H.z0, H.z1 - z);
  return Math.min(H.top * smooth(dx / 58), H.portal + (H.top - H.portal) * smooth(dz / 40));
}
// U: a ramp down into the underground tunnel that runs beneath the city along x = -200
// the underground tunnel: down a ramp at (-200, -472), south, a bend east, a bend south, and up a ramp at (-40, 472)
export const UNDER = { ramp: 60, depth: -8, roof: -1.5, half: 8, x: -200, xEnd: -40 };
export const tunnelPath = []; { const add = (x, z, tx, tz) => { const l = tunnelPath[tunnelPath.length - 1]; tunnelPath.push([x, z, tx, tz, l ? l[4] + Math.hypot(x - l[0], z - l[1]) : 0]); };
  for (let z = -472; z < -160; z++) add(-200, z, 0, 1); for (let a = Math.PI; a > Math.PI / 2 + 1e-6; a -= 1 / 40) add(-160 + 40 * Math.cos(a), -160 + 40 * Math.sin(a), Math.sin(a), -Math.cos(a));
  for (let x = -160; x < -80; x++) add(x, -120, 1, 0); for (let a = -Math.PI / 2; a < -1e-6; a += 1 / 40) add(-80 + 40 * Math.cos(a), -80 + 40 * Math.sin(a), -Math.sin(a), Math.cos(a));
  for (let z = -80; z <= 472; z++) add(-40, z, 0, 1); }
export const TLEN = tunnelPath[tunnelPath.length - 1][4];
export function underFloor(s) { return UNDER.depth * smooth(Math.min(s, TLEN - s) / UNDER.ramp); }
const TB = { x0: -212, z0: -484, w: 184, h: 968 }, tdist = new Float32Array(TB.w * TB.h).fill(99), tidx = new Uint16Array(TB.w * TB.h);
tunnelPath.forEach(([px, pz], id) => { const cx = Math.floor(px - TB.x0), cz = Math.floor(pz - TB.z0); for (let j = cz - 11; j <= cz + 11; j++) for (let i = cx - 11; i <= cx + 11; i++) { if (i < 0 || j < 0 || i >= TB.w || j >= TB.h) continue; const d = Math.hypot(TB.x0 + i + .5 - px, TB.z0 + j + .5 - pz), k = j * TB.w + i; if (d < tdist[k]) { tdist[k] = d; tidx[k] = id; } } });
// nearest point of the tunnel: distance, how far along, and the direction from the middle of the tunnel
export function tunnelAt(x, z) { const i = Math.floor(x - TB.x0), j = Math.floor(z - TB.z0); if (i < 0 || j < 0 || i >= TB.w || j >= TB.h) return null; const k = j * TB.w + i; if (tdist[k] > 12) return null; const p = tunnelPath[tidx[k]], dx = x - p[0], dz = z - p[1], side = dx * -p[3] + dz * p[2]; return { d: Math.abs(side), side, s: p[4], p }; }
export const inUnder = (x, z) => { const t = tunnelAt(x, z); return !!t && t.d < UNDER.half && t.s > 0 && t.s < TLEN; };
export const inTrench = (x, z) => { const t = tunnelAt(x, z); return !!t && t.d < UNDER.half && (t.s < UNDER.ramp || t.s > TLEN - UNDER.ramp) && t.s > 0 && t.s < TLEN; };
// the railway: a loop on a deck 9 m up, above Granite-side and East Bank roads and 5th and 11th streets, with tight corners over the crossings
export const RAIL = { h: 9, a: 240, r: 10 }, railPath = [];
{ const A = RAIL.a, R = RAIL.r, c = A - R, add = (x, z, tx, tz) => { const l = railPath[railPath.length - 1]; railPath.push([x, z, tx, tz, l ? l[4] + Math.hypot(x - l[0], z - l[1]) : 0]); };
  for (let x = -c; x < c; x += 2) add(x, -A, 1, 0); for (let a = -Math.PI / 2; a < 0; a += .16) add(c + R * Math.cos(a), -c + R * Math.sin(a), -Math.sin(a), Math.cos(a));
  for (let z = -c; z < c; z += 2) add(A, z, 0, 1); for (let a = 0; a < Math.PI / 2; a += .16) add(c + R * Math.cos(a), c + R * Math.sin(a), -Math.sin(a), Math.cos(a));
  for (let x = c; x > -c; x -= 2) add(x, A, -1, 0); for (let a = Math.PI / 2; a < Math.PI; a += .16) add(-c + R * Math.cos(a), c + R * Math.sin(a), -Math.sin(a), Math.cos(a));
  for (let z = c; z > -c; z -= 2) add(-A, z, 0, -1); for (let a = Math.PI; a < 1.5 * Math.PI; a += .16) add(-c + R * Math.cos(a), -c + R * Math.sin(a), -Math.sin(a), Math.cos(a)); add(-c, -A, 1, 0); }
export const RLEN = railPath[railPath.length - 1][4];
export function railAt(s) { s = ((s % RLEN) + RLEN) % RLEN; let lo = 0, hi = railPath.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (railPath[m][4] <= s) lo = m; else hi = m; } const a = railPath[lo], b = railPath[hi], t = (s - a[4]) / ((b[4] - a[4]) || 1); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; }
export const STATIONS = [{ name: 'North Station', s: RAIL.a - RAIL.r }, { name: 'South Station', s: RLEN / 2 + RAIL.a - RAIL.r }];
export const railPillars = []; for (const p of railPath) { if (Math.round(p[4]) % 24 !== 0 || Math.abs(p[2]) + Math.abs(p[3]) > 1.01) continue; const along = Math.abs(p[2]) > .5 ? p[0] : p[1], nr = Math.round(along / 80) * 80; if (Math.abs(along - nr) > 13) railPillars.push([p[0], p[1]]); }
// the Speedway: a region north of the city, reached through a gate at the top of Central Ave
export const NORTH = { x0: -420, x1: 420, z0: -1040, z1: -612 }, TRACK = { zS: -700, zN: -900, xa: -250, xb: 250, R: 100, half: 10 };
export const inNorth = (x, z, m) => inBox(NORTH, x, z, m), inGate = (x, z) => Math.abs(x) < 8 && z <= -SIZE - 8 && z >= NORTH.z1 - 90;
// the nearest point on the track's centre line, and the racing direction there (anticlockwise on the map: east along the start straight)
export function trackNearest(x, z) {
  const T = TRACK, cz = (T.zS + T.zN) / 2; let px, pz, hx, hz;
  if (x >= T.xa && x <= T.xb) { pz = z > cz ? T.zS : T.zN; px = x; hx = pz === T.zS ? 1 : -1; hz = 0; }
  else { const ax = x > T.xb ? T.xb : T.xa, a = Math.atan2(z - cz, x - ax); px = ax + Math.cos(a) * T.R; pz = cz + Math.sin(a) * T.R; hx = Math.sin(a); hz = -Math.cos(a); }
  return { px, pz, hx, hz, d: Math.hypot(x - px, z - pz) };
}
// ---- Pinewood: a neighbourhood of houses on curvy streets east of the river. Its grid roads are gone except Summit Ave and 8th St.
export const RES = { x0: 248, x1: 552, z0: -232, z1: 232 }, RES2 = { x0: -552, x1: -248, z0: 408, z1: 552 }; // Pinewood, and Hillcrest in the south-west
export const inRes = (x, z, m) => inBox(RES, x, z, m) || inBox(RES2, x, z, m), onThrough = (x, z) => inBox(RES, x, z, 8) && (Math.abs(x - 400) < 8 || Math.abs(z) < 8);
const ring = (cx, cz, rx, rz, n) => Array.from({ length: n }, (_, i) => [cx + Math.cos(i / n * 6.283) * rx, cz + Math.sin(i / n * 6.283) * rz]);
const SPLINES = [['Willowbend Dr', 0, [[300, -240], [292, -185], [332, -125], [282, -62], [310, 0], [352, 62], [290, 122], [322, 182], [330, 240]]],
  ['Sunset Loop', 1, ring(480, -122, 46, 78, 14)], ['Sunset Loop', 0, [[404, -122], [418, -122], [434, -122]]], ['Sunset Loop', 0, [[480, -44], [480, -26], [480, -4]]],
  ['Birchwood Loop', 1, ring(480, 122, 46, 78, 14)], ['Birchwood Loop', 0, [[526, 122], [540, 122], [556, 122]]], ['Birchwood Loop', 0, [[480, 44], [480, 26], [480, 4]]],
  ['Hillcrest Rd', 0, [[-244, 470], [-290, 452], [-340, 492], [-392, 452], [-440, 494], [-492, 454], [-530, 480], [-556, 478]]], ['Aspen Way', 0, [[-470, 404], [-462, 428], [-470, 452], [-474, 470]]], ['Fern Court', 0, [[-330, 556], [-334, 540], [-328, 528]]], ['Fern Court', 1, ring(-326, 520, 10, 10, 8)]];
// smooth each street through its points (Catmull-Rom), one sample about every metre, with its direction
export const lanes = SPLINES.map(([name, closed, P]) => {
  const n = P.length, at = i => closed ? P[(i + n) % n] : P[Math.max(0, Math.min(n - 1, i))], pts = [];
  for (let i = 0; i < (closed ? n : n - 1); i++) { const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2), steps = Math.max(2, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1])));
    for (let s = 0; s < steps; s++) { const t = s / steps, t2 = t * t, t3 = t2 * t, f = (a, b, c, d) => .5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3); pts.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]); } }
  if (!closed) pts.push(P[n - 1]); else pts.push(pts[0]);
  return { name, closed, pts: pts.map((p, i) => { const q = pts[Math.min(pts.length - 1, i + 1)], o = pts[Math.max(0, i - 1)], l = Math.hypot(q[0] - o[0], q[1] - o[1]) || 1; return [p[0], p[1], (q[0] - o[0]) / l, (q[1] - o[1]) / l]; }) };
});
// distance from every square metre of Pinewood to the nearest street, and which street that is
const grids = [RES, RES2].map(R => { const W = R.x1 - R.x0, H = R.z1 - R.z0, dist = new Float32Array(W * H).fill(99), id = new Uint8Array(W * H);
  lanes.forEach((L2, n) => { for (const [px, pz] of L2.pts) { const cx = Math.floor(px - R.x0), cz = Math.floor(pz - R.z0); for (let j = cz - 10; j <= cz + 10; j++) for (let i = cx - 10; i <= cx + 10; i++) { if (i < 0 || j < 0 || i >= W || j >= H) continue; const d = Math.hypot(R.x0 + i + .5 - px, R.z0 + j + .5 - pz), k = j * W + i; if (d < dist[k]) { dist[k] = d; id[k] = n; } } } });
  return { R, W, H, dist, id }; });
export function resStreet(x, z) { for (const g of grids) { const i = Math.floor(x - g.R.x0), j = Math.floor(z - g.R.z0); if (i < 0 || j < 0 || i >= g.W || j >= g.H) continue; const k = j * g.W + i; return { d: g.dist[k], name: lanes[g.id[k]].name }; } return { d: 99, name: '' }; }
export const STREET_HALF = 5.2;
// rolling hills in the two neighbourhoods; flat at their edges (and along Summit Ave and 8th St) so the roads join up
const HILLS = [[RES, [[320, -150, 60, 10], [335, 140, 55, 9], [488, -150, 48, 8], [488, 140, 48, 8]]], [RES2, [[-330, 480, 48, 9], [-470, 500, 42, 7]]]];
export function resHeight(x, z) {
  for (const [R, hs] of HILLS) { if (!inBox(R, x, z)) continue; let h = 1.2 + 1.2 * Math.sin(x * .045) * Math.cos(z * .05); for (const [cx, cz, r, a] of hs) h += a * Math.exp(-((x - cx) ** 2 + (z - cz) ** 2) / (r * r));
    let e = Math.min(x - R.x0, R.x1 - x, z - R.z0, R.z1 - z); if (R === RES) e = Math.min(e, Math.abs(x - 400) - 8, Math.abs(z) - 8); return Math.max(0, h) * smooth(e / 34); }
  return 0;
}
export const houses = [], drives = [];
const MAP = []; for (let j = 0; j < 14; j++) { let row = ''; for (let i = 0; i < 14; i++) row += blockWet(-520 + i * 80, -520 + j * 80) ? 'W' : inRes(-520 + i * 80, -520 + j * 80) ? 'Y' : i >= 2 && i <= 11 && j >= 2 && j <= 11 ? OLD[j - 2][i - 2] : i < 2 && j >= 3 && j <= 10 ? 'G' : (i === 5 || i === 6) && j < 2 ? 'H' : (i === 4 && j === 1) || (i === 6 && j === 12) ? 'U' : 'BBBTBPBQKC'[Math.floor(rnd() * 10)]; MAP.push(row); }
// swap some plain blocks in the old middle of the city for plazas, parking lots and building sites
for (let j = 2; j <= 11; j++) for (let i = 2; i <= 11; i++) if (MAP[j][i] === 'B' && rnd() < .16) MAP[j] = MAP[j].slice(0, i) + 'QKC'[Math.floor(rnd() * 3)] + MAP[j].slice(i + 1);
export const fountains = [], sites = [];
const pick = a => a[Math.floor(rnd() * a.length)];

export const blocks = [], buildings = [], ramps = [], boxes = [], props = [], trees = [], lamps = [], parked = [], cash = [];
const TINTS = { brick: [[1, 1, 1], [1.15, 1.02, .92], [.82, .78, .78], [1.25, 1.2, 1.1]], stone: [[1, 1, 1], [1.08, 1.04, 1], [.86, .84, .84]], ribbon: [[1, 1, 1], [1.1, 1.03, .93], [.8, .82, .85]], glass: [[1, 1, 1], [.82, .95, .95], [1.05, 1, .92]], grid: [[1, 1, 1], [1.5, 1.3, 1.1], [2.2, 2.2, 2.2]] };
// not every building is a box: stepped towers, round and cut-corner towers, pointed tops, spires, domes and pitched roofs
function style(b) { const tall = b.h > 45, sq = Math.abs(b.w - b.d) < 7, r = rnd(), r2 = rnd();
  b.shape = tall ? (r < .3 ? 'tier' : r < .52 && sq ? 'round' : r < .75 ? 'chamfer' : 'box') : (r < .2 && sq && b.type !== 'brick' ? 'chamfer' : 'box');
  b.crown = tall ? (b.shape === 'round' ? (r2 < .6 ? 'spire' : '') : r2 < .3 ? 'pyramid' : r2 < .55 ? 'spire' : '') : '';
  b.roofStyle = !tall && !b.y0 && (b.type === 'brick' || b.type === 'stone') && b.h < 30 ? (r2 < .45 ? 'gable' : b.type === 'stone' && sq && b.w > 20 && r2 > .8 ? 'dome' : '') : ''; }
function building(x, z, w, d, h, type) {
  const b = { x, z, w, d, h, type, tint: pick(TINTS[type]), shop: h < 60 && rnd() < .8 };
  buildings.push(b); style(b);
  if (h > 52 && rnd() < .75) { b.h = 14 + rnd() * 8; b.shop = true; const t = { x, z, w: w * .72, d: d * .72, h, y0: b.h, type, tint: b.tint }; buildings.push(t); b.podium = true; b.shape = 'box'; b.roofStyle = ''; b.crown = ''; style(t); }
}
// dir: 0 = climbs toward +z, 1 = +x, 2 = -z, 3 = -x. (x,z) is the middle of the low edge.
export function ramp(x, z, dir, w, len, h, opt = {}) { if (inRes(x, z, 4) && !onThrough(x, z)) return; ramps.push({ x, z, dir, w, len, h, base: 0, pow: 1.5, ...opt }); }

CENTRES.forEach((cz, j) => CENTRES.forEach((cx, i) => {
  const t = MAP[j][i]; blocks.push({ x: cx, z: cz, t });
  if (t === 'B' || t === 'T') {
    const tall = t === 'T';
    const H = () => tall ? 48 + rnd() * 62 : 14 + rnd() * 24;
    const ty = () => tall ? pick(['glass', 'glass', 'grid', 'stone', 'ribbon']) : pick(['brick', 'brick', 'stone', 'ribbon', 'grid', 'brick']);
    const m = tall ? pick([1, 2]) : pick([4, 4, 2, 3]);
    if (m === 1) building(cx, cz, 50, 50, H() + 14, ty());
    else if (m === 2) { building(cx - 14.5, cz, 27, 56, H(), ty()); building(cx + 14.5, cz, 27, 56, H(), ty()); }
    else if (m === 3) { building(cx, cz - 14.5, 56, 27, H(), ty()); building(cx - 14.5, cz + 14.5, 27, 27, H(), ty()); building(cx + 14.5, cz + 14.5, 27, 27, H(), ty()); }
    else for (const a of [-14, 14]) for (const b of [-14, 14]) building(cx + a, cz + b, 28, 28, H(), ty());
  } else if (t === 'Q') { // a paved plaza with a fountain, trees and benches
    fountains.push({ x: cx, z: cz }); for (let k = 0; k < 10; k++) { const a = k / 10 * 6.283 + .3; trees.push({ x: cx + Math.cos(a) * 20, z: cz + Math.sin(a) * 20, s: .55 + rnd() * .25, r: rnd() * 6.28, k: k % 2 }); }
    for (const [a, b] of [[-12, 0], [12, 0], [0, -12], [0, 12]]) props.push({ x: cx + a, z: cz + b, t: 'bin' });
  } else if (t === 'K') { // a parking lot
    for (const row of [-10, 10]) for (let k = -7; k <= 7; k++) if (rnd() < .6) parked.push({ x: cx + k * 3.2, z: cz + row, r: row < 0 ? 0 : Math.PI });
  } else if (t === 'C') { // a building site with dirt jumps and a crane
    sites.push({ x: cx, z: cz }); ramp(cx - 14, cz + 6, 1, 6, 9, 2, { dirt: 1 }); ramp(cx + 14, cz - 6, 3, 6, 9, 2, { dirt: 1 });
    for (let k = 0; k < 8; k++) props.push({ x: cx - 20 + k * 2.2, z: cz - 20, t: k % 3 ? 'cone' : 'barrel' }); for (let k = 0; k < 6; k++) props.push({ x: cx + 8 + (k % 3) * 1.1, z: cz + 14 + Math.floor(k / 3) * 1.1, t: 'box' });
  } else if (t === 'P') {
    for (let k = 0; k < 13; k++) { const a = rnd() * 6.28, r = 11 + rnd() * 15; trees.push({ x: cx + Math.cos(a) * r, z: cz + Math.sin(a) * r, s: .8 + rnd() * .5, r: rnd() * 6.28, k: k % 2 }); }
    for (let k = 0; k < 4; k++) props.push({ x: cx + (k % 2 ? 7 : -7), z: cz + (k > 1 ? 7 : -7), t: 'bin' });
  }
  if (t === 'W' || t === 'G' || t === 'H' || t === 'U' || t === 'Y') return;
  // street furniture
  for (const s of [-1, 1]) for (const a of [-20, 20]) {
    lamps.push({ x: cx + a, z: cz + s * 30.6, r: s > 0 ? 0 : Math.PI }); 
    lamps.push({ x: cx + s * 30.6, z: cz + a, r: s > 0 ? Math.PI / 2 : -Math.PI / 2 });
  }
  if (t === 'B' || t === 'T') for (const s of [-1, 1]) for (const a of [-9, 9]) {
    if (rnd() < .42) trees.push({ x: cx + a, z: cz + s * 30, s: .5 + rnd() * .2, r: rnd() * 6.28, k: 0, street: 1 });
    if (rnd() < .42) trees.push({ x: cx + s * 30, z: cz + a, s: .5 + rnd() * .2, r: rnd() * 6.28, k: 1, street: 1 });
    if (rnd() < .5) props.push({ x: cx + a * 1.5, z: cz + s * 30.4, t: pick(['bin', 'hydrant', 'bin', 'box']) });
  }
}));

// ---- ramps on the ramp roads (0 and +-160). Each pair jumps the ring-road traffic.
for (const r of [0, -160, 160]) for (const c of [-80, 80]) {
  const big = r === 0 ? 1 : 0, len = 14 + big * 3, h = 2.5 + big * .7, off = 2.6;
  const skipX = r === 160 && c < 0, skipZ = r === -160 && c > 0;       // left clear for the mega ramps
  if (!skipZ) { ramp(r - off, c - 17 - len, 0, 5.4, len, h); ramp(r + off, c + 17 + len, 2, 5.4, len, h); }
  if (!skipX) { ramp(c - 17 - len, r + off, 1, 5.4, len, h); ramp(c + 17 + len, r - off, 3, 5.4, len, h); }
}
ramp(-226, 160, 1, 10, 38, 9, { mega: 1 }); ramp(-160, 226, 2, 10, 38, 9, { mega: 1 });
ramp(372, 0, 3, 8, 22, 5.5);
// the river jump: the bridge on this road is gone, so take the ramp and fly across
export const brokenSpan = (() => { let a = null, b = null; for (let x = 80; x < 330; x += .5) if (isWater(x, BROKEN) || isWater(x, BROKEN - 7.5) || isWater(x, BROKEN + 7.5)) { if (a == null) a = x; b = x; } return [a, b]; })();
ramp(brokenSpan[0] - 23, BROKEN, 1, 8, 22, 4.5, { mega: 1 });
for (const r of [-320, 320]) for (const c of [-240, 240]) { ramp(r - 2.6, c - 31, 0, 5.4, 14, 2.5); ramp(r + 2.6, c + 31, 2, 5.4, 14, 2.5); } ramp(0, -226, 0, 8, 24, 5.5);

// ---- the big park: trees, a lake with a path round it, lamps and cash
for (let k = 0, n = 0; k < 900 && n < 170; k++) { const x = PARK.x0 + 5 + rnd() * (PARK.x1 - PARK.x0 - 10), z = PARK.z0 + 5 + rnd() * (PARK.z1 - PARK.z0 - 10), e = ((x - LAKE.x) / LAKE.rx) ** 2 + ((z - LAKE.z) / LAKE.rz) ** 2; if (e < 1.75 || Math.abs(x - LAKE.x) < 4) continue; trees.push({ x, z, s: .75 + rnd() * .6, r: rnd() * 6.28, k: n++ % 2 }); }
for (let k = 0; k < 16; k++) { const a = k / 16 * 6.283, c = Math.cos(a), s = Math.sin(a); lamps.push({ x: LAKE.x + c * (LAKE.rx + 11.5), z: LAKE.z + s * (LAKE.rz + 11.5), r: Math.atan2(-c, -s) }); if (k % 2) props.push({ x: LAKE.x + c * (LAKE.rx + 10.8), z: LAKE.z + s * (LAKE.rz + 10.8), t: 'bin' }); }
for (let k = 0; k < 24; k++) { const a = (k + .5) / 24 * 6.283; cash.push({ x: LAKE.x + Math.cos(a) * (LAKE.rx + 7), z: LAKE.z + Math.sin(a) * (LAKE.rz + 7), y: 1.05, v: 40 }); }
ramp(LAKE.x - 2.6, LAKE.z + LAKE.rz + 40, 2, 7, 16, 3.2, { mega: 1 }); // jump along the lake
// ---- cash in the underground tunnel, and at the Speedway
for (let i = 0; i < tunnelPath.length; i += 55) { const [px, pz, tx, tz, s] = tunnelPath[i]; if (s > UNDER.ramp + 10 && s < TLEN - UNDER.ramp - 10) cash.push({ x: px - tz * 2.8, z: pz + tx * 2.8, y: UNDER.depth + 1, v: 50 }); }
{ const T = TRACK, cz = (T.zS + T.zN) / 2; for (let k = 0; k < 14; k++) { const a = k / 14 * 6.283; cash.push({ x: (a < 3.14 ? T.xb : T.xa) + Math.cos(a < 3.14 ? a - 1.571 : a + 1.571) * T.R, z: cz + Math.sin(a < 3.14 ? a - 1.571 : a + 1.571) * T.R, y: 1.05, v: 60 }); } }
ramp(-70, (TRACK.zS + TRACK.zN) / 2, 1, 8, 16, 3.4); ramp(70, (TRACK.zS + TRACK.zN) / 2, 3, 8, 16, 3.4);
for (let k = 0; k < 120; k++) { const t = k / 120, side = k % 4, x = side < 2 ? NORTH.x0 + 8 + t * 4 * (NORTH.x1 - NORTH.x0 - 16) % (NORTH.x1 - NORTH.x0 - 16) : side === 2 ? NORTH.x0 + 7 : NORTH.x1 - 7, z = side === 0 ? NORTH.z0 + 7 : side === 1 ? NORTH.z0 + 18 : NORTH.z0 + 12 + rnd() * (NORTH.z1 - NORTH.z0 - 40); trees.push({ x, z, s: .8 + rnd() * .5, r: rnd() * 6.28, k: k % 2 }); }
// ---- trees on the tunnel hill
for (let k = 0, n = 0; k < 300 && n < 26; k++) { const x = HILL.x0 + 8 + rnd() * (HILL.x1 - HILL.x0 - 16), z = HILL.z0 + 6 + rnd() * (HILL.z1 - HILL.z0 - 12); if (Math.abs(x - HILL.road) < 12) continue; trees.push({ x, z, y: hillHeight(x, z) - .2, s: .7 + rnd() * .5, r: rnd() * 6.28, k: n++ % 2 }); }
// ---- Pinewood houses: along both sides of each street, facing it, with a driveway; trees, lamps, cash and some cars at home
{ const clearOf = (x, z) => { const s = resStreet(x, z); return Math.min(s.d, onThrough(x, z) ? 0 : Math.min(Math.abs(x - 400), Math.abs(z)) - 2.8); };
  const BODY = [[.93, .91, .86], [.88, .82, .7], [.72, .8, .86], [.75, .82, .7], [.9, .78, .7], [.82, .72, .6], [.96, .95, .92]], ROOF = [[.3, .31, .33], [.42, .26, .2], [.22, .25, .3], [.5, .3, .22], [.36, .34, .3]];
  lanes.forEach((L2, li) => { const n = L2.pts.length; for (let i = 6; i < n - 6; i += 21) for (const s of [-1, 1]) {
    const [px, pz, tx, tz] = L2.pts[i], nx = -tz * s, nz = tx * s, w = 10 + rnd() * 3, d = 8.5 + rnd() * 2, back = 13 + d / 2 - 4, x = px + nx * back, z = pz + nz * back;
    if (!inRes(x, z, -6) || clearOf(x, z) < 9.5 || houses.some(h => Math.hypot(h.x - x, h.z - z) < 15)) continue;
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [x + tx * a * w / 2 + nx * b * d / 2, z + tz * a * w / 2 + nz * b * d / 2]); if (corners.some(([cx, cz]) => clearOf(cx, cz) < 6.5 || !inRes(cx, cz, -2))) continue;
    const two = rnd() < .45; houses.push({ x, z, yaw: Math.atan2(-nx, -nz), w, d, h: two ? 6 : 3.4, two, body: BODY[Math.floor(rnd() * BODY.length)], roof: ROOF[Math.floor(rnd() * ROOF.length)] });
    const side = (rnd() < .5 ? -1 : 1) * (w / 2 - 1.8), dx = px + tx * side, dz = pz + tz * side; drives.push({ x0: dx + nx * STREET_HALF, z0: dz + nz * STREET_HALF, x1: dx + nx * (back - d / 2), z1: dz + nz * (back - d / 2), tx, tz });
    if (rnd() < .38) { const m = (STREET_HALF + back - d / 2) / 2; parked.push({ x: dx + nx * m, z: dz + nz * m, r: Math.atan2(rnd() < .5 ? nx : -nx, rnd() < .5 ? nz : -nz) }); }
    const yx = x + nx * (d / 2 + 7) + tx * (rnd() - .5) * 6, yz = z + nz * (d / 2 + 7) + tz * (rnd() - .5) * 6; if (inRes(yx, yz, -3) && clearOf(yx, yz) > 7) trees.push({ x: yx, z: yz, s: .6 + rnd() * .4, r: rnd() * 6.28, k: (i + li) % 2 }); }
    for (let i = 10; i < n - 5; i += 40) { const [px, pz, tx, tz] = L2.pts[i], s = (i / 40) % 2 ? 1 : -1, x = px - tz * s * 7.6, z = pz + tx * s * 7.6; if (inRes(x, z, -1) && clearOf(x, z) > 7) lamps.push({ x, z, r: Math.atan2(tz * s, -tx * s) }); }
    for (let i = 20; i < n - 10; i += 45) { const [px, pz] = L2.pts[i]; cash.push({ x: px, z: pz, y: .9, v: 30 }); } });
}
// ---- stunt yard 1: funbox
{ const x = -120, z = -120, b = 7; boxes.push({ x, z, w: 2 * b, d: 2 * b, h: 2.4, kind: 'deck' });
  ramp(x, z - b - 11, 0, 8, 11, 2.4, { pow: 1.15 }); ramp(x, z + b + 11, 2, 8, 11, 2.4, { pow: 1.15 });
  ramp(x - b - 11, z, 1, 8, 11, 2.4, { pow: 1.15 }); ramp(x + b + 11, z, 3, 8, 11, 2.4, { pow: 1.15 });
  for (const [a, c] of [[-21, -21], [21, 21], [-21, 21], [21, -21]]) for (let k = 0; k < 5; k++) props.push({ x: x + a + (k % 3) * 1.1 - 1, z: z + c + Math.floor(k / 3) * 1.1, t: 'barrel' }); }
// ---- stunt yard 2: big gap with crates to clear
{ const x = 120, z = 120; ramp(x - 6, z - 27, 0, 9, 17, 4); ramp(x - 6, z + 27, 2, 9, 17, 4); ramp(x + 14, z + 24, 2, 7, 10, 2.2); ramp(x + 14, z - 24, 0, 7, 10, 2.2);
  for (let k = 0; k < 18; k++) props.push({ x: x - 10 + (k % 6) * 1.5, z: z - 2 + Math.floor(k / 6) * 1.5, t: 'box' });
  for (let k = 0; k < 10; k++) props.push({ x: x + 22, z: z - 18 + k * 4, t: 'cone' }); }
// ---- two parking decks: drive up, then jump roof to roof across the street
for (const [z, s] of [[-120, 1], [-40, -1]]) {
  const x = 120, H = 6;
  boxes.push({ x: x - 6, z, w: 44, d: 56, h: H, kind: 'deck', garage: 1 }, { x: x + 22, z: z + s * -20, w: 12, d: 16, h: H, kind: 'deck', garage: 1 });
  ramp(x + 22, z + s * 28, s > 0 ? 2 : 0, 11, 40, H, { pow: 1, plain: 1 });
  ramp(x - 6, z + s * 16, s > 0 ? 0 : 2, 9, 12, 2.2, { base: H });
}
// ---- cones and barrels near ramps, parked cars, cash
for (const r of ramps) if (!r.plain && !r.base) for (const s of [-1, 1]) { const p = rampPoint(r, s * (r.w / 2 + .7), -1); props.push({ x: p.x, z: p.z, t: 'cone' }); }
for (const r of [0, -160, 160]) for (const c of CENTRES) for (const s of [-1, 1]) {
  if ((inRes(r, c, 10) && !onThrough(r, c)) || (inRes(c, r, 10) && !onThrough(c, r)) || inPark(r, c, 10) || inPark(c, r, 10) || inHill(r, c, 10) || inHill(c, r, 10)) continue;
  const clear = (x, z) => !ramps.some(q => { const p = rampPoint(q, 0, q.len / 2); return Math.hypot(p.x - x, p.z - z) < q.len / 2 + 5; });
  if (rnd() < .5) { const p = { x: r + s * 6.7, z: c + (rnd() - .5) * 30, r: s > 0 ? Math.PI : 0 }; if (clear(p.x, p.z)) parked.push(p); }
  if (rnd() < .5) { const p = { x: c + (rnd() - .5) * 30, z: r + s * 6.7, r: s > 0 ? Math.PI / 2 : -Math.PI / 2 }; if (clear(p.x, p.z)) parked.push(p); }
}
export function rampPoint(r, side, along) { const a = r.dir * Math.PI / 2, fx = Math.sin(a), fz = Math.cos(a); return { x: r.x + fx * along + fz * side, z: r.z + fz * along - fx * side }; }
for (const r of ramps) if (!r.plain) { // an arc of cash over every jump
  const slope = r.pow * r.h / r.len, n = r.mega ? 7 : 3, v = r.mega ? 38 : 27, vx = v / Math.hypot(1, slope), vy = vx * slope;
  for (let k = 1; k <= n; k++) { const t = k * .34, p = rampPoint(r, 0, r.len + vx * t); cash.push({ x: p.x, z: p.z, y: r.base + r.h + vy * t - 5.6 * t * t + 1, v: r.mega ? 250 : 100 }); }
}
for (const r of ROADS) for (const c of CENTRES) if (!(inRes(c, r, 8) && !onThrough(c, r)) && !(inRes(r, c, 8) && !onThrough(r, c)) && !inPark(c, r, 8) && !inPark(r, c, 8) && !inHill(c, r, 8) && rnd() < .45) for (let k = -1; k < 2; k++) cash.push(rnd() < .5 ? { x: r + 2.8, z: c + k * 6, y: .9, v: 25 } : { x: c + k * 6, z: r - 2.8, y: .9, v: 25 });

// ---- boulevards: three curving roads that cut across the blocks at angles
export const BH = 7, BLV_Y = KERB + .02;
export const boulevards = [
  { name: 'Crescent Blvd', c: [[-400, -252], [-310, -300], [-190, -292], [-70, -252], [40, -190], [110, -212], [153, -232]] },
  { name: 'Old Town Pkwy', c: [[-404, 182], [-330, 232], [-230, 290], [-130, 300], [-30, 262], [40, 215], [80, 200]] },
  { name: 'Meadow Dr', c: [[40, -190], [28, -100], [52, 0], [30, 100], [40, 215]] }];
for (const b of boulevards) { const P = b.c, pts = [];
  for (let i = 0; i < P.length - 1; i++) { const p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(P.length - 1, i + 2)], n = Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]));
    for (let k = 0; k < n; k++) { const t = k / n, t2 = t * t, t3 = t2 * t, f = (a, b2, c, d) => .5 * (2 * b2 + (-a + c) * t + (2 * a - 5 * b2 + 4 * c - d) * t2 + (-a + 3 * b2 - 3 * c + d) * t3); pts.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]); } }
  pts.push(P[P.length - 1].slice()); pts.forEach((p, i) => { const q = pts[Math.min(pts.length - 1, i + 1)], o = pts[Math.max(0, i - 1)], l = Math.hypot(q[0] - o[0], q[1] - o[1]) || 1; p.push((q[0] - o[0]) / l, (q[1] - o[1]) / l); }); b.pts = pts; }
const BB = { x0: -430, z0: -330, w: 610, h: 660 }, bdist = new Float32Array(BB.w * BB.h).fill(99), bwho = new Int16Array(BB.w * BB.h).fill(-1), bidx = new Uint16Array(BB.w * BB.h);
boulevards.forEach((b, bi) => b.pts.forEach(([px, pz], id) => { const cx = Math.floor(px - BB.x0), cz = Math.floor(pz - BB.z0); for (let j = cz - 14; j <= cz + 14; j++) for (let i = cx - 14; i <= cx + 14; i++) { if (i < 0 || j < 0 || i >= BB.w || j >= BB.h) continue; const d = Math.hypot(BB.x0 + i + .5 - px, BB.z0 + j + .5 - pz), k = j * BB.w + i; if (d < bdist[k]) { bdist[k] = d; bwho[k] = bi; bidx[k] = id; } } }));
export function blvdAt(x, z) { const i = Math.floor(x - BB.x0), j = Math.floor(z - BB.z0); if (i < 0 || j < 0 || i >= BB.w || j >= BB.h) return null; const k = j * BB.w + i; return bwho[k] < 0 ? null : { d: bdist[k], b: boulevards[bwho[k]], p: boulevards[bwho[k]].pts[bidx[k]] }; }
const onBlvd = (x, z, m = 0) => (blvdAt(x, z)?.d ?? 99) < BH + m;
// clear the way: anything standing where a boulevard runs is taken away
{ const hits = (x, z, w, d, m) => { for (let a = -w / 2; a <= w / 2 + .01; a += Math.min(2, w / 2 || 1)) for (let c = -d / 2; c <= d / 2 + .01; c += Math.min(2, d / 2 || 1)) if (onBlvd(x + a, z + c, m)) return true; return false; };
  const keep = (arr, f) => { const k = arr.filter(o => !f(o)); arr.length = 0; arr.push(...k); };
  keep(buildings, b => hits(b.x, b.z, b.w, b.d, 2.5)); keep(boxes, b => hits(b.x, b.z, b.w, b.d, 2)); keep(ramps, r => { const a = rampPoint(r, 0, 0), c = rampPoint(r, 0, r.len); return onBlvd(a.x, a.z, 4) || onBlvd(c.x, c.z, 4) || onBlvd((a.x + c.x) / 2, (a.z + c.z) / 2, 4); });
  for (const a of [props, trees, lamps, parked]) keep(a, o => onBlvd(o.x, o.z, 1.5)); keep(cash, c => c.y > 4 ? false : onBlvd(c.x, c.z, -1) ? (c.y = Math.max(c.y, 1) + BLV_Y, false) : false);
  keep(fountains, f => onBlvd(f.x, f.z, 8)); keep(sites, c => hits(c.x, c.z, 56, 56, 0)); keep(railPillars, p => onBlvd(p[0], p[1], 1.5));
  // lamps and trees along both sides
  const clearOf = (x, z) => !onGridRoad(x, z) && !onBlvd(x, z, 1) && !buildings.some(b => Math.abs(x - b.x) < b.w / 2 + 1 && Math.abs(z - b.z) < b.d / 2 + 1) && !boxes.some(b => Math.abs(x - b.x) < b.w / 2 + 1 && Math.abs(z - b.z) < b.d / 2 + 1) && !ramps.some(r => { const p = rampPoint(r, 0, r.len / 2); return Math.hypot(p.x - x, p.z - z) < r.len / 2 + 3; });
  for (const b of boulevards) for (let i = 6; i < b.pts.length - 6; i += 13) { const [px, pz, tx, tz] = b.pts[i]; for (const s of [-1, 1]) { const x = px - tz * s * (BH + 1.6), z = pz + tx * s * (BH + 1.6); if (i % 39 === 6 && clearOf(x, z)) lamps.push({ x, z, r: Math.atan2(tz * s, -tx * s) }); else { const x2 = px - tz * s * (BH + 3.4), z2 = pz + tx * s * (BH + 3.4); if (clearOf(x2, z2)) trees.push({ x: x2, z: z2, s: .55 + rnd() * .3, r: rnd() * 6.28, k: i % 2 }); } }
    if (i % 52 === 19) cash.push({ x: px, z: pz, y: 1 + BLV_Y, v: 50 }); } }
// ---- solid things for physics: axis-aligned boxes {x0,x1,z0,z1,h}
export const solids = [];
const solid = (x, z, w, d, h, y0 = 0, k, more) => solids.push({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, h, y0, k, ...more });
for (const b of buildings) solid(b.x, b.z, b.w, b.d, b.h, b.y0 || 0, undefined, { b });
for (const b of boxes) solid(b.x, b.z, b.w, b.d, b.h, 0, 'deck');
// riverside parks: trees and lamps along both banks
for (let i = 0; i < riverPath.length; i += 13) { const [px, pz, tx, tz] = riverPath[i]; for (const s of [-1, 1]) { const o = RH + 7 + (i % 3), x = px - tz * s * o, z = pz + tx * s * o; if (Math.abs(z) < SIZE - 4 && !onGridRoad(x, z) && !isWater(x, z) && riverAt(x, z)?.d > RH + 3) trees.push({ x, z, s: .6 + rnd() * .35, r: rnd() * 6.28, k: i % 2 });
  if (i % 52 === 0) { const x2 = px - tz * s * (RH + 3), z2 = pz + tx * s * (RH + 3); if (Math.abs(z2) < SIZE - 4 && !onGridRoad(x2, z2) && riverAt(x2, z2)?.d > RH + 1.5) lamps.push({ x: x2, z: z2, r: Math.atan2(tz * s, -tx * s) }); } } }
{ const dry = o => !isWater(o.x, o.z) && !(riverAt(o.x, o.z)?.d < RH + 1 && !onGridRoad(o.x, o.z)); for (const a of [trees, lamps, props, parked]) { const keep = a.filter(dry); a.length = 0; a.push(...keep); } const kc = cash.filter(c => c.y > 3 || dry(c)); cash.length = 0; cash.push(...kc); }
// things in the neighbourhoods sit on the hills
for (const a of [lamps, trees, parked]) for (const o of a) if (inRes(o.x, o.z) && o.y == null) o.y = resHeight(o.x, o.z) - (a === trees ? .2 : 0);
for (const c of cash) if (inRes(c.x, c.z)) c.y += resHeight(c.x, c.z);
for (const h of houses) { const c = Math.cos(h.yaw), s = Math.sin(h.yaw); h.y = Math.min(...[[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]].map(([a, b]) => resHeight(h.x + c * a * h.w / 2 + s * b * h.d / 2, h.z - s * a * h.w / 2 + c * b * h.d / 2))); }
for (const t of trees) solid(t.x, t.z, .6, .6, 5 + (t.y || 0), 0, 'tree');
for (const l of lamps) solid(l.x, l.z, .35, .35, 7 + (l.y || 0), 0, 'tree');
// traffic lights: one pole for north-south traffic and one for east-west traffic at every crossing
export const signals = [];
for (const x of ROADS) for (const z of ROADS) for (const ax of ['ns', 'ew']) {
  let sx = ax === 'ns' ? 1 : -1, px = x + sx * 10.5; const pz = z + (ax === 'ns' ? 10.5 : -10.5);
  if (isWater(px, pz) || (riverAt(px, pz)?.d < RH + 1.5 && !onGridRoad(px, pz))) { sx = -sx; px = x + sx * 10.5; if (riverAt(px, pz)?.d < RH + 1.5) continue; }
  if (Math.max(Math.abs(px), Math.abs(pz)) > SIZE + 11 || (inRes(x, z, 1) && !(x === 400 && z === 0)) || inPark(x, z) || inHill(x, z) || inPark(px, pz, 1) || inHill(px, pz, 1)) continue;
  signals.push({ x, z, ax, px, pz, hx: ax === 'ns' ? x + sx * 3.9 : px, hz: ax === 'ns' ? pz : z - 3.9 });
}
{ const k = signals.filter(s => !onBlvd(s.px, s.pz, 1.5)); signals.length = 0; signals.push(...k); }
for (const s of signals) solid(s.px, s.pz, .3, .3, 6, 0, 'tree');
// the tunnel: side walls inside, and the portal walls at both ends
for (const s of [-1, 1]) solid(HILL.road + s * 8.2, (HILL.z0 + HILL.z1) / 2, .4, HILL.z1 - HILL.z0, HILL.roof, 0, 'wall');
for (const z of [HILL.z0, HILL.z1]) { solid((HILL.x0 + HILL.road - 8) / 2, z, HILL.road - 8 - HILL.x0, .6, HILL.portal, 0, 'wall'); solid((HILL.road + 8 + HILL.x1) / 2, z, HILL.x1 - HILL.road - 8, .6, HILL.portal, 0, 'wall'); }
// street names: avenues run north to south, numbered streets run east to west
export const AVENUES = ['Harbor', 'Willow', 'Granite', 'Maple', 'Union', 'Cedar', 'Kestrel', 'Central', 'Oak', 'Riverside', 'East Bank', 'Summit', 'Birch', 'Canal', 'Lantern'].map(n => n + ' Ave');
export const STREETS = ROADS.map((r, i) => (i + 1) + (i % 10 === 0 && i !== 10 ? 'st' : i % 10 === 1 && i !== 11 ? 'nd' : i % 10 === 2 && i !== 12 ? 'rd' : 'th') + ' St');
export function placeName(x, z, y = 0) {
  if (inUnder(x, z) && (inTrench(x, z) || y < -1)) return inTrench(x, z) ? 'Tunnel ramp' : 'Underground tunnel';
  if (inGate(x, z)) return 'Speedway Road'; if (inNorth(x, z)) return trackNearest(x, z).d < TRACK.half + 1 ? 'Speedway track' : 'Speedway';
  if (inPark(x, z)) return 'Big Park'; if (inHill(x, z)) return Math.abs(x - HILL.road) < 8 ? 'Tunnel, ' + AVENUES[ROADS.indexOf(HILL.road)] : 'Tunnel Hill';
  if (isWater(x, z)) return 'River'; { const b = blvdAt(x, z); if (b && b.d < BH + .5 && y > -1) return b.b.name; }
  if (inRes(x, z) && !onThrough(x, z)) { const s = resStreet(x, z); return s.d < STREET_HALF + 1 ? s.name : inBox(RES, x, z) ? 'Pinewood' : 'Hillcrest'; }
  const i = Math.round((x + SIZE) / 80), j = Math.round((z + SIZE) / 80), onA = Math.abs(x - ROADS[i]) < 9 && i >= 0 && i < ROADS.length, onS = Math.abs(z - ROADS[j]) < 9 && j >= 0 && j < ROADS.length;
  return onA && onS ? AVENUES[i] + ' & ' + STREETS[j] : onA ? AVENUES[i] : onS ? STREETS[j] : '';
}
// 0 green, 1 amber, 2 red. Each crossing runs a 16 second cycle, started at its own moment
export function light(x, z, ax, t) { const i = Math.round(x / 80), j = Math.round(z / 80), c = (t + ((i * 5 + j * 3) % 16 + 16) % 16) % 16; return ax === 'ns' ? (c < 6 ? 0 : c < 8 ? 1 : 2) : (c < 8 ? 2 : c < 14 ? 0 : 1); }
// low walls along the river banks and both sides of every bridge
const rail = (x, z, w, d) => solid(x, z, w, d, 1.0, 0, 'rail');
// bridges: every stretch of road over the river gets a deck and low walls along both sides (with gaps where roads cross)
export const bridges = [];
for (const r of ROADS) for (const ax of ['ew', 'ns']) { if (ax === 'ew' && r === BROKEN) continue; let a = null;
  const wet = t => { for (const o of [-8, 0, 8]) { const x = ax === 'ew' ? t : r + o, z = ax === 'ew' ? r + o : t, q = riverAt(x, z); if (q && q.d < RH && Math.abs(z) <= SIZE + 8) return true; } return false; };
  const lo = ax === 'ew' ? 80 : -SIZE - 8, hi = ax === 'ew' ? 330 : SIZE + 8;
  for (let t = lo; t <= hi + 1; t += 1) { const w = t <= hi && wet(t); if (w && a == null) a = t; if (!w && a != null) { bridges.push({ ax, r, a: a - 1, b: t }); a = null; } } }
for (const br of bridges) { let a = null; for (let t = br.a; t <= br.b + .5; t += .5) { const free = Math.abs(t - Math.round(t / 80) * 80) > 9 && t <= br.b; if (free && a == null) a = t; if ((!free || t > br.b) && a != null) { if (t - a > 2) for (const s of [-1, 1]) br.ax === 'ew' ? rail((a + t) / 2, br.r + s * 8.2, t - a, .4) : rail(br.r + s * 8.2, (a + t) / 2, .4, t - a); a = null; } } }
for (const s of [-1, 1]) rail(brokenSpan[0] - .2, BROKEN + s * 6.1, .4, 3.8);
for (const f of fountains) solid(f.x, f.z, 10, 10, .9, 0, 'wall');
for (const c of sites) solid(c.x + 18, c.z - 18, 2, 2, 60, 0, 'wall');
for (const h of houses) solid(h.x, h.z, Math.min(h.w, h.d) * .95, Math.min(h.w, h.d) * .95, h.y + h.h + 2.5, 0, 'house');
for (const p of parked) { const s = Math.abs(Math.cos(p.r)) > .5; solid(p.x, p.z, s ? 2.1 : 4.5, s ? 4.5 : 2.1, 1.15 + (p.y || 0), 0, 'car'); }
// the elevated railway: pillars in the middle of the road and a deck you can land on
for (const p of railPillars) solid(p[0], p[1], 1.3, 1.3, RAIL.h - 1, -8, 'wall');
for (const [x, z, w, d] of [[0, -RAIL.a, 2 * RAIL.a - 20, 5], [0, RAIL.a, 2 * RAIL.a - 20, 5], [-RAIL.a, 0, 5, 2 * RAIL.a - 20], [RAIL.a, 0, 5, 2 * RAIL.a - 20]]) solid(x, z, w, d, RAIL.h, RAIL.h - 1, 'deck');
for (const s of [-1, 1]) { solid(s * (EDGE + 20), 0, 40, 2 * SIZE + 200, 400, 0, undefined, { edge: 1 }); solid(s * (SIZE + 100 + 8) / 2, -(EDGE + 20), SIZE + 92, 40, 400, 0, undefined, { edge: 1 }); }
solid(0, EDGE + 20, 2 * SIZE + 200, 40, 400, 0, undefined, { edge: 1 });
// underground tunnel walls: the open ramps have a low wall on top; the covered part is walled up to its roof
// the open ramps have a low wall along each side; inside the tunnel the car is kept between the walls by physics.js
for (const s of [-1, 1]) for (const [x, z] of [[UNDER.x, -472 + UNDER.ramp / 2], [UNDER.xEnd, 472 - UNDER.ramp / 2]]) solid(x + s * (UNDER.half + .2), z, .4, UNDER.ramp, KERB + 1, -9, 'wall');
// Speedway: outer walls, the track's outer barrier (gap where the gate road joins), and grandstands
{ const N = NORTH; solid(N.x0 - .5, (N.z0 + N.z1) / 2, 1, N.z1 - N.z0, 3, 0, 'wall'); solid(N.x1 + .5, (N.z0 + N.z1) / 2, 1, N.z1 - N.z0, 3, 0, 'wall'); solid(0, N.z0 - .5, N.x1 - N.x0 + 2, 1, 3, 0, 'wall');
  const T = TRACK, cz = (T.zS + T.zN) / 2, B = T.half + 4;
  for (const s of [-1, 1]) { solid(s * 130, T.zS + B, 240, .8, 1, 0, 'wall'); solid(0, T.zN - B, T.xb - T.xa, .8, 1, 0, 'wall'); }
  for (const ax of [T.xa, T.xb]) for (let a = -90; a <= 90; a += 1.2) { const r = a * Math.PI / 180, sg = ax > 0 ? 1 : -1; solid(ax + sg * Math.cos(r) * (T.R + B), cz + Math.sin(r) * (T.R + B), 1.2, 1.2, 1, 0, 'wall'); }
  for (const s of [-1, 1]) solid(s * 125, T.zS + B + 18, 190, 24, 7, 0, 'wall'); }
const CELL = 20, grid = new Map(), key = (a, b) => a * 1000 + b;
function put(o, x0, x1, z0, z1, f) { for (let a = Math.floor(x0 / CELL); a <= Math.floor(x1 / CELL); a++) for (let b = Math.floor(z0 / CELL); b <= Math.floor(z1 / CELL); b++) { const k = key(a, b); if (!grid.has(k)) grid.set(k, { s: [], r: [] }); grid.get(k)[f].push(o); } }
for (const s of solids) put(s, s.x0, s.x1, s.z0, s.z1, 's');
for (const r of ramps) { const a = rampPoint(r, -r.w / 2, 0), b = rampPoint(r, r.w / 2, r.len); r.x0 = Math.min(a.x, b.x); r.x1 = Math.max(a.x, b.x); r.z0 = Math.min(a.z, b.z); r.z1 = Math.max(a.z, b.z); put(r, r.x0, r.x1, r.z0, r.z1, 'r'); }
const EMPTY = { s: [], r: [] };
export const near = (x, z) => grid.get(key(Math.floor(x / CELL), Math.floor(z / CELL))) || EMPTY;

const G = { h: 0, nx: 0, ny: 1, nz: 0, kind: 'road' };
// Highest surface at (x,z) that is not above y. Returns a shared object.
export function ground(x, z, y) {
  G.nx = G.nz = 0; G.ny = 1; G.kind = 'road'; G.h = 0;
  { const t = tunnelAt(x, z); if (t && t.d < UNDER.half && t.s > 0 && t.s < TLEN && (t.s < UNDER.ramp || t.s > TLEN - UNDER.ramp || y < -1)) { const f = underFloor(t.s), g = (underFloor(t.s + .5) - underFloor(t.s - .5)), l = Math.hypot(1, g); G.h = f; G.nx = -t.p[2] * g / l; G.ny = 1 / l; G.nz = -t.p[3] * g / l; G.kind = 'road'; return G; } }
  const ax = Math.abs(x) % 80, az = Math.abs(z) % 80, kx = Math.min(ax, 80 - ax) - ROAD_HALF, kz = Math.min(az, 80 - az) - ROAD_HALF, k = Math.min(kx, kz);
  if (k > 0 || Math.max(Math.abs(x), Math.abs(z)) > SIZE + 8) { G.h = KERB * Math.min(1, Math.max(k, 0) / .3); G.kind = 'pave'; }
  if (z < -SIZE - 8 && (inGate(x, z) || inNorth(x, z))) { G.h = 0; G.kind = inGate(x, z) ? 'road' : 'track'; }
  if (onBlvd(x, z) && y > -1) { G.h = BLV_Y; G.kind = 'road'; }
  if (inRes(x, z)) { const e = .6, hh = resHeight(x, z), gx = (resHeight(x + e, z) - resHeight(x - e, z)) / (2 * e), gz = (resHeight(x, z + e) - resHeight(x, z - e)) / (2 * e), l = Math.hypot(gx, 1, gz); G.h = hh; G.nx = -gx / l; G.ny = 1 / l; G.nz = -gz / l; G.kind = onThrough(x, z) || resStreet(x, z).d < STREET_HALF + .2 ? 'road' : 'grass'; }
  if (inPark(x, z)) { G.h = KERB; G.kind = 'grass'; if (((x - LAKE.x) / LAKE.rx) ** 2 + ((z - LAKE.z) / LAKE.rz) ** 2 < 1) { G.h = -7; G.kind = 'water'; } }
  else if (inHill(x, z)) { const hh = hillHeight(x, z); G.h = Math.abs(x - HILL.road) < 8 ? 0 : -1; G.kind = 'road';
    if (hh <= y || G.h < 0) { const e = .5, gx = (hillHeight(x + e, z) - hillHeight(x - e, z)) / (2 * e), gz = (hillHeight(x, z + e) - hillHeight(x, z - e)) / (2 * e), l = Math.hypot(gx, 1, gz); G.h = hh; G.nx = -gx / l; G.ny = 1 / l; G.nz = -gz / l; G.kind = 'grass'; } }
  if (isWater(x, z)) { G.h = -7; G.kind = 'water'; }
  const n = near(x, z);
  for (const s of n.s) if (s.h > G.h && s.h <= y && x > s.x0 && x < s.x1 && z > s.z0 && z < s.z1) { G.h = s.h; G.kind = 'roof'; }
  for (const r of n.r) if (x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1) {
    const a = r.dir * Math.PI / 2, fx = Math.round(Math.sin(a)), fz = Math.round(Math.cos(a)), t = ((x - r.x) * fx + (z - r.z) * fz) / r.len;
    const h = r.base + r.h * Math.pow(Math.max(t, 0), r.pow);
    if (h > G.h && h <= y) { const s = r.pow * r.h / r.len * Math.pow(Math.max(t, 0), r.pow - 1), l = Math.hypot(1, s); G.h = h; G.nx = -fx * s / l; G.nz = -fz * s / l; G.ny = 1 / l; G.kind = 'ramp'; G.ramp = r; }
  }
  return G;
}
