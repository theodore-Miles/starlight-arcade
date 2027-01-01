import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import * as L from './layout.js';
import * as WP from './warp.js';
THREE.Material.prototype.onBeforeCompile = function (s) { if (!this.isShaderMaterial) WP.inject(s, THREE.ShaderChunk); }; // bend the world when drawing it
import { Car, WHEELS, CONFIG } from './physics.js';
import { makeMaterials, buildCity, buildProps } from './city.js';
import * as A from './audio.js';
import { CARS } from './cars-data.js';
import { makeCarBuilder } from './cars.js';
import { buildGlass } from './glass.js';
import { startNet } from './net.js';

const $ = id => document.getElementById(id), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), V3 = THREE.Vector3;
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches, touch = matchMedia('(pointer:coarse)').matches;
const usd = n => '$' + Math.round(n).toLocaleString('en-US');

// ---------- saved progress
const PAINTS = [['Carmine', 0xa30d12, 0], ['Deep blue', 0x0b2f78, 2000], ['Sunburst', 0xe07a08, 4000], ['Racing green', 0x0c4526, 6000], ['Pearl white', 0xe4e4de, 9000], ['Liquid gold', 0xb98520, 25000]];
const UPS = { engine: ['Engine', 'More power and top speed', [3000, 8000, 20000]], nitro: ['Nitro tank', 'Boost lasts longer', [2500, 7000, 16000]], grip: ['Tyres', 'Hold tighter corners', [2000, 6000, 14000]] };
let save = { money: 0, earned: 0, best: 0, up: { engine: 0, nitro: 0, grip: 0 }, paint: 0, owned: [0], car: 'gt', cars: ['gt'], manual: false, job: 0, muted: false };
const merge = d => { if (d && typeof d.money === 'number') save = { ...save, ...d, up: { ...save.up, ...d.up } }; };
try { merge(JSON.parse(localStorage.getItem('rampcity1') || 'null')); } catch { }
const hot = window.claude?.hot; merge(hot?.data); hot?.snapshot?.(() => save);
const store = () => { try { localStorage.setItem('rampcity1', JSON.stringify(save)); } catch { } };

// ---------- renderer
const renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: false, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = .8;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, 1, .3, 1600);
scene.fog = new THREE.FogExp2(0xc9b9a4, .00155);
const SUN = new V3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - 41), THREE.MathUtils.degToRad(207));
const sky = new Sky(); sky.scale.setScalar(1400); sky.material.fog = false; { const u = sky.material.uniforms; u.turbidity.value = 5; u.rayleigh.value = 1.05; u.mieCoefficient.value = .004; u.mieDirectionalG.value = .8; u.sunPosition.value.copy(SUN); u.cloudCoverage.value = .42; u.cloudDensity.value = .45; } scene.add(sky);
const sun = new THREE.DirectionalLight(0xffe2b8, 6.4); sun.castShadow = true; sun.shadow.mapSize.setScalar(touch ? 1536 : 3072); sun.shadow.bias = -.0004; sun.shadow.normalBias = .06; { const c = sun.shadow.camera; c.left = c.bottom = -85; c.right = c.top = 85; c.near = 10; c.far = 420; } scene.add(sun, sun.target);

const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: touch ? 2 : 4 }));
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), .16, .5, 2.6); bloom.enabled = !touch; composer.addPass(bloom); composer.addPass(new OutputPass());
const lens = new ShaderPass({ uniforms: { tDiffuse: { value: null }, blur: { value: 0 }, t: { value: 0 } }, vertexShader: 'varying vec2 v; void main(){v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `uniform sampler2D tDiffuse; uniform float blur,t; varying vec2 v;
  void main(){ vec2 d=v-vec2(.5,.46); float r=dot(d,d), k=smoothstep(.05,.45,r)*blur; vec3 c=vec3(0.); for(int i=0;i<7;i++) c+=texture2D(tDiffuse, v-d*k*float(i)/7.).rgb; c/=7.;
  c=mix(vec3(dot(c,vec3(.299,.587,.114))),c,1.08); c*=vec3(1.03,1.,.955); c*=1.-.5*r; c+=(fract(sin(dot(v+t,vec2(12.9898,78.233)))*43758.5453)-.5)*.022; gl_FragColor=vec4(c,1.);} ` }); composer.addPass(lens);
let quality = touch ? .9 : Math.min(devicePixelRatio || 1, 1.5);
function resize() { const w = innerWidth, h = innerHeight; renderer.setPixelRatio(quality); renderer.setSize(w, h, false); composer.setPixelRatio(quality); composer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); }
addEventListener('resize', resize);

// ---------- loading
const TEX = ['asphalt_c', 'asphalt_n', 'asphalt_o', 'pave_c', 'pave_n', 'conc_c', 'conc_n', 'grass_c', 'grass_n', 'shop_c', 'shop_n', 'shop_o', 'ramp_c', 'ramp_n', 'hazard_c', 'paint_a', 'boards', 'bark_c', 'bark_n', 'leaf_ash', 'leaf_oak', 'water_n', ...['brick', 'glass', 'stone', 'ribbon', 'grid'].flatMap(k => [k + '_c', k + '_n', k + '_o'])];
const tex = {}; let done = 0; const total = TEX.length + 3, tick = v => { done++; $('bar').style.width = done / total * 100 + '%'; return v; };
const tl = new THREE.TextureLoader(), gl = new GLTFLoader();
// models are kept as JSON (glTF description plus base64 geometry); rebuild the binary glTF in memory
function toGLB({ gltf, bin }) {
  const raw = atob(bin), text = new TextEncoder().encode(JSON.stringify(gltf)), jl = Math.ceil(text.length / 4) * 4, bl = Math.ceil(raw.length / 4) * 4;
  const out = new Uint8Array(28 + jl + bl), v = new DataView(out.buffer); [0x46546C67, 2, out.length, jl, 0x4E4F534A].forEach((n, i) => v.setUint32(i * 4, n, true));
  out.fill(32, 20, 20 + jl); out.set(text, 20); v.setUint32(20 + jl, bl, true); v.setUint32(24 + jl, 0x004E4942, true); for (let i = 0; i < raw.length; i++) out[28 + jl + i] = raw.charCodeAt(i); return out.buffer;
}
const glb = u => fetch(u).then(r => { if (!r.ok) throw Error(u); return r.json(); }).then(b => gl.parseAsync(toGLB(b), '')).then(tick);
async function load() {
  const [carG, lowG, treeD] = await Promise.all([glb('car.json'), glb('traffic.json'), fetch('trees.json').then(r => r.json()).then(tick), ...TEX.map(n => tl.loadAsync('tex/' + n + '.webp').then(t => { tex[n] = t; tick(); }))]);
  return { carG, lowG, treeD };
}

// ---------- the player's car
if (!CARS[save.car] || !save.cars.includes(save.car)) save.car = 'gt';
const car = new Car(); car.up = save.up; car.manual = save.manual; car.use(save.car); const carObj = new THREE.Group(); let net = null, curModel, flyAmt = 0, wheels = [], paintMat, brakeMat, carEnv, modelOf, glass;
const phys = (o) => new THREE.MeshPhysicalMaterial(o), std = o => new THREE.MeshStandardMaterial(o);
function carMaterials() {
  paintMat = phys({ color: PAINTS[save.paint][1], roughness: .34, metalness: .55, clearcoat: 1, clearcoatRoughness: .03, side: 2 }); brakeMat = std({ color: 0x5a0505, emissive: 0xff1408, emissiveIntensity: .5, roughness: .2 });
  const dark = std({ color: 0x0b0b0c, roughness: .55, metalness: .2, side: 2 });
  return { paint: paintMat, 'Paint 1 Carmine': paintMat, 'Paint 2 Carmine': phys({ color: 0x101113, roughness: .3, metalness: .5, clearcoat: 1, clearcoatRoughness: .08, side: 2 }), Glass: phys({ color: 0x0a0e10, roughness: .03, metalness: 0, transparent: true, opacity: .62, side: 2, specularIntensity: 1 }), Trim: dark, Mechanical: std({ color: 0x17181a, roughness: .5, metalness: .8 }),
    'Interior 1': std({ color: 0x1a1a1b, roughness: .85 }), 'Interior 3 Carmine': std({ color: 0x5a1113, roughness: .7, side: 2 }), Mirror: std({ color: 0xffffff, roughness: .02, metalness: 1 }), Brakelight: brakeMat, Signallight: std({ color: 0xa04a08, emissive: 0xff6a00, emissiveIntensity: .2 }), Headlight: std({ color: 0xffffff, emissive: 0xfff2d8, emissiveIntensity: 2.2 }),
    Rim1: std({ color: 0xb9bcc0, roughness: .22, metalness: 1 }), Rim2: std({ color: 0x1a1b1d, roughness: .35, metalness: .9 }), Disc: std({ color: 0x8a8a8a, roughness: .35, metalness: 1, side: 2 }), Tireside: std({ color: 0x131313, roughness: .82 }), Tiretread: std({ color: 0x0e0e0e, roughness: .95 }), dark };
}
function buildCar(g) {
  const M = carMaterials(), body = [], wheel = []; g.scene.updateMatrixWorld(true);
  g.scene.traverse(m => { if (!m.isMesh) return; let p = m, w = 0; while (p) { if (/^Wheel/.test(p.name)) w = 1; p = p.parent; } (w ? wheel : body).push([plain(m.geometry).applyMatrix4(m.matrixWorld), M[m.material.name] || M.dark]); });
  modelOf = makeCarBuilder(M, body, wheel); scene.add(carObj); setCar(save.car);
}
function setCar(id) { // swap the model and the handling, keeping the car where it stands
  const lift = CARS[id].ride - car.spec.ride; car.p[1] += lift; car.use(id); const m = curModel = modelOf(id); carObj.clear(); document.body.classList.toggle('canfly', !!CARS[id].fly); carObj.add(m.root); noWarp(m.root); wheels = m.wheels; blob.scale.set(CARS[id].half / .95, 1, (CARS[id].zf - CARS[id].zr) / 4.3);
  if (carEnv) m.root.traverse(q => { if (q.isMesh) { q.material.envMap = carEnv; q.material.envMapIntensity = 1; } });
}
// soft contact shadow under any car
const blobTex = (() => { const c = document.createElement('canvas'); c.width = 64; c.height = 128; const x = c.getContext('2d'); x.filter = 'blur(9px)'; x.fillStyle = '#000'; x.fillRect(14, 14, 36, 100); return new THREE.CanvasTexture(c); })();
const blobMat = new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false, opacity: .8, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), blobGeo = new THREE.PlaneGeometry(3.1, 6.3).rotateX(-Math.PI / 2), blob = new THREE.Mesh(blobGeo, blobMat.clone()); scene.add(blob);

// ---------- traffic
const traffic = []; let tSets = []; const R0 = 7;
function pathAt(h, s) { // anticlockwise square loop with round corners: +z on the east side
  const side = 2 * (h - R0), arc = Math.PI / 2 * R0, seg = side + arc; s = ((s % (4 * seg)) + 4 * seg) % (4 * seg); const k = Math.floor(s / seg); s -= k * seg; let x, z, a;
  if (s < side) { x = h; z = -h + R0 + s; a = 0; } else { const t = (s - side) / R0; x = h - R0 + Math.cos(t) * R0; z = h - R0 + Math.sin(t) * R0; a = -t; }
  for (let i = 0; i < k; i++) { const q = x; x = -z; z = q; a -= Math.PI / 2; } return [x, z, a, 4 * seg];
}
// the model files store small whole numbers; turn them into ordinary decimals before moving vertices
function plain(g) { const o = new THREE.BufferGeometry(); for (const n of ['position', 'normal']) { const a = g.attributes[n], f = new Float32Array(a.count * 3); for (let i = 0; i < a.count; i++) f.set([a.getX(i), a.getY(i), a.getZ(i)], i * 3); o.setAttribute(n, new THREE.BufferAttribute(f, 3)); } o.setIndex(g.index.clone()); return o; }
function buildTraffic(g) {
  const cols = [0xd8d8d6, 0x0c0d0f, 0x5d6166, 0x8f1114, 0x17345f, 0xe0a010, 0xf0f0ee, 0x2b2f2c, 0xe0a010], total = 46; const list = [];
  for (const [h, n] of [[77.2, 7], [82.8, 7], [237.2, 13], [242.8, 13], [397.2, 18], [402.8, 18], [557.2, 20], [562.8, 20]]) for (let i = 0; i < n; i++) list.push({ h, dir: h % 80 > 40 || h === 77.2 ? 1 : -1, s: i / n * 8 * h + Math.random() * 14, v: 9 + Math.random() * 5, van: i % 4 === 1 });
  list.forEach((t, i) => { t.dir = t.h % 80 > 40 ? 1 : -1; t.col = new THREE.Color(t.van ? [0xeeeeea, 0xe8e8e4, 0x31506e][i % 3] : cols[i % cols.length]); t.p = [0, 0]; t.yaw = 0; t.y = 0; t.cur = t.v; traffic.push(t); });
  L.parked.forEach((p, i) => traffic.push({ parked: 1, p: [p.x, p.z], yaw: p.r, home: [p.x, p.z, p.r, p.y || 0], y: p.y || 0, van: i % 5 === 2, col: new THREE.Color(cols[(i * 5 + 2) % cols.length]) }));
  g.scene.updateMatrixWorld(true); const groups = {}; g.scene.traverse(m => { if (!m.isMesh) return; const q = plain(m.geometry).applyMatrix4(m.matrixWorld); let p = m, w = 0; while (p) { if (/^Wheel/.test(p.name)) w = 1; p = p.parent; } (groups[(w ? 'W' : 'B') + m.material.name] ||= []).push(q); });
  const mats = { Paint: phys({ roughness: .35, metalness: .35, clearcoat: 1, clearcoatRoughness: .06, side: 2 }), Glass: std({ color: 0x0b0f12, roughness: .05, metalness: .3, side: 2 }), Dark: std({ color: 0x0c0c0d, roughness: .6, side: 2 }), Red: std({ color: 0x700806, emissive: 0xff1206, emissiveIntensity: .7 }), White: std({ color: 0xffffff, emissive: 0xfff0d0, emissiveIntensity: 1 }), Rim: std({ color: 0x9a9da0, roughness: .3, metalness: 1 }) };
  const which = n => /Paint 1/.test(n) ? 'Paint' : /Glass/.test(n) ? 'Glass' : /Brake|Signal/.test(n) ? 'Red' : /Headl/.test(n) ? 'White' : /Rim/.test(n) ? 'Rim' : 'Dark';
  const cars = traffic.filter(t => !t.van), vans = traffic.filter(t => t.van), add = (geo, mat, l, kind) => { const im = new THREE.InstancedMesh(geo, mat, l.length * (kind === 'wheel' ? 4 : 1)); im.castShadow = kind !== 'blob'; im.receiveShadow = true; im.frustumCulled = false; if (mat === mats.Paint) l.forEach((t, i) => im.setColorAt(i, t.col)); scene.add(im); tSets.push({ im, l, kind }); };
  for (const k in groups) for (const q of groups[k]) add(q, mats[which(k.slice(1))], cars, k[0] === 'W' ? 'wheel' : 'body');
  // delivery vans: a bevelled side profile with glass, lights and trim
  const prof = (pts, w, bev) => { const s = new THREE.Shape(pts.map(p => new THREE.Vector2(...p))); const q = new THREE.ExtrudeGeometry(s, { depth: w - bev * 2, bevelSize: bev, bevelThickness: bev, bevelSegments: 3, curveSegments: 4 }); q.translate(0, 0, -w / 2 + bev); q.rotateY(-Math.PI / 2); return q; };
  add(prof([[-2.5, .42], [2.45, .42], [2.55, .62], [2.5, 1.12], [1.75, 1.32], [1.15, 2.2], [.8, 2.36], [-2.4, 2.36], [-2.55, 2.2]], 2.0, .09), mats.Paint, vans, 'body');
  add(prof([[1.72, 1.36], [1.2, 2.14], [.35, 2.14], [.35, 1.36]], 2.03, .02), mats.Glass, vans, 'body'); add(new THREE.PlaneGeometry(1.72, .98).rotateX(-.98 + Math.PI * .0).rotateY(0).translate(0, 1.79, 1.6), mats.Glass, vans, 'body');
  add(prof([[-2.66, .36], [2.66, .36], [2.66, .6], [-2.66, .6]], 2.04, .04), mats.Dark, vans, 'body');
  const pair = (w, h, x, y, z) => { const a = new THREE.BoxGeometry(w, h, .08).translate(x, y, z), b = new THREE.BoxGeometry(w, h, .08).translate(-x, y, z), o = new THREE.BufferGeometry(); for (const n of ['position', 'normal', 'uv']) o.setAttribute(n, new THREE.Float32BufferAttribute([...a.attributes[n].array, ...b.attributes[n].array], a.attributes[n].itemSize)); o.setIndex([...a.index.array, ...[...b.index.array].map(i => i + a.attributes.position.count)]); return o; };
  add(pair(.42, .22, .7, .93, 2.58), mats.White, vans, 'body'); add(pair(.16, .5, .88, 1.2, -2.62), mats.Red, vans, 'body');
  for (const k in groups) if (k[0] === 'W') for (const q of groups[k]) add(q, mats[which(k.slice(1))], vans, 'wheel');
  add(blobGeo, blobMat, traffic, 'blob');
}
const tm = new THREE.Matrix4(), tq = new THREE.Quaternion(), tp = new V3(), ts = new V3(1, 1, 1), te = new THREE.Euler(), tm2 = new THREE.Matrix4();
function updateTraffic(dt) {
  for (const t of traffic) {
    if (t.loose) { // knocked off its lane by the player
      t.loose += dt; t.p[0] += t.vx * dt; t.p[1] += t.vz * dt; t.yaw += t.w * dt; const f = Math.exp(-dt * 1.5); t.vx *= f; t.vz *= f; t.w *= f;
      for (const s of L.near(t.p[0], t.p[1]).s) if (s.k !== 'car' && !s.y0 && t.p[0] > s.x0 - 1 && t.p[0] < s.x1 + 1 && t.p[1] > s.z0 - 1 && t.p[1] < s.z1 + 1) { t.p[0] -= t.vx * dt * 1.6; t.p[1] -= t.vz * dt * 1.6; t.vx *= -.3; t.vz *= -.3; }
      t.y = L.ground(t.p[0], t.p[1], 1).h; if (t.loose > 6 && Math.hypot(t.p[0] - car.p[0], t.p[1] - car.p[2]) > 70) { t.loose = 0; if (t.parked) { [t.p[0], t.p[1], t.yaw] = t.home; t.y = t.home[3]; } else t.cur = 0; }
    } else if (!t.parked) {
      const fx = Math.sin(t.yaw), fz = Math.cos(t.yaw); let go = t.v;
      const ahead = (x, z, d) => { const dx = x - t.p[0], dz = z - t.p[1], a = dx * fx + dz * fz, s = Math.abs(dx * fz - dz * fx); return a > 0 && a < d && s < 1.9; };
      // stop at red lights (and amber ones, unless already too close to stop)
      if (Math.abs(fx) > .97 || Math.abs(fz) > .97) { const ns = Math.abs(fz) > .97, along = ns ? t.p[1] : t.p[0], sg = Math.sign(ns ? fz : fx), rc = sg > 0 ? Math.ceil((along + 10.5) / 80) * 80 : Math.floor((along - 10.5) / 80) * 80, d = (rc - along) * sg - 11, other = Math.round((ns ? t.p[0] : t.p[1]) / 80) * 80;
        if (Math.abs(rc) <= L.SIZE && d < 18) { const st = L.light(ns ? other : rc, ns ? rc : other, ns ? 'ns' : 'ew', clock); if (st === 2 || (st === 1 && d > 2.5)) go = Math.min(go, Math.max(0, (d - .3) * 1.3)); } }
      if (car.p[1] < 2 && ahead(car.p[0], car.p[2], 13)) go = 0; for (const o of traffic) if (o !== t && !o.parked && (o.h === t.h || o.loose) && ahead(o.p[0], o.p[1], 9)) go = 0;
      t.cur += clamp(go - t.cur, -14 * dt, 4 * dt); t.s += t.cur * dt * t.dir; const [x, z, a] = pathAt(t.h, t.s); t.p[0] = x; t.p[1] = z; t.yaw = t.dir > 0 ? a : a + Math.PI; t.y = 0;
    }
  }
}
function drawTraffic() {
  for (const { im, l: all, kind } of tSets) { const l = all.filter(t => Math.hypot(t.p[0] - car.p[0], t.p[1] - car.p[2]) < 260); im.count = l.length * (kind === 'wheel' ? 4 : 1); if (im.instanceColor) im.instanceColor.needsUpdate = true; l.forEach((t, i) => { if (im.instanceColor) im.setColorAt(i, t.col); tp.set(t.p[0], t.y + (kind === 'blob' ? .02 : 0), t.p[1]); tq.setFromEuler(te.set(0, t.yaw, 0)); tm.compose(tp, tq, ts); if (kind !== 'wheel') { im.setMatrixAt(i, tm); return; } WHEELS.forEach(([x, z], k) => { tm2.makeRotationFromEuler(te.set((t.s || 0) * t.dir / .38 || 0, 0, 0)); if (x < 0) tm2.multiply(new THREE.Matrix4().makeRotationY(Math.PI)); tm2.setPosition(x * (t.van ? 1.0 : 1.06), .38, z * (t.van ? 1.15 : 1)); im.setMatrixAt(i * 4 + k, tm2.premultiply(tm)); }); }); im.instanceMatrix.needsUpdate = true; }
}
function hitTraffic() {
  for (const t of traffic) {
    const dx = t.p[0] - car.p[0], dz = t.p[1] - car.p[2], D = Math.hypot(dx, dz); if (D > 7 || car.p[1] > t.y + 1.9) { if (D > 14) t.near = 0; continue; }
    const fx = Math.sin(t.yaw), fz = Math.cos(t.yaw); let best = 0, n, rr, off, gap = 9;
    for (const a of [car.spec.zr + .65, 0, car.spec.zf - .8]) for (const b of [-1.5, 0, 1.5]) { const ox = car.F[0] * a, oz = car.F[2] * a, ex = car.p[0] + ox - t.p[0] - fx * b, ez = car.p[2] + oz - t.p[1] - fz * b, d = Math.hypot(ex, ez) || .01; gap = Math.min(gap, d - 2); if (2 - d > best) { best = 2 - d; n = [ex / d, 0, ez / d]; rr = [ox - n[0], 0, oz - n[2]]; off = [fx * b, fz * b]; } }
    const s = Math.hypot(car.v[0], car.v[2]);
    if (best > 0) { const tv = t.loose ? [t.vx, t.vz] : t.parked ? [0, 0] : [fx * t.cur, fz * t.cur], vp = car.velAt(rr), vn = (vp[0] - tv[0]) * n[0] + (vp[2] - tv[1]) * n[2]; car.p[0] += n[0] * best * .6; car.p[2] += n[2] * best * .6; t.p[0] -= n[0] * best * .4; t.p[1] -= n[2] * best * .4;
      if (vn < 0) { const ms = car.spec.mass, j = -vn * 1.24 / (1 + ms); car.impulse(rr, [n[0] * j, 0, n[2] * j]); t.vx = tv[0] - n[0] * j * ms * 1.1; t.vz = tv[1] - n[2] * j * ms * 1.1; t.w = clamp((off[1] * -n[0] - off[0] * -n[2]) * j * .25, -5, 5); t.loose = .01; t.near = 1; if (-vn > 3) bump(-vn * .8 / Math.sqrt(ms), [car.p[0] + rr[0], car.p[1], car.p[2] + rr[2]]); } }
    else if (!t.near && gap < 1.1 && s > 17 && car.contact && !t.parked) { t.near = 1; award('Near miss', 75); A.play('near'); tally.near++; }
  }
}

// ---------- particles and skid marks
const PN = 420, pt = { i: 0, pos: new Float32Array(PN * 3), dat: new Float32Array(PN * 4), col: new Float32Array(PN * 3), v: [], life: new Float32Array(PN), max: new Float32Array(PN), g: new Float32Array(PN), grow: new Float32Array(PN), a: new Float32Array(PN) }; for (let i = 0; i < PN; i++) pt.v.push([0, 0, 0]);
const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pt.pos, 3)); pg.setAttribute('dat', new THREE.BufferAttribute(pt.dat, 4)); pg.setAttribute('color', new THREE.BufferAttribute(pt.col, 3));
const pm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { h: { value: 800 } }, vertexShader: WP.GLSL + 'attribute vec4 dat; attribute vec3 color; uniform float h; varying vec4 d; varying vec3 c; void main(){ d=dat; c=color; vec4 wq=modelMatrix*vec4(position,1.); wq.xz+=warpD(wq.xz); vec4 p=viewMatrix*wq; gl_Position=projectionMatrix*p; gl_PointSize=min(dat.x*h/max(-p.z,.5),400.); }', fragmentShader: 'varying vec4 d; varying vec3 c; void main(){ vec2 q=gl_PointCoord-.5; float r=length(q)*2.; float puff=smoothstep(1.,.1,r)*(.75+.25*sin(q.x*13.+d.z)*sin(q.y*11.+d.z*1.7)); float a=d.w>.5? smoothstep(1.,.0,r): puff; if(a*d.y<.004) discard; gl_FragColor=vec4(c,a*d.y); }' });
const points = new THREE.Points(pg, pm); points.frustumCulled = false; scene.add(points);
function puff(x, y, z, v, size, life, col, alpha, grow = 1.5, grav = -.4, spark = 0) { const i = pt.i = (pt.i + 1) % PN; pt.pos.set([x, y, z], i * 3); pt.v[i] = v; pt.life[i] = pt.max[i] = life; pt.col.set(col, i * 3); pt.dat.set([size, alpha, Math.random() * 6, spark], i * 4); pt.grow[i] = grow; pt.g[i] = grav; pt.a[i] = alpha; }
function updateParticles(dt) { for (let i = 0; i < PN; i++) { if (pt.life[i] <= 0) { pt.dat[i * 4 + 1] = 0; continue; } pt.life[i] -= dt; const v = pt.v[i]; v[1] -= pt.g[i] * dt; for (let k = 0; k < 3; k++) pt.pos[i * 3 + k] += v[k] * dt; if (!pt.dat[i * 4 + 3]) { v[0] *= 1 - dt * 1.5; v[2] *= 1 - dt * 1.5; } pt.dat[i * 4] += pt.grow[i] * dt; pt.dat[i * 4 + 1] = pt.a[i] * Math.max(0, pt.life[i] / pt.max[i]); } for (const k of ['position', 'dat', 'color']) pg.attributes[k].needsUpdate = true; }
const sparks = (p, n, s = 6) => { for (let i = 0; i < n; i++) puff(p[0], p[1], p[2], [car.v[0] * .5 + (Math.random() - .5) * s, Math.random() * s * .7, car.v[2] * .5 + (Math.random() - .5) * s], .07, .3 + Math.random() * .4, [6, 3.2, .9], 1, 0, 11, 1); };
const SN = 700, skG = new THREE.BufferGeometry(), skP = new Float32Array(SN * 12), skI = []; for (let i = 0; i < SN; i++) skI.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3); skG.setAttribute('position', new THREE.BufferAttribute(skP, 3)); skG.setIndex(skI); const skids = new THREE.Mesh(skG, new THREE.MeshBasicMaterial({ color: 0x050505, transparent: true, opacity: .42, depthWrite: false, side: 2, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); skids.frustumCulled = false; scene.add(skids); let skN = 0; const skLast = [null, null, null, null];
function skid(k, on) { if (!on) { skLast[k] = null; return; } const r = car.toWorld([car.wheels[k][0], 0, car.wheels[k][1]]), x = car.p[0] + r[0], z = car.p[2] + r[2], y = L.ground(x, z, car.p[1] + r[1]).h + .02, w = .34 * car.spec.r, e = [x - car.R[0] * w, y, z - car.R[2] * w, x + car.R[0] * w, y, z + car.R[2] * w], l = skLast[k]; if (l && Math.hypot(l[0] - e[0], l[2] - e[2]) < .35) return; if (l && Math.abs(l[1] - y) < .4) { skP.set([...l, ...e], skN * 12); skN = (skN + 1) % SN; skG.attributes.position.needsUpdate = true; } skLast[k] = e; }

// ---------- cash
const cashList = L.cash.map(c => ({ ...c, off: 0 })); let cashMesh;
function buildCash() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 112; const x = c.getContext('2d'); x.fillStyle = '#b9cfae'; x.fillRect(0, 0, 256, 112); x.strokeStyle = '#2f5d3a'; x.lineWidth = 5; x.strokeRect(8, 8, 240, 96); x.lineWidth = 1; for (let i = 0; i < 40; i++) { x.beginPath(); x.ellipse(128, 56, 20 + i * 2.6, 12 + i * .95, 0, 0, 7); x.globalAlpha = .25; x.stroke(); } x.globalAlpha = 1; x.fillStyle = '#e9ead2'; x.beginPath(); x.ellipse(128, 56, 33, 38, 0, 0, 7); x.fill(); x.stroke(); x.fillStyle = '#2f5d3a'; x.font = 'bold 44px Georgia'; x.textAlign = 'center'; x.fillText('$', 128, 71); x.font = 'bold 22px Georgia'; for (const [a, b] of [[36, 34], [220, 34], [36, 96], [220, 96]]) x.fillText('100', a, b); x.fillStyle = '#e7c14b'; x.fillRect(168, 0, 18, 112);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const s = document.createElement('canvas'); s.width = 64; s.height = 32; const y = s.getContext('2d'); for (let i = 0; i < 32; i++) { y.fillStyle = `hsl(95 16% ${58 + Math.random() * 25}%)`; y.fillRect(0, i, 64, 1); } y.fillStyle = '#e7c14b'; y.fillRect(42, 0, 5, 32); const st = new THREE.CanvasTexture(s); st.colorSpace = THREE.SRGBColorSpace;
  const f = std({ map: t, roughness: .7, emissive: 0x4c7a3c, emissiveMap: t, emissiveIntensity: .25 }), e = std({ map: st, roughness: .8, emissive: 0x3a5a30, emissiveMap: st, emissiveIntensity: .25 }); cashMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1.25, .34, .55), [e, e, f, f, e, e], cashList.length); cashMesh.castShadow = true; cashMesh.frustumCulled = false; scene.add(cashMesh);
}
function updateCash(dt, t) {
  cashList.forEach((c, i) => { if (c.off > 0) c.off -= dt; const on = c.off <= 0; if (on && state === 'play') { const dx = c.x - car.p[0], dy = c.y - car.p[1], dz = c.z - car.p[2]; if (dx * dx + dz * dz < 6.5 && Math.abs(dy) < 2.3) { c.off = 35; tally.cash++; const cv = c.v * (car.spec.cash || 1); earn(cv); nitro = Math.min(1, nitro + .06); A.play('cash'); for (let k = 0; k < 9; k++) puff(c.x, c.y, c.z, [car.v[0] * .7 + (Math.random() - .5) * 5, 1 + Math.random() * 3, car.v[2] * .7 + (Math.random() - .5) * 5], .2, .8, [.42, .62, .34], .95, 0, 4, 1); pop(cv); } }
    tp.set(c.x, c.y + Math.sin(t * 2.4 + i) * .12, c.z); tq.setFromEuler(te.set(.5, t * 1.6 + i, 0)); ts.setScalar(on ? 1 : 0); tm.compose(tp, tq, ts); cashMesh.setMatrixAt(i, tm); }); ts.setScalar(1); cashMesh.instanceMatrix.needsUpdate = true;
}

// ---------- tricks, combos, jobs
let state = 'load', nitro = 1, shake = 0, hitStop = 0, flipT = 0, last = { money: -1 };
const combo = { pot: 0, n: 0, t: 0, names: [] }, jump = { on: 0 }, drift = { d: 0, t: 0 };
const tally = { cash: 0, near: 0 };
function earn(n) { save.money += n; save.earned += n; }
const popEl = $('pops'); function pop(v) { const e = document.createElement('i'); e.textContent = '+' + usd(v); e.style.left = 46 + Math.random() * 8 + '%'; popEl.append(e); setTimeout(() => e.remove(), 900); }
function award(name, v) { combo.n++; combo.pot += v; combo.t = 2.4; combo.names.push(name); if (combo.names.length > 5) combo.names.shift(); $('tname').textContent = name; $('tval').textContent = '+' + usd(v); const e = $('trick'); e.classList.remove('go'); void e.offsetWidth; e.classList.add('go'); }
const mult = () => 1 + Math.min(combo.n - 1, 10) * .5;
function bank() { if (!combo.n) return; const v = combo.pot * mult(); earn(v); nitro = Math.min(1, nitro + .15 + combo.n * .08); if (v >= 1000) net?.announce('banked a ' + usd(v) + ' combo'); if (v > save.best) { save.best = v; if (v > 800) toast('New best combo  ' + usd(v)); } if (v > 200) A.play('bank'); job('combo', v); combo.n = combo.pot = 0; combo.names = []; store(); }
function bust() { if (combo.n && combo.pot > 0) { toast('Crashed. Lost ' + usd(combo.pot * mult()), 1); A.play('fail'); } combo.n = combo.pot = 0; combo.names = []; }
let toastT; function toast(s, bad) { const e = $('toast'); e.textContent = s; e.className = bad ? 'on bad' : 'on'; clearTimeout(toastT); toastT = setTimeout(() => e.className = '', 2600); }
const JOBS = [['Stay in the air for 1.5 seconds', 'air', 1.5, 500], ['Grab 10 bundles of cash', 'cash', 10, 600, 1], ['Land a front flip or backflip', 'flip', 1, 1500], ['Drift for 60 metres', 'drift', 60, 1200], ['Do a full 360 spin', 'spin', 1, 1500], ['Take a mega ramp and stay up 3 seconds', 'air', 3, 2500], ['Get 3 near misses with traffic', 'near', 3, 1500, 1], ['Land a barrel roll', 'roll', 1, 2500], ['Jump from roof to roof', 'roof', 1, 4000], ['Reach 240 km/h', 'speed', 240, 2500], ['Bank a $5,000 combo', 'combo', 5000, 4000], ['Land a double flip', 'flip', 2, 5000], ['Smash 25 street objects', 'smash', 25, 3000, 1], ['Bank a $15,000 combo', 'combo', 15000, 10000]];
let jobN = 0; function job(kind, v) { const j = JOBS[save.job % JOBS.length]; if (j[1] !== kind) return; jobN = j[4] ? jobN + v : Math.max(jobN, v); if (jobN >= j[2]) { const pay = j[3] * (1 + Math.floor(save.job / JOBS.length)); earn(pay); save.job++; jobN = 0; toast('Job done  +' + usd(pay)); A.play('trick'); store(); } showJob(); }
function showJob() { const j = JOBS[save.job % JOBS.length]; $('job').textContent = j[0]; $('jobn').textContent = (j[4] ? `${Math.min(jobN, j[2])} / ${j[2]}   ` : '') + 'Pays ' + usd(j[3] * (1 + Math.floor(save.job / JOBS.length))); }
function bump(f, at) { if (f < 2.5) return; A.play('crash', clamp(f / 22, .15, 1)); sparks(at, clamp(f * 1.5, 4, 40), 5 + f * .3); shake = Math.max(shake, clamp(f * .035, 0, .9)); if (f > 12) { bust(); if (!calm) hitStop = .05; } }

// ---------- input
const keys = {}, fresh = {}; const MAP = { ArrowUp: 'gas', KeyW: 'gas', ArrowDown: 'brake', KeyS: 'brake', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', Space: 'drift', ShiftLeft: 'nitro', ShiftRight: 'nitro', KeyQ: 'rl', KeyE: 'rr' };
function shiftGear(d) { if (state !== 'play') return; if (!car.manual) setManual(true); const at = car.rpm, q = car.shift(d); if (!q) return; A.play('shift'); if (q === 2 && car.contact && clock - lastPerfect > 1) { lastPerfect = clock; for (let i = 0; i < 3; i++) car.v[i] += car.F[i] * 1.5; award('Perfect shift', 40); } }
function toggleFly() { if (state !== 'play') return; if (!car.spec.fly) { toast('Only the Aero Roadster can fly. Find it in the garage.'); return; } car.fly(!car.flying); A.play(car.flying ? 'fly' : 'land2'); if (car.flying) toast(touch ? 'Flying! Gas faster, Brake down, Drift up' : 'Flying! W faster, S down, Space up, F to land'); }
let lastPerfect = 0; function setManual(m) { save.manual = car.manual = m; toast(m ? (touch ? 'Manual gears' : 'Manual gears: X up, Z down') : 'Automatic gears'); $('bgear').textContent = $('gearmode').textContent = m ? 'Manual gears' : 'Auto gears'; document.body.classList.toggle('manual', m); store(); }
const press = k => { if (!keys[k]) { keys[k] = 1; fresh[k] = 1; } }, lift = k => { keys[k] = 0; };
addEventListener('keydown', e => { const k = MAP[e.code]; if (k) { if (state === 'play') { press(k); e.preventDefault(); } return; } if (e.repeat) return; if (e.code === 'KeyR' && state === 'play') respawn(); if (e.code === 'KeyF') toggleFly(); if (e.code === 'KeyH' && state === 'play') net?.honk(); if (e.code === 'Enter' && state === 'play') askRace(); if (e.code === 'KeyX') shiftGear(1); if (e.code === 'KeyZ') shiftGear(-1); if (e.code === 'KeyT' && state === 'play') setManual(!car.manual); if (e.code === 'KeyC') camMode = (camMode + 1) % 3; if (e.code === 'KeyK') mute(); if (e.code === 'KeyM') bigMap(state !== 'map'); if (e.code === 'KeyG' && (state === 'play' || state === 'shop')) shop(state === 'play'); if (e.code === 'Escape' || e.code === 'KeyP') { if (state === 'map') bigMap(false); else if (state === 'shop') shop(false); else pause(state === 'play'); } });
addEventListener('keyup', e => { const k = MAP[e.code]; if (k) lift(k); }); const clear = () => { for (const k in keys) keys[k] = 0; };
addEventListener('blur', () => { clear(); if (state === 'play') pause(true); }); document.addEventListener('visibilitychange', () => { if (document.hidden) { clear(); if (state === 'play') pause(true); A.pauseAudio(true); } else A.pauseAudio(false); });
document.querySelectorAll('[data-k]').forEach(b => { const k = b.dataset.k, up = e => { e.preventDefault(); lift(k); b.classList.remove('on'); }; b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture?.(e.pointerId); press(k); b.classList.add('on'); }); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, up); b.addEventListener('contextmenu', e => e.preventDefault()); });
const inp = { gas: 0, brake: 0, steer: 0, drift: 0, nitro: 0, pitch: 0, yaw: 0, roll: 0 };
function readInput() {
  const air = !car.contact, s = (keys.left ? 1 : 0) - (keys.right ? 1 : 0); if (!air) for (const k in fresh) fresh[k] = 0;
  inp.gas = keys.gas ? 1 : 0; inp.brake = keys.brake ? 1 : 0; inp.steer = s; inp.drift = keys.drift ? 1 : 0; inp.nitro = keys.nitro && nitro > 0 ? 1 : 0;
  // flips need a new key press after take-off, so holding the throttle never flips you by accident
  inp.pitch = air ? (keys.gas && fresh.gas ? 1 : 0) - (keys.brake && fresh.brake ? 1 : 0) : 0; inp.roll = air ? (keys.rr ? 1 : 0) - (keys.rl ? 1 : 0) - (keys.drift ? s : 0) : 0; inp.yaw = air && !keys.drift ? s : 0;
}
function respawn() { if (L.inNorth(car.p[0], car.p[2], 4) || L.inGate(car.p[0], car.p[2])) { const t = L.trackNearest(car.p[0], car.p[2]); car.reset(t.px + t.hz * 3.5, t.pz - t.hx * 3.5, Math.atan2(t.hx, t.hz)); bust(); flipT = 0; jump.on = 0; camPos.set(car.p[0] - car.F[0] * 7, car.p[1] + 2.4, car.p[2] - car.F[2] * 7); return; } const near = v => L.ROADS.reduce((a, b) => Math.abs(b - v) < Math.abs(a - v) ? b : a), x = car.p[0], z = car.p[2], nx = near(x), nz = near(z), yaw = Math.atan2(car.F[0], car.F[2]), ok = (a, b) => L.ground(a, b, 5).h > -1 && !L.ramps.some(r => a > r.x0 - 3 && a < r.x1 + 3 && b > r.z0 - 3 && b < r.z1 + 3); let best = null;
  for (let k = 0; k < 80 && !best; k += 4) for (const s of [1, -1]) { const onX = Math.abs(nx - x) < Math.abs(nz - z), c = clamp((onX ? z : x) + s * k, -L.SIZE + 4, L.SIZE - 4), P = onX ? [nx + 1, c] : [c, nz + 1]; if (!best && ok(...P)) best = [...P, onX ? (Math.cos(yaw) > 0 ? 0 : Math.PI) : (Math.sin(yaw) > 0 ? Math.PI / 2 : -Math.PI / 2)]; }
  car.reset(...(best || [-2.6, -32, 0])); bust(); flipT = 0; jump.on = 0; camPos.set(car.p[0] - car.F[0] * 7, car.p[1] + 2.4, car.p[2] - car.F[2] * 7); }

// ---------- one physics step
let propsSys, splashed = 0; const DT = 1 / 120;
function step() {
  readInput(); if (inp.nitro) { nitro = Math.max(0, nitro - DT * .3 / (1 + save.up.nitro * .4)); if (!nitro) keys.nitro = 0; } else nitro = Math.min(1, nitro + DT * .035);
  const wasAir = !car.contact, vy = car.v[1], vBefore = [...car.v]; car.step(DT, inp); const sp = Math.hypot(...car.v);
  let smashed = null; if (car.hit && car.hitN && car.impact > 2) smashed = glass.hit(car.hit, car.hitN, car.hitP[0], car.hitP[1] - car.spec.ride + .5, car.hitP[2], car.impact * Math.sqrt(car.spec.mass), vBefore);
  if (car.impact > 3) { const at = car.scrape || car.p; if (smashed) { A.play('crash', .3); sparks(at, 6); } else if (car.hit || car.roofHit) bump(car.impact, at); else if (car.impact > 5) bump(car.impact * .6, at); } else if (car.scrape && car.scrape[3] > 6 && Math.random() < .25) sparks(car.scrape, 1, 4); car.hit = null; car.scrape = null;
  if (smashed === 'smash') { award('Window smash', 150 * (car.spec.smash || 1)); shake = Math.max(shake, .4); } else if (smashed) award('Cracked window', 25);
  updateLap(DT); hitTraffic(); net?.collide(); propsSys.update(DT, car, (p, s) => { award('Smash', p.value * (car.spec.smash || 1)); A.play('smash'); tally.smash = 1; job('smash', 1); shake = Math.max(shake, .12); });
  // airborne: count rotations
  if (car.flying) { jump.on = 0; if (combo.n && (combo.t -= DT) <= 0) bank(); }
  else if (!car.contact) { if (!jump.on) Object.assign(jump, { on: 1, t: 0, rx: 0, ry: 0, rz: 0, x: car.p[0], z: car.p[2], from: car.surface }); jump.t += DT; jump.rx += car.w[0] * DT; jump.ry += car.w[1] * DT; jump.rz += car.w[2] * DT; jump.vy = vy; if (combo.n) combo.t = Math.max(combo.t, 1); }
  else if (jump.on && car.contact >= 2) landed();
  else if (combo.n && car.contact) { combo.t -= DT; if (combo.t <= 0) bank(); }
  if (car.contact > 1 && car.slip > 3.2 && sp > 9) { drift.d += sp * DT; drift.t = .5; } else if (drift.t > 0 && (drift.t -= DT) <= 0) { if (drift.d > 18) award('Drift ' + Math.round(drift.d) + ' m', Math.round(drift.d * 4)); job('drift', drift.d); drift.d = 0; }
  job('speed', car.speed * 3.6); if (tally.cash) { job('cash', tally.cash); tally.cash = 0; } if (tally.near) { job('near', tally.near); tally.near = 0; }
  if (car.U[1] < .35 && sp < 3 && car.p[1] < 30) { if ((flipT += DT) > 1.3) { bust(); const y = Math.atan2(car.F[0], car.F[2]); const p = [...car.p]; car.reset(p[0], p[2], y, L.ground(p[0], p[2], p[1]).h); flipT = 0; jump.on = 0; } } else flipT = 0;
  if (car.p[1] < L.WATER && !splashed && L.ground(car.p[0], car.p[2], car.p[1] + 1).kind === 'water') { splashed = 1; A.play('splash'); toast('Splash!', 1); for (let i = 0; i < 40; i++) puff(car.p[0] + (Math.random() - .5) * 3, L.WATER + .1, car.p[2] + (Math.random() - .5) * 4, [(Math.random() - .5) * 5 + car.v[0] * .15, 2 + Math.random() * 6, (Math.random() - .5) * 5 + car.v[2] * .15], .5 + Math.random() * .5, 1.3, [.85, .9, .92], .75, 1.6, 7); }
  if (car.contact) splashed = 0;
  if (car.p[1] < (L.inUnder(car.p[0], car.p[2]) ? -12 : -3) || (Math.max(Math.abs(car.p[0]), Math.abs(car.p[2])) > L.SIZE + 16 && !L.inNorth(car.p[0], car.p[2], 2) && !L.inGate(car.p[0], car.p[2])) || car.p.some(Number.isNaN)) respawn();
}
function landed() {
  const j = jump, t = j.t; j.on = 0; if (t < .35) return; const hard = -j.vy; A.play('land', clamp(hard / 12, .2, 1)); shake = Math.max(shake, clamp(hard * .02, 0, .35)); for (let k = 0; k < 4; k++) for (let i = 0; i < 3; i++) { const r = car.toWorld([car.wheels[k][0], .15 - car.spec.ride, car.wheels[k][1]]); puff(car.p[0] + r[0], car.p[1] + r[1], car.p[2] + r[2], [car.v[0] * .4 + Math.random() * 2 - 1, .5, car.v[2] * .4 + Math.random() * 2 - 1], .5, .8, [.55, .52, .48], .3); }
  if (car.U[1] < .5 || car.roofHit) { bust(); return; }
  const turns = r => Math.floor(Math.abs(r) / 6.283 + .22), f = turns(j.rx), s = Math.floor(Math.abs(j.ry) / 3.1416 + .25), r = turns(j.rz), word = ['', '', 'Double ', 'Triple ', 'Quad ', 'Monster '], d = Math.hypot(car.p[0] - j.x, car.p[2] - j.z);
  if (f) award((word[Math.min(f, 5)]) + (j.rx > 0 ? 'front flip' : 'backflip'), 800 * f * f); if (r) award(word[Math.min(r, 5)] + 'barrel roll', 1000 * r * r); if (s) award(s * 180 + ' spin', 250 * s * s); if (t > .9) award(`Air ${t.toFixed(1)} s, ${Math.round(d)} m`, Math.round(90 * t * t)); if (f + r + s) A.play('trick');
  if (j.from === 'ramp' && car.surface === 'roof' && car.p[1] > 5 && d > 20) { award('Rooftop gap', 2000); job('roof', 1); } job('air', t); if (f) job('flip', f); if (r) job('roll', r); if (s >= 2) job('spin', 1); nitro = Math.min(1, nitro + t * .06);
}

// ---------- camera
// the camera follows the car on the grid, then is moved and turned with the bent world
const camL = { position: new V3(), dir: new V3(), getWorldDirection(v) { return v.copy(this.dir); } }, YAX = new V3(0, 1, 0), yq = new THREE.Quaternion(), yawQ = a => yq.setFromAxisAngle(YAX, -a);
function bendCamera() { camL.position.copy(camera.position); camera.getWorldDirection(camL.dir); const p = camera.position, w = WP.W(p.x, p.z), a = WP.turn(p.x, p.z); p.x = w[0]; p.z = w[1]; camera.quaternion.premultiply(yawQ(a)); camera.updateMatrixWorld(); }
const noWarpDepth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); noWarpDepth.onBeforeCompile = function nowarp() { };
function noWarp(root) { root.traverse(o => { if (!o.isMesh) return; o.customDepthMaterial = noWarpDepth; for (const m of [].concat(o.material)) if (!m.userData.nw) { m.userData.nw = 1; m.onBeforeCompile = function nowarp() { }; m.needsUpdate = true; } }); }
// after the city is built: split long pieces so they bend smoothly, and let the renderer know things have moved
function bendScene(tess) { const seen = new Set(); scene.traverse(o => { if (o.isInstancedMesh) { o.frustumCulled = false; return; } if (!o.isMesh || !o.geometry?.attributes.position || seen.has(o.geometry)) return; const g = o.geometry; seen.add(g); if (g.groups.length > 1) return; if ([].concat(o.material).some(m => m.isShaderMaterial || m.userData.nw)) return;
  if (tess && !g.userData.bent) { g.userData.bent = 1; if (!g.boundingSphere) g.computeBoundingSphere(); if (g.boundingSphere.radius * Math.max(o.scale.x, o.scale.z) > 6) WP.tessellate(g, 12 / Math.max(o.scale.x, o.scale.z)); }
  if (!g.userData.grown) { g.userData.grown = 1; if (!g.boundingSphere) g.computeBoundingSphere(); g.boundingSphere.radius += 80; } }); }
let camMode = 0; const camPos = new V3(0, 3, -8), camLook = new V3(), dirV = new V3(0, 0, 1), tmpV = new V3();
function updateCamera(dt, t) {
  const p = tp.set(...car.p).clone(); if (state === 'shop') { const wide = innerWidth > 800, a = t * .22; let R = 6.2 + car.spec.cam * .9; for (; R > 3.4; R -= .4) { const x = p.x + Math.sin(a) * R, z = p.z + Math.cos(a) * R; if (!L.near(x, z).s.some(s => x > s.x0 - .4 && x < s.x1 + .4 && z > s.z0 - .4 && z < s.z1 + .4 && p.y < s.h)) break; } camera.position.set(p.x + Math.sin(a) * R, p.y + 1 + car.spec.cam * .2, p.z + Math.cos(a) * R); camera.fov = wide ? 46 : 62; camera.setViewOffset(innerWidth, innerHeight, wide ? -Math.min(250, innerWidth * .2) : 0, wide ? 0 : innerHeight * .27, innerWidth, innerHeight); camera.updateProjectionMatrix(); camera.lookAt(p.x, p.y - car.spec.ride + car.spec.high * .5, p.z); lens.uniforms.blur.value = 0; return; } if (camera.view) camera.clearViewOffset();
  if (state === 'title' || state === 'load') { const a = t * .09 + 2.5; camera.position.set(p.x + Math.sin(a) * 6.4, .95 + Math.sin(t * .13) * .25, p.z + Math.cos(a) * 6.4); camera.fov = innerWidth < innerHeight ? 62 : 44; camera.updateProjectionMatrix(); tmpV.set(p.x, .75, p.z); if (innerWidth > 800) { tmpV.x += Math.cos(a) * -1.5; tmpV.z += Math.sin(a) * 1.5; } camera.lookAt(tmpV); return; }
  const sp = Math.hypot(car.v[0], car.v[2]), air = !car.contact; tmpV.set(...car.F); if (sp > 4 && car.speed > -1) { tmpV.set(car.v[0] / sp, 0, car.v[2] / sp).multiplyScalar(air ? 1 : .55).add(air ? new V3() : new V3(car.F[0], 0, car.F[2]).multiplyScalar(.45)); } tmpV.y = 0; tmpV.normalize(); dirV.lerp(tmpV, 1 - Math.exp(-dt * (air ? 3 : 6.5))).normalize();
  if (camMode === 2) { const h = car.toWorld([0, car.spec.high - car.spec.ride + .1, .55]); camera.position.set(p.x + h[0], p.y + h[1], p.z + h[2]); camera.up.set(...car.U); camera.lookAt(p.x + h[0] + car.F[0] * 10, p.y + h[1] + car.F[1] * 10 - .6, p.z + h[2] + car.F[2] * 10); camera.up.set(0, 1, 0); }
  else { const D = (camMode ? 9.5 : 6.3) + car.spec.cam + sp * .012 + (air ? 1.6 : 0), H = (camMode ? 3.6 : 1.95) + car.spec.cam * .45 + (air ? .5 : 0); let k = D; for (let d = 2.2; d < D; d += .5) { const x = p.x - dirV.x * d, z = p.z - dirV.z * d, y = p.y + H; if (L.near(x, z).s.some(s => s.k !== 'car' && s.k !== 'tree' && x > s.x0 - .35 && x < s.x1 + .35 && z > s.z0 - .35 && z < s.z1 + .35 && y < s.h + .3 && y > (s.y0 || 0)) || (p.y < -1 && !(L.tunnelAt(x, z)?.d < L.UNDER.half - 1.2))) { k = d - .6; break; } }
    tmpV.set(p.x - dirV.x * k, p.y + H + (D - k) * .18, p.z - dirV.z * k); const f = 1 - Math.exp(-dt * 11); camPos.x = tmpV.x; camPos.z = tmpV.z; camPos.y += (tmpV.y - camPos.y) * f; const gy = L.ground(camPos.x, camPos.z, camPos.y + 1).h + .5; if (camPos.y < gy) camPos.y = gy; camera.position.copy(camPos); camera.lookAt(camLook.set(p.x + dirV.x * 2.5, p.y + .85, p.z + dirV.z * 2.5)); }
  if (shake > .01 && !calm) { camera.position.x += (Math.random() - .5) * shake * .5; camera.position.y += (Math.random() - .5) * shake * .5; camera.rotateZ((Math.random() - .5) * shake * .03); } shake *= Math.exp(-dt * 6);
  const fov = (innerWidth < innerHeight ? 74 : 58) + sp * .24 + (inp.nitro ? 7 : 0); camera.fov += (fov - camera.fov) * Math.min(1, dt * 5); camera.updateProjectionMatrix(); lens.uniforms.blur.value = calm ? 0 : clamp((sp - 22) / 50, 0, 1) * .13 + (inp.nitro ? .04 : 0);
}

// ---------- HUD
const mini = $('map'), mx = mini.getContext('2d'); let mapBase;
const MO = L.SIZE + 40, MZ = -L.NORTH.z0 + 20; // map picture: two pixels per metre, from x = -MO and z = -MZ (the Speedway is at the top)
function drawMapBase() { mapBase = document.createElement('canvas'); mapBase.width = MO * 4; mapBase.height = (MO + MZ) * 2; const x = mapBase.getContext('2d'), S = v => (v + MO) * 2, Z = v => (v + MZ) * 2, E = L.SIZE + 8; x.fillStyle = '#23262a'; x.fillRect(0, 0, mapBase.width, mapBase.height);
  { const N = L.NORTH, T = L.TRACK, cz = (T.zS + T.zN) / 2; x.fillStyle = '#3f5c33'; x.fillRect(S(N.x0), Z(N.z0), (N.x1 - N.x0) * 2, (N.z1 - N.z0) * 2); x.strokeStyle = '#878c90'; x.lineWidth = T.half * 4; x.beginPath(); x.moveTo(S(T.xa), Z(T.zS)); x.lineTo(S(T.xb), Z(T.zS)); x.arc(S(T.xb), Z(cz), T.R * 2, Math.PI / 2, -Math.PI / 2, true); x.lineTo(S(T.xa), Z(T.zN)); x.arc(S(T.xa), Z(cz), T.R * 2, -Math.PI / 2, Math.PI / 2, true); x.stroke(); x.fillStyle = '#878c90'; x.fillRect(S(-8), Z(T.zS), 32, (-L.SIZE - 8 - T.zS) * 2); x.fillStyle = '#fff'; x.fillRect(S(-1), Z(T.zS - T.half), 4, T.half * 4); }
  for (const b of L.blocks) { const lc = { K: '#4a4d52', C: '#7a6248', Q: '#9a9488' }[b.t]; if (lc) { x.fillStyle = lc; x.fillRect(S(b.x - 28), Z(b.z - 28), 112, 112); } if (b.t === 'P') { x.fillStyle = '#4c6b3c'; x.fillRect(S(b.x - 28), Z(b.z - 28), 112, 112); } if (b.t === 'S' || b.t === 'D') { x.fillStyle = '#5d6165'; x.fillRect(S(b.x - 28), Z(b.z - 28), 112, 112); } }
  x.fillStyle = '#878c90'; for (const r of L.ROADS) { x.fillRect(S(r - 8), Z(-E), 32, E * 4); x.fillRect(S(-E), Z(r - 8), E * 4, 32); }
  { const P = L.PARK, H = L.HILL, K = L.LAKE; x.fillStyle = '#4c6b3c'; x.fillRect(S(P.x0), Z(P.z0), (P.x1 - P.x0) * 2, (P.z1 - P.z0) * 2); x.fillStyle = '#2f7590'; x.beginPath(); x.ellipse(S(K.x), Z(K.z), K.rx * 2, K.rz * 2, 0, 0, 7); x.fill();
    x.fillStyle = '#5f7f45'; x.fillRect(S(H.x0), Z(H.z0), (H.x1 - H.x0) * 2, (H.z1 - H.z0) * 2); x.fillStyle = '#5a5e62'; x.fillRect(S(H.road - 8), Z(H.z0), 32, (H.z1 - H.z0) * 2); }
  x.strokeStyle = '#878c90'; x.lineWidth = L.BH * 4; x.lineJoin = x.lineCap = 'round'; for (const b of L.boulevards) { x.beginPath(); b.pts.forEach((p, i) => i ? x.lineTo(S(p[0]), Z(p[1])) : x.moveTo(S(p[0]), Z(p[1]))); x.stroke(); }
  x.strokeStyle = '#2f7590'; x.lineWidth = L.RH * 4; x.lineCap = 'butt'; x.lineJoin = 'round'; x.beginPath(); L.riverPath.forEach((p, i) => { if (i % 3) return; i ? x.lineTo(S(p[0]), Z(p[1])) : x.moveTo(S(p[0]), Z(p[1])); }); x.stroke(); x.fillStyle = '#878c90'; for (const br of L.bridges) br.ax === 'ew' ? x.fillRect(S(br.a), Z(br.r - 8), (br.b - br.a) * 2, 32) : x.fillRect(S(br.r - 8), Z(br.a), 32, (br.b - br.a) * 2);
  for (const b of L.blocks) if (b.t === 'W') { x.fillStyle = '#4c6b3c'; for (let i = 0; i < 16; i++) for (let j = 0; j < 16; j++) { const cx = b.x - 28 + i * 3.5 + 1.75, cz = b.z - 28 + j * 3.5 + 1.75; if (!(L.riverAt(cx, cz)?.d < L.RH)) x.fillRect(S(cx - 1.75), Z(cz - 1.75), 7, 7); } }
  { const U = L.UNDER, P = L.tunnelPath; x.setLineDash([14, 10]); x.strokeStyle = '#e39a2c'; x.lineWidth = 10; x.beginPath(); P.forEach((p, i) => { if (i % 5 && i !== P.length - 1) return; i ? x.lineTo(S(p[0]), Z(p[1])) : x.moveTo(S(p[0]), Z(p[1])); }); x.stroke(); x.setLineDash([]); x.fillStyle = '#e39a2c'; x.fillRect(S(U.x - 8), Z(-472), 32, U.ramp * 2); x.fillRect(S(U.xEnd - 8), Z(472 - U.ramp), 32, U.ramp * 2); }
  { const Q = L.RES, Q2 = L.RES2; x.fillStyle = '#557a45'; for (const [x0, x1] of [[Q.x0, 392], [408, Q.x1]]) for (const [z0, z1] of [[Q.z0, -8], [8, Q.z1]]) x.fillRect(S(x0), Z(z0), (x1 - x0) * 2, (z1 - z0) * 2); x.fillRect(S(Q2.x0), Z(Q2.z0), (Q2.x1 - Q2.x0) * 2, (Q2.z1 - Q2.z0) * 2);
    x.strokeStyle = '#878c90'; x.lineWidth = L.STREET_HALF * 4; x.lineJoin = x.lineCap = 'round'; for (const ln of L.lanes) { x.beginPath(); ln.pts.forEach((p, i) => i ? x.lineTo(S(p[0]), Z(p[1])) : x.moveTo(S(p[0]), Z(p[1]))); x.stroke(); }
    x.fillStyle = '#c9a88a'; for (const h of L.houses) { x.save(); x.translate(S(h.x), Z(h.z)); x.rotate(-h.yaw); x.fillRect(-h.w, -h.d, h.w * 2, h.d * 2); x.restore(); } }
  x.strokeStyle = '#b83a2e'; x.lineWidth = 6; x.setLineDash([]); x.beginPath(); L.railPath.forEach((p, i) => i ? x.lineTo(S(p[0]), Z(p[1])) : x.moveTo(S(p[0]), Z(p[1]))); x.closePath(); x.stroke();
  x.fillStyle = '#ffc21a'; for (const r of L.ramps) if (!r.plain) x.fillRect(S(r.x0), Z(r.z0), (r.x1 - r.x0) * 2, (r.z1 - r.z0) * 2); }
function bendMap() { const w = mapBase.width, h = mapBase.height, cx = mapBase.getContext('2d'), src = cx.getImageData(0, 0, w, h).data, img = cx.createImageData(w, h), o = img.data, G = 4, gw = Math.ceil(w / 2 / G) + 2, gh = Math.ceil(h / 2 / G) + 2, ix = new Float32Array(gw * gh), iz = new Float32Array(gw * gh);
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) { const X = -MO + i * G, Z = -MZ + j * G, q = WP.unW(X, Z); ix[j * gw + i] = q[0] - X; iz[j * gw + i] = q[1] - Z; }
  for (let v = 0; v < h; v++) { const gz = v / 2 / G, j = Math.min(gh - 2, Math.floor(gz)), fz = gz - j; for (let u = 0; u < w; u++) { const gx = u / 2 / G, i = Math.min(gw - 2, Math.floor(gx)), fx = gx - i, k = j * gw + i, dx = (ix[k] * (1 - fx) + ix[k + 1] * fx) * (1 - fz) + (ix[k + gw] * (1 - fx) + ix[k + gw + 1] * fx) * fz, dz = (iz[k] * (1 - fx) + iz[k + 1] * fx) * (1 - fz) + (iz[k + gw] * (1 - fx) + iz[k + gw + 1] * fx) * fz;
    const su = Math.round(u + dx * 2), sv = Math.round(v + dz * 2), t = (v * w + u) * 4; if (su < 0 || sv < 0 || su >= w || sv >= h) { o[t] = 0x23; o[t + 1] = 0x26; o[t + 2] = 0x2a; o[t + 3] = 255; continue; } const s2 = (sv * w + su) * 4; o[t] = src[s2]; o[t + 1] = src[s2 + 1]; o[t + 2] = src[s2 + 2]; o[t + 3] = 255; } }
  cx.putImageData(img, 0, 0); }
const MW = (x, z) => { const w = WP.W(x, z); return [(w[0] + MO) * 2, (w[1] + MZ) * 2]; };
function drawMap() { const w = mini.width, c = w / 2, a = Math.atan2(dirV.x, dirV.z) - WP.turn(car.p[0], car.p[2]), cw = WP.W(car.p[0], car.p[2]); mx.save(); mx.clearRect(0, 0, w, w); mx.beginPath(); mx.arc(c, c, c - 2, 0, 7); mx.clip(); mx.fillStyle = '#23262a'; mx.fillRect(0, 0, w, w); mx.translate(c, c); mx.rotate(a + Math.PI); mx.scale(.62, .62); mx.translate(-(cw[0] + MO) * 2, -(cw[1] + MZ) * 2); mx.drawImage(mapBase, 0, 0); mx.fillStyle = '#fff'; for (const t of traffic) if (!t.parked) { const [u, v] = MW(t.p[0], t.p[1]); mx.fillRect(u - 4, v - 4, 8, 8); } mx.fillStyle = '#c4161c'; for (const g of trainCars) { mx.save(); mx.translate(...MW(g.position.x, g.position.z)); mx.rotate(-g.rotation.y + WP.turn(g.position.x, g.position.z)); mx.fillRect(-6, -14, 12, 28); mx.restore(); }
  if (net) for (const d of net.dots()) { mx.fillStyle = d.c; mx.strokeStyle = '#fff'; mx.lineWidth = 4; mx.beginPath(); mx.arc(...MW(d.x, d.z), 11, 0, 7); mx.fill(); mx.stroke(); }
  mx.fillStyle = '#7fe06a'; for (const q of cashList) if (q.off <= 0) { const [u, v] = MW(q.x, q.z); mx.fillRect(u - 3, v - 3, 6, 6); } mx.restore(); mx.fillStyle = '#e8231c'; mx.strokeStyle = '#fff'; mx.lineWidth = 3; mx.beginPath(); mx.moveTo(c, c - 13); mx.lineTo(c + 9, c + 10); mx.lineTo(c, c + 5); mx.lineTo(c - 9, c + 10); mx.closePath(); mx.fill(); mx.stroke(); }
let shown = 0; // ---------- street races: two players stopped side by side at a traffic light
const race = { rq: null, rc: null, on: null };
// the crossing just ahead, if this car is waiting at its stop line
function lightAhead(p, F, spd) {
  if (spd > 2.5) return null; const ns = Math.abs(F[2]) > .9, ew = Math.abs(F[0]) > .9; if (!ns && !ew) return null;
  const along = ns ? p[2] : p[0], sg = Math.sign(ns ? F[2] : F[0]), rc = sg > 0 ? Math.ceil((along + 10.5) / 80) * 80 : Math.floor((along - 10.5) / 80) * 80, d = (rc - along) * sg - 11, other = Math.round((ns ? p[0] : p[2]) / 80) * 80, lat = (ns ? p[0] : p[2]) - other;
  if (d < -1.5 || d > 22 || Math.abs(lat) > 8 || Math.abs(rc) > L.SIZE) return null;
  let len = 400; while (Math.abs(rc + sg * len) > L.SIZE) len -= 80; if (len < 160) return null;
  return { k: [ns ? other : rc, ns ? rc : other, sg].join(':'), x: ns ? other : rc, z: ns ? rc : other, ax: ns ? 'ns' : 'ew', ns, sg, rc, other, len };
}
const fwdOf = q => [2 * (q[0] * q[2] + q[3] * q[1]), 0, 1 - 2 * (q[0] * q[0] + q[1] * q[1])];
let racePick = null, raceSpot = null;
function updateRace(dt) {
  if (!net || !net.online()) { raceUI(''); return; }
  const others = net.list().filter(o => o.model); if (race.on) { runRace(dt, others); return; }
  const mine = state === 'play' && car.contact > 2 ? lightAhead(car.p, car.F, Math.hypot(car.v[0], car.v[2])) : null; let pick = null;
  if (mine) for (const o of others) { if (Math.hypot(o.p[0] - car.p[0], o.p[2] - car.p[2]) > 9) continue; const l2 = lightAhead(o.p, fwdOf(o.q), Math.hypot(o.v[0], o.v[2])); if (l2 && l2.k === mine.k) { pick = o; break; } }
  if (!pick || (race.rq && race.rq.to !== pick.peer) || (race.rq && race.rq.k !== mine.k)) race.rq = null;
  racePick = pick; raceSpot = mine; const theirs = pick?.last?.rq, asked = !!(theirs && theirs.to === net.myPeer() && theirs.k === mine.k && typeof theirs.t === 'number');
  if (pick && race.rq && asked) { startRace(pick, mine, Math.min(race.rq.t, theirs.t)); return; }
  raceUI(!pick ? '' : race.rq ? 'Waiting for ' + pick.shown + ' to press Race' : asked ? pick.shown + ' wants to race! Race' : 'Race ' + pick.shown);
}
function askRace() { if (!racePick || !raceSpot || race.on || race.rq) return; race.rq = { to: racePick.peer, k: raceSpot.k, t: Date.now() }; A.play('click'); }
function raceUI(text) { const b = $('racebtn'); b.hidden = !text; if (text && b.textContent !== text) b.textContent = text; b.disabled = !!race.rq; }
let finishObj = null;
function finishLine(R) { // a checkered banner across the road, and checkers on the asphalt
  const c = document.createElement('canvas'); c.width = 256; c.height = 32; const x = c.getContext('2d'); for (let i = 0; i < 32; i++) for (let j = 0; j < 4; j++) { x.fillStyle = (i + j) % 2 ? '#111' : '#f4f4f0'; x.fillRect(i * 8, j * 8, 8, 8); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const g = new THREE.Group(), m = new THREE.MeshBasicMaterial({ map: t, side: 2 });
  const banner = new THREE.Mesh(new THREE.PlaneGeometry(17, 1.4), m); banner.position.y = 5.4; g.add(banner); const road = new THREE.Mesh(new THREE.PlaneGeometry(16, 1.8).rotateX(-Math.PI / 2), m); road.position.y = .03; g.add(road);
  for (const s of [-1, 1]) { const pole = new THREE.Mesh(new THREE.CylinderGeometry(.12, .12, 6.1, 10), std({ color: 0xdddddd, roughness: .4, metalness: .6 })); pole.position.set(s * 8.6, 3.05, 0); g.add(pole); }
  const f = R.rc + R.sg * R.len; g.position.set(R.ns ? R.other : f, 0, R.ns ? f : R.other); g.rotation.y = R.ns ? 0 : Math.PI / 2; scene.add(g); return g;
}
function startRace(o, spot, id) {
  race.rq = null; race.rc = { id }; race.on = { ...spot, id, opp: o.peer, name: o.shown, t: 0, go: 0, mine: null, done: 0, shown: -1 };
  finishObj = finishLine(race.on); env.setOverride({ x: spot.x, z: spot.z, ax: spot.ax, st: 2 }); raceUI(''); clear(); toast('Race against ' + o.shown + '! Wait for green');
}
function runRace(dt, others) {
  const R = race.on, o = others.find(q => q.peer === R.opp), now = performance.now(); R.t += dt;
  const along = R.ns ? car.p[2] : car.p[0], lat = (R.ns ? car.p[0] : car.p[2]) - R.other, f = R.rc + R.sg * R.len, cd = $('count');
  if (!o) return endRace('left');
  if (!R.go) { const n = 3 - Math.floor(R.t); if (n !== R.shown && n > 0) { R.shown = n; cd.textContent = n; cd.className = 'on red'; A.play('beep'); }
    if ((R.rc - along) * R.sg - 11 < -1.5 || Math.hypot(car.v[0], car.v[2]) > 4) { race.rc = { id: R.id, fs: 1 }; return endRace('false'); }
    if (R.t >= 3) { R.go = now; env.setOverride({ x: R.x, z: R.z, ax: R.ax, st: 0 }); cd.textContent = 'GO!'; cd.className = 'on green'; A.play('beepgo'); setTimeout(() => { if (cd.textContent === 'GO!') cd.className = ''; }, 900); }
  } else {
    if (R.t > 10) env.setOverride(null);
    const left = Math.max(0, (f - along) * R.sg); $('racehud').textContent = 'Race vs ' + R.name + ':  ' + Math.round(left) + ' m to go'; $('racehud').hidden = false;
    if (R.mine == null && left <= 0 && Math.abs(lat) < 12) { R.mine = now - R.go; R.mineT = R.t; race.rc = { id: R.id, tm: Math.round(R.mine) }; }
  }
  const rc = o.last?.rc, theirs = rc && rc.id === R.id ? rc : null;
  if (theirs?.fs) return endRace('win', 'false start');
  const their = typeof theirs?.tm === 'number' ? theirs.tm : null, el = R.go ? now - R.go : 0;
  if (R.mine != null && their != null) return endRace(R.mine <= their ? 'win' : 'lose', Math.abs(R.mine - their));
  if (R.mine != null && R.t - R.mineT > 15) return endRace('win');
  if (their != null && R.mine == null && el > their + 150) return endRace('lose');
  if (R.t > 120) return endRace('draw');
}
function endRace(res, gap) {
  const R = race.on; race.on = null; if (finishObj) { scene.remove(finishObj); finishObj = null; } env.setOverride(null); $('racehud').hidden = true; const cd = $('count'); cd.className = '';
  if (res === 'win') { earn(2000); A.play('bank'); toast('You beat ' + R.name + '! +$2,000' + (typeof gap === 'number' ? '  by ' + (gap / 1000).toFixed(2) + ' s' : gap ? '  (' + gap + ')' : '')); net.announce('won a street race against ' + R.name); store(); }
  else if (res === 'lose') { A.play('fail'); toast(R.name + ' won the race' + (typeof gap === 'number' ? ' by ' + (gap / 1000).toFixed(2) + ' s' : ''), 1); }
  else if (res === 'false') { A.play('fail'); toast('False start! You moved before green', 1); }
  else if (res === 'left') toast(R.name + ' left, so the race is off', 1);
  else toast('Race over: nobody finished', 1);
  setTimeout(() => { if (!race.on && race.rc?.id === R.id) race.rc = null; }, 20000);
}
$('racebtn').onclick = askRace;
// ---------- the full city map: street names, landmarks, you and your friends. Click to drive there.
let mapFrom = 'play';
function bigMap(on) {
  if (on) { if (state !== 'play' && state !== 'pause') return; mapFrom = state; state = 'map'; show('bigmap'); clear(); drawBigMap(); }
  else if (state === 'map') { state = mapFrom === 'pause' ? 'pause' : 'play'; show(state === 'pause' ? 'paused' : null); clear(); }
}
const MARKS = [['Pinewood', 330, 205, 1], ['Willowbend Dr', 352, -100, 0], ['Sunset Loop', 480, -122, 0], ['Birchwood Loop', 480, 122, 0], ['Speedway', 0, -960, 1], ['Start / finish', 0, -724, 0], ['Underground tunnel', -200, -300, 0], ['Tunnel down', -200, -492, 0], ['Tunnel up', -40, 492, 0], ['Hillcrest', -400, 530, 1], ['North Station', 0, -254, 0], ['South Station', 0, 254, 0], ['Big Park', -480, -200, 1], ['Lake', -480, 40, 0], ['Tunnel Hill', -115, -480, 1], ['Stunt Yard', -120, -120, 0], ['Stunt Yard', 120, 120, 0], ['Parking decks', 120, -80, 0], ['Mega ramp', -200, 172, 0], ['Mega ramp', -172, 205, 0], ['River jump', L.brokenSpan[0] - 10, -336, 0], ['Suspension bridge', L.riverX(0), -16, 0]];
function mapView() { const c = $('mapcv'), r = c.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1); if (c.width !== Math.round(r.width * d)) { c.width = Math.round(r.width * d); c.height = Math.round(r.height * d); } const k = Math.min(c.width / (2 * MO), c.height / (MO + MZ)) * .97; return { c, d, k, cx: c.width / 2, cy: c.height / 2, zc: (MO - MZ) / 2 }; }
function drawBigMap() {
  const { c, d, k, cx, cy, zc } = mapView(), x = c.getContext('2d'), S = (px, pz) => { const w = WP.W(px, pz); return [cx + w[0] * k, cy + (w[1] - zc) * k]; };
  x.fillStyle = '#1b1d20'; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingEnabled = true; x.drawImage(mapBase, cx - MO * k, cy + (-MZ - zc) * k, 2 * MO * k, (MO + MZ) * k);
  const label = (t, px, pz, size, rot = 0, col = '#fff') => { const [sx, sy] = S(px, pz); x.save(); x.translate(sx, sy); x.rotate(rot); x.font = `700 ${size}px "Barlow Condensed", Arial, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineWidth = size * .28; x.strokeStyle = 'rgba(10,11,12,.9)'; x.strokeText(t, 0, 0); x.fillStyle = col; x.fillText(t, 0, 0); x.restore(); };
  const fs = Math.max(9 * d, Math.min(14 * d, 12 * k));
  L.ROADS.forEach((r, i) => { for (const p of [-L.SIZE + 40, 40, L.SIZE - 120]) { if (!L.inPark(r, p) && !L.inHill(r, p) && !(L.inRes(r, p) && !L.onThrough(r, p))) label(L.AVENUES[i], r, p, fs, -Math.PI / 2, '#d9f3de'); if (!L.inPark(p, r) && !(L.inRes(p, r) && !L.onThrough(p, r)) && !(L.riverAt(p, r)?.d < L.RH + 20)) label(L.STREETS[i], p, r, fs, 0, '#d9f3de'); } });
  label('River', L.riverX(300) + 2, 300, fs * 1.3, -Math.PI / 2.6, '#bfe4f2'); for (const [t, px, pz, big] of MARKS) label(t, px, pz, fs * (big ? 1.7 : 1.15), 0, '#ffd45a');
  for (const b of L.boulevards) { const p = b.pts[Math.floor(b.pts.length * .42)], a = WP.W(p[0], p[1]), c = WP.W(p[0] + p[2], p[1] + p[3]); let r = Math.atan2(c[1] - a[1], c[0] - a[0]); if (r > Math.PI / 2) r -= Math.PI; if (r < -Math.PI / 2) r += Math.PI; label(b.name, p[0], p[1], fs * 1.05, r, '#d9f3de'); }
  if (net) for (const o of net.list()) if (o.model) { const [sx, sy] = S(o.p[0], o.p[2]); x.fillStyle = '#' + o.paint.toString(16).padStart(6, '0'); x.strokeStyle = '#fff'; x.lineWidth = 2 * d; x.beginPath(); x.arc(sx, sy, 6 * d, 0, 7); x.fill(); x.stroke(); label(o.shown, o.p[0], o.p[2] - 14 / k * d, fs); }
  const [sx, sy] = S(car.p[0], car.p[2]), a = Math.atan2(car.F[0], car.F[2]) - WP.turn(car.p[0], car.p[2]); x.save(); x.translate(sx, sy); x.rotate(-a); x.fillStyle = '#e8231c'; x.strokeStyle = '#fff'; x.lineWidth = 2.5 * d; x.beginPath(); x.moveTo(0, 13 * d); x.lineTo(9 * d, -9 * d); x.lineTo(0, -4 * d); x.lineTo(-9 * d, -9 * d); x.closePath(); x.fill(); x.stroke(); x.restore(); label('You', car.p[0], car.p[2] + 18 / k * d, fs * 1.1);
  $('mapwhere').textContent = L.placeName(car.p[0], car.p[2], car.p[1]) || 'Off road';
}
$('mapcv').addEventListener('click', e => { if (state !== 'map') return; const { c, d, k, cx, cy, zc } = mapView(), r = c.getBoundingClientRect(), [px, pz] = WP.unW(((e.clientX - r.left) * d - cx) / k, ((e.clientY - r.top) * d - cy) / k + zc); if (Math.max(Math.abs(px), Math.abs(pz)) > L.SIZE + 8 && !L.inNorth(px, pz)) return;
  mapFrom = 'play'; bigMap(false); car.p[0] = px; car.p[2] = pz; respawn(); toast('Drove to ' + (L.placeName(car.p[0], car.p[2]) || 'there')); });
$('closemap').onclick = () => bigMap(false); $('bmap').onclick = () => bigMap(true); $('pmap').onclick = () => bigMap(true);
let whereT = 0, whereS = '';
// ---------- Speedway lap timing: cross the start line heading east, go all the way round, cross it again
const lap = { on: false, t: 0, cp: 0, n: 0, lastX: null };
const clockTxt = t => Math.floor(t / 60) + ':' + (t % 60).toFixed(1).padStart(4, '0');
function updateLap(dt) {
  const x = car.p[0], z = car.p[2], T = L.TRACK; if (!L.inNorth(x, z)) { lap.on = false; lap.lastX = null; return; } lap.t += dt;
  if (x > T.xb + 40) lap.cp |= 1; if (z < T.zN + 30 && Math.abs(x) < 80) lap.cp |= 2; if (x < T.xa - 40) lap.cp |= 4;
  const onLine = Math.abs(z - T.zS) < T.half + 3;
  if (onLine && lap.lastX != null && lap.lastX < 0 && x >= 0) {
    if (lap.on && lap.cp === 7) { const t = lap.t, best = save.bestLap || 0; lap.n++; earn(500); let msg = 'Lap ' + lap.n + ':  ' + clockTxt(t) + '   +$500';
      if (!best || t < best) { save.bestLap = t; earn(1000); msg += '   New best lap! +$1,000'; A.play('bank'); net?.announce('set a best lap of ' + clockTxt(t) + ' at the Speedway'); } else A.play('trick'); toast(msg); store(); }
    lap.on = true; lap.t = 0; lap.cp = 0; }
  lap.lastX = onLine ? x : null;
}
function updateLapHud() { const inN = state === 'play' && L.inNorth(car.p[0], car.p[2]); $('lap').hidden = !inN; if (inN) $('lap').textContent = (lap.on ? 'Lap ' + (lap.n + 1) + '   ' + clockTxt(lap.t) : 'Cross the start line heading east') + (save.bestLap ? '     Best ' + clockTxt(save.bestLap) : ''); }
// ---------- the train: runs on a timetable from the clock, so every player sees it in the same place
const TRAIN = { cars: 5, len: 14.5, v: 20, acc: 1.4, dwell: 8 }, legLen = L.RLEN / 2, tLeg = legLen / TRAIN.v + TRAIN.v / TRAIN.acc, cycle = 2 * (tLeg + TRAIN.dwell);
function trainS(now) { const ph = (now / 1000) % cycle, leg = Math.floor(ph / (tLeg + TRAIN.dwell)), t = ph - leg * (tLeg + TRAIN.dwell), ta = TRAIN.v / TRAIN.acc, v = TRAIN.v, a = TRAIN.acc; let d;
  if (t >= tLeg) d = legLen; else if (t < ta) d = .5 * a * t * t; else if (t > tLeg - ta) { const r = tLeg - t; d = legLen - .5 * a * r * r; } else d = .5 * a * ta * ta + v * (t - ta);
  return { s: L.STATIONS[leg].s + d, moving: t < tLeg, leaving: t < .3, speed: t >= tLeg ? 0 : t < ta ? a * t : t > tLeg - ta ? a * (tLeg - t) : v }; }
const trainCars = []; let trainWas = false;
function buildTrain() {
  // a modern commuter train: rounded aluminium body, a sloped nose on each end car, tinted window band, sliding doors, a red stripe,
  // roof air-conditioning units, a pantograph, bogies with wheels, and rubber gangways between the cars
  const Lc = TRAIN.len, W = 3.0, H0 = .95, Ht = 4.15, N = 2.6;
  const sideTex = (end) => { const c = document.createElement('canvas'); c.width = 1024; c.height = 256; const x = c.getContext('2d'), k = 1024 / Lc, gy = y => 256 - (y - H0) / (3.0) * 256;
    const gr = x.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, '#f1f3f4'); gr.addColorStop(1, '#c9cdd0'); x.fillStyle = gr; x.fillRect(0, 0, 1024, 256);
    const win = (x0, x1, y0, y1, r = 10) => { const g2 = x.createLinearGradient(0, gy(y1), 0, gy(y0)); g2.addColorStop(0, '#5d7688'); g2.addColorStop(.45, '#1d2a33'); g2.addColorStop(1, '#0c1216'); x.fillStyle = g2; x.beginPath(); x.roundRect(x0 * k, gy(y1), (x1 - x0) * k, gy(y0) - gy(y1), r); x.fill(); x.fillStyle = 'rgba(255,255,255,.12)'; x.beginPath(); x.moveTo(x0 * k + 8, gy(y1) + 4); x.lineTo(x0 * k + 40, gy(y1) + 4); x.lineTo(x0 * k + 14, gy(y0) - 4); x.lineTo(x0 * k + 4, gy(y0) - 4); x.fill(); };
    x.fillStyle = '#0f1518'; x.fillRect(0, gy(3.05), 1024, gy(1.95) - gy(3.05)); // continuous dark glass band
    const doors = [Lc * .25, Lc * .75]; for (let p = .8; p < Lc - .8; p += 1.75) if (!doors.some(d => Math.abs(p + .7 - d) < 1.3)) win(p, p + 1.45, 2.0, 3.0, 6);
    for (const d of doors) { x.fillStyle = '#d8dcdf'; x.fillRect((d - .7) * k, gy(3.35), 1.4 * k, gy(1.05) - gy(3.35)); x.strokeStyle = '#2a3034'; x.lineWidth = 3; x.strokeRect((d - .7) * k, gy(3.35), 1.4 * k, gy(1.05) - gy(3.35)); x.beginPath(); x.moveTo(d * k, gy(3.35)); x.lineTo(d * k, gy(1.05)); x.stroke(); win(d - .62, d - .08, 2.0, 3.15, 5); win(d + .08, d + .62, 2.0, 3.15, 5); x.fillStyle = '#e9b400'; x.fillRect((d - .7) * k, gy(1.12), 1.4 * k, 5); }
    x.fillStyle = '#c4161c'; x.fillRect(0, gy(1.75), 1024, 16); x.fillStyle = '#2a3136'; x.fillRect(0, gy(1.55), 1024, 5); x.fillStyle = '#c4161c'; x.font = 'bold 30px Arial'; x.fillText('RAMP CITY METRO', Lc * .36 * k, gy(1.2)); x.fillStyle = '#555'; x.font = '18px Arial'; x.fillText(String(1000 + Math.floor(Math.random() * 8999)), Lc * .9 * k, gy(1.25));
    x.fillStyle = 'rgba(0,0,0,.08)'; for (let i = 0; i < 1024; i += 64) x.fillRect(i, 0, 1, 256);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return new THREE.MeshPhysicalMaterial({ map: t, roughness: .32, metalness: .55, clearcoat: .6, clearcoatRoughness: .15, side: 2 }); };
  const paint = new THREE.MeshPhysicalMaterial({ color: 0xe3e6e8, roughness: .3, metalness: .6, clearcoat: .6, clearcoatRoughness: .15 }), dark = new THREE.MeshStandardMaterial({ color: 0x1b1d1f, roughness: .75, metalness: .3 }), steel = new THREE.MeshStandardMaterial({ color: 0x6c7074, roughness: .45, metalness: .9 }), glassM = new THREE.MeshPhysicalMaterial({ color: 0x0c1418, roughness: .05, metalness: .2, clearcoat: 1 }), red = new THREE.MeshStandardMaterial({ color: 0xc4161c, roughness: .4, metalness: .3 }), lamp = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff2d0, emissiveIntensity: 2.5 }), tail = new THREE.MeshStandardMaterial({ color: 0x400000, emissive: 0xff1010, emissiveIntensity: .8 });
  // cross-section: straight sides, rounded shoulders, gently curved roof
  const prof = new THREE.Shape(); prof.moveTo(-W / 2, H0 + .15); prof.quadraticCurveTo(-W / 2, H0, -W / 2 + .15, H0); prof.lineTo(W / 2 - .15, H0); prof.quadraticCurveTo(W / 2, H0, W / 2, H0 + .15); prof.lineTo(W / 2, 3.45); prof.quadraticCurveTo(W / 2, 3.95, W / 2 - .55, 4.05); prof.quadraticCurveTo(0, Ht, -W / 2 + .55, 4.05); prof.quadraticCurveTo(-W / 2, 3.95, -W / 2, 3.45); prof.closePath();
  const shell = len => new THREE.ExtrudeGeometry(prof, { depth: len, bevelEnabled: false, curveSegments: 6 }).translate(0, 0, -len / 2);
  const sidePlane = (len, z0) => new THREE.PlaneGeometry(len, 3.0).translate(0, H0 + 1.5, 0), gap = .8;
  const nose = (() => { // the cab end: roof slopes down into a raked windscreen, then a rounded bumper
    const s = new THREE.Shape(); s.moveTo(0, H0); s.lineTo(N * .92, H0); s.quadraticCurveTo(N, H0 + .1, N, H0 + .5); s.lineTo(N * .9, 2.0); s.quadraticCurveTo(N * .45, 3.6, 0, 4.05); s.lineTo(0, H0);
    const g2 = new THREE.ExtrudeGeometry(s, { depth: W - .08, bevelEnabled: true, bevelThickness: .04, bevelSize: .04, bevelSegments: 2, curveSegments: 8 }); g2.translate(0, 0, -(W - .08) / 2); g2.rotateY(-Math.PI / 2); return g2; })();
  const wind = new THREE.PlaneGeometry(2.5, 1.55); const bogie = new THREE.Group(); { const fr = new THREE.Mesh(new THREE.BoxGeometry(2.3, .45, 2.9).translate(0, .62, 0), dark); bogie.add(fr); const wg = new THREE.CylinderGeometry(.42, .42, .14, 16).rotateZ(Math.PI / 2); for (const x of [-.78, .78]) for (const z of [-1, 1]) { const w = new THREE.Mesh(wg, steel); w.position.set(x, .42, z); bogie.add(w); } for (const x of [-1.2, 1.2]) { const sp = new THREE.Mesh(new THREE.CylinderGeometry(.16, .16, .35, 8).translate(x, .9, 0), steel); bogie.add(sp); } }
  for (let i = 0; i < TRAIN.cars; i++) { const g = new THREE.Group(), first = i === 0, last = i === TRAIN.cars - 1, end = first || last, bodyLen = end ? Lc - N : Lc, zc = end ? (first ? -N / 2 : N / 2) : 0, sm = sideTex(end);
    const add = (geo, mat, x = 0, y = 0, z = 0, ry = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.y = ry; g.add(m); return m; };
    add(shell(bodyLen), paint, 0, 0, zc); for (const sx of [-1, 1]) add(sidePlane(bodyLen), sm, sx * (W / 2 + .006), 0, zc, sx * Math.PI / 2);
    if (end) { const dir = first ? 1 : -1, zf = dir * (Lc / 2 - N); const n = add(nose, paint, 0, 0, zf, first ? 0 : Math.PI); const ws = add(wind, glassM, 0, 2.75, zf + dir * N * .72, first ? 0 : Math.PI); ws.rotation.x = -dir * .62 * (first ? 1 : -1); ws.rotation.order = 'YXZ'; ws.rotation.set(-.62, first ? 0 : Math.PI, 0);
      for (const sx of [-1, 1]) { add(new THREE.BoxGeometry(.34, .16, .05), lamp, sx * .95, 1.55, zf + dir * (N * .95 + .02), first ? 0 : Math.PI); add(new THREE.BoxGeometry(.2, .12, .05), tail, sx * 1.25, 1.55, zf + dir * (N * .95 + .01), first ? 0 : Math.PI); }
      add(new THREE.BoxGeometry(W - .2, .16, .2), red, 0, 1.78, zf + dir * N * .93); add(new THREE.BoxGeometry(1.2, .35, .5), dark, 0, H0 - .05, zf + dir * (N - .1)); }
    else for (const sz of [-1, 1]) add(new THREE.BoxGeometry(2.3, 3.0, gap + .1), dark, 0, H0 + 1.55, sz * (Lc / 2 + gap / 2 - .02)); // gangway bellows
    for (const z of [-2.8, 2.8]) add(new THREE.BoxGeometry(1.6, .32, 2.4).translate(0, 4.18, 0), paint, 0, 0, zc + z); // roof air-conditioning units
    if (i === 1 || i === 3) { const b = add(new THREE.BoxGeometry(.9, .16, .9), dark, 0, 4.2, 0); const arm = new THREE.CylinderGeometry(.03, .03, 1.5, 6); add(arm, steel, 0, 4.75, -.35).rotation.x = .9; add(arm, steel, 0, 4.75, .35).rotation.x = -.9; add(new THREE.BoxGeometry(1.6, .05, .12), steel, 0, 5.3, 0); }
    add(new THREE.BoxGeometry(W - .3, .5, bodyLen - 5), dark, 0, H0 - .2, zc); // underframe equipment
    for (const z of [-Lc / 2 + 2.4, Lc / 2 - 2.4]) { const b = bogie.clone(); b.position.z = z; g.add(b); }
    g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); scene.add(g); trainCars.push(g); }
}
function updateTrain() {
  const T = trainS(Date.now()), H = L.RAIL.h;
  trainCars.forEach((g, i) => { const s = T.s - i * (TRAIN.len + .8), a = L.railAt(s + 4.8), b = L.railAt(s - 4.8); g.position.set((a[0] + b[0]) / 2, H, (a[1] + b[1]) / 2); g.rotation.y = Math.atan2(a[0] - b[0], a[1] - b[1]); });
  if (T.moving && !trainWas && state === 'play' && Math.hypot(car.p[0] - trainCars[0].position.x, car.p[2] - trainCars[0].position.z) < 150) A.play('trainhorn'); trainWas = T.moving;
  // bump into the train if you are up on the tracks
  if (state === 'play' && Math.abs(car.p[1] - H - 2) < 3) for (const g of trainCars) { const dx = car.p[0] - g.position.x, dz = car.p[2] - g.position.z, c = Math.cos(g.rotation.y), sn = Math.sin(g.rotation.y), lz = dx * sn + dz * c, lx = dx * c - dz * sn;
    if (Math.abs(lz) < TRAIN.len / 2 + 1.5 && Math.abs(lx) < 2.6) { const out = Math.sign(lx) || 1, push = 2.6 - Math.abs(lx); car.p[0] += c * out * push; car.p[2] -= sn * out * push; car.v[0] += c * out * 6 + sn * T.speed * .6; car.v[2] += -sn * out * 6 + c * T.speed * .6; bump(8, [car.p[0], car.p[1], car.p[2]]); } }
  let near = 0; for (const g of trainCars) near = Math.max(near, 1 - Math.hypot(car.p[0] - g.position.x, car.p[1] - H, car.p[2] - g.position.z) / 90); return Math.max(0, near) * (T.speed / TRAIN.v);
}
let trainNear = 0;
// the list of drivers in town; tap one to drive over to them
function drawPlayers() { const box = $('players'); if (!net || !net.online()) { box.hidden = true; return; } const list = net.list().filter(o => o.model); box.hidden = false;
  box.replaceChildren(); const h = document.createElement('b'); h.textContent = list.length ? (list.length + 1) + ' drivers in town' : 'Online. Share the game to drive with friends'; box.append(h);
  for (const o of list) { const b = document.createElement('button'), d = document.createElement('i'), s = document.createElement('span'); d.style.background = '#' + o.paint.toString(16).padStart(6, '0'); s.textContent = o.shown + '  ' + usd(o.money || 0); b.append(d, s); b.title = 'Drive to them'; b.onclick = () => { if (state !== 'play') return; car.p[0] = o.p[0]; car.p[2] = o.p[2]; respawn(); toast('Driving over to ' + o.shown); }; box.append(b); } }
function hud() {
  shown += (save.money - shown) * .16; if (Math.abs(save.money - shown) < 1) shown = save.money; $('money').textContent = usd(shown); $('kmh').textContent = Math.round(Math.abs(car.speed) * 3.6); $('nos').style.transform = `scaleX(${nitro})`; $('gear').textContent = car.speed < -.5 ? 'R' : car.gear; $('rev').style.transform = `scaleX(${clamp(car.rpm, 0, 1)})`; $('rev').className = car.rpm > .86 ? 'hot' : ''; $('shiftup').hidden = !(car.manual && car.rpm > .9 && car.gear < 6 && car.contact);
  const on = combo.n > 0; $('combo').classList.toggle('on', on); if (on) { $('pot').textContent = usd(combo.pot); $('mult').textContent = 'x' + mult(); $('ctime').style.transform = `scaleX(${clamp(combo.t / 2.4, 0, 1)})`; }
  drawMap();
}
const show = id => { for (const k of ['title', 'paused', 'shop', 'bigmap']) $(k).hidden = k !== id; document.body.classList.toggle('playing', !id); };
function play() { A.startAudio(); state = 'play'; show(null); showJob(); clear(); }
function pause(on) { if (on && state === 'play') { state = 'pause'; show('paused'); store(); } else if (!on && state === 'pause') { state = 'play'; show(null); } clear(); }
function mute() { save.muted = !save.muted; A.setMuted(save.muted); $('mute').textContent = save.muted ? 'Sound off' : 'Sound on'; store(); }
let look = save.car; const IDS = Object.keys(CARS);
function shop(on) { clear(); if (!on) { if (look !== save.car) setCar(save.car); state = 'play'; show(null); return; } look = save.car; car.v = [0, 0, 0]; car.w = [0, 0, 0]; if (!car.contact || car.U[1] < .8) respawn(); state = 'shop'; show('shop'); drawShop(); }
function browse(d) { look = IDS[(IDS.indexOf(look) + d + IDS.length) % IDS.length]; setCar(look); A.play('click'); drawShop(); }
function drawShop() {
  $('cashin').textContent = usd(save.money); const box = $('items'); box.replaceChildren(); const btn = (txt, off, fn) => { const b = document.createElement('button'); b.textContent = txt; b.disabled = off; b.onclick = () => { fn(); A.play('cash'); store(); drawShop(); }; return b; };
  const c = CARS[look], own = save.cars.includes(look); $('cname').textContent = c.name; $('cnote').textContent = c.note; ['power', 'topsp', 'gripb'].forEach((k, i) => $(k).style.width = c.bar[i] * 10 + '%');
  const buy = $('buy'); buy.textContent = look === save.car ? 'Driving this' : own ? 'Drive this car' : save.money >= c.price ? 'Buy for ' + usd(c.price) : usd(c.price) + ', need ' + usd(c.price - save.money) + ' more'; buy.disabled = look === save.car || (!own && save.money < c.price);
  for (const k in UPS) { const [n, d, cost] = UPS[k], lv = save.up[k], r = document.createElement('div'), t = document.createElement('p'), b = document.createElement('b'), s = document.createElement('span'); r.className = 'row'; b.textContent = `${n}  ${lv}/3`; s.textContent = d; t.append(b, s); r.append(t, lv > 2 ? btn('Maxed', true, () => { }) : btn(usd(cost[lv]), save.money < cost[lv], () => { save.money -= cost[lv]; save.up[k]++; })); box.append(r); }
  const p = $('paints'); p.replaceChildren(); PAINTS.forEach(([n, col, cost], i) => { const own = save.owned.includes(i), b = btn('', !own && save.money < cost, () => { if (!own) { save.money -= cost; save.owned = [...save.owned, i]; } save.paint = i; paintMat.color.set(col); }); b.className = 'sw' + (save.paint === i ? ' on' : ''); const d = document.createElement('i'), s = document.createElement('span'); d.style.background = '#' + col.toString(16).padStart(6, '0'); s.textContent = own ? n : `${n} ${usd(cost)}`; b.append(d, s); p.append(b); });
}
$('buy').onclick = () => { if (!save.cars.includes(look)) { if (save.money < CARS[look].price) return; save.money -= CARS[look].price; save.cars = [...save.cars, look]; A.play('bank'); } save.car = look; store(); drawShop(); };
$('prevc').onclick = () => browse(-1); $('nextc').onclick = () => browse(1); $('bfly').addEventListener('pointerdown', e => { e.preventDefault(); toggleFly(); }); $('bshop').onclick = () => state === 'play' && shop(true); $('bgear').onclick = () => state === 'play' && setManual(!car.manual); $('gearmode').onclick = () => setManual(!car.manual);
for (const [id, d] of [['gup', 1], ['gdn', -1]]) $(id).addEventListener('pointerdown', e => { e.preventDefault(); shiftGear(d); });
$('bgear').textContent = $('gearmode').textContent = save.manual ? 'Manual gears' : 'Auto gears'; document.body.classList.toggle('manual', !!save.manual);
addEventListener('keydown', e => { if (state === 'shop' && (e.code === 'ArrowLeft' || e.code === 'ArrowRight')) browse(e.code === 'ArrowLeft' ? -1 : 1); });
$('go').onclick = play; $('resume').onclick = () => { A.startAudio(); pause(false); }; $('mute').onclick = mute; $('gar').onclick = () => { state = 'play'; shop(true); }; $('back').onclick = () => shop(false); $('reset').onclick = () => { pause(false); respawn(); }; $('bpause').onclick = () => pause(true); $('bflip').onclick = () => state === 'play' && respawn(); $('mute').textContent = save.muted ? 'Sound off' : 'Sound on'; A.setMuted(save.muted);

// ---------- frame
let playersT = 0, env, acc = 0, clock = 0, slow = 0, frames = 0, smokeT = 0;
function draw(dt) {
  flyAmt += ((car.flying || (state === 'shop' && car.spec.fly) ? 1 : 0) - flyAmt) * Math.min(1, dt * 4); const X = curModel?.extra; if (X?.wings) { X.wings.forEach(w => { w.visible = flyAmt > .04; w.scale.x = w.userData.s * Math.max(.04, flyAmt); }); X.jet.emissiveIntensity = flyAmt * (inp.gas ? 6 : 2.5); }
  { const w = WP.W(car.p[0], car.p[2]); carObj.position.set(w[0], car.p[1], w[1]); carObj.quaternion.set(...car.q).premultiply(yawQ(WP.turn(car.p[0], car.p[2]))); } wheels.forEach((w, k) => { w.hub.position.y = car.spec.r - car.spec.ride + clamp(car.comp[k], -.1, .2); w.hub.rotation.y = k < 2 ? car.steer : 0; w.hub.rotation.z = (k % 2 ? -1 : 1) * flyAmt * Math.PI / 2; w.hub.position.y += flyAmt * .18; w.spin.rotation.x = car.spin; }); if (brakeMat) brakeMat.emissiveIntensity = inp.brake || state === 'title' ? 3.2 : .7;
  const g = L.ground(car.p[0], car.p[2], car.p[1]), h = car.p[1] - car.spec.ride + .05 - g.h; blob.visible = h < 4; blob.position.set(car.p[0], g.h + .02, car.p[2]); blob.quaternion.setFromUnitVectors(tmpV.set(0, 1, 0), new V3(g.nx, g.ny, g.nz)).multiply(tq.setFromEuler(te.set(0, Math.atan2(car.F[0], car.F[2]), 0))); blob.material.opacity = clamp(.85 - h * .25, 0, .85);
  const s = 170 / sun.shadow.mapSize.x, f = state === 'play' ? 28 : 0; { const w = WP.W(car.p[0] + dirV.x * f, car.p[2] + dirV.z * f); sun.target.position.set(Math.round(w[0] / s) * s, 0, Math.round(w[1] / s) * s); } sun.position.copy(sun.target.position).addScaledVector(SUN, 230);
  sky.position.copy(camera.position); sky.material.uniforms.time && (sky.material.uniforms.time.value = clock); if (env) { env.riverFlow(clock, Math.min(dt, .1)); env.wind.value = clock; env.cull(camL); env.lights(clock); env.water.offset.set(clock * .013, clock * .021); } lens.uniforms.t.value = clock % 1; pm.uniforms.h.value = innerHeight * quality / (2 * Math.tan(camera.fov * Math.PI / 360)); drawTraffic(); composer.render(dt);
}
function effects(dt) {
  const sp = Math.hypot(...car.v); for (let k = 0; k < 4; k++) skid(k, car.contact > 2 && car.slip > 2.6 && sp > 5 && k > 1);
  if ((smokeT += dt) > .03) { smokeT = 0; if (car.contact > 2 && car.slip > 3.4 && sp > 7) for (const k of [2, 3]) { const r = car.toWorld([car.wheels[k][0], .13 - car.spec.ride, car.wheels[k][1]]); puff(car.p[0] + r[0], car.p[1] + r[1], car.p[2] + r[2], [car.v[0] * .25 + Math.random() - .5, .7, car.v[2] * .25 + Math.random() - .5], .5, 1.1, [.78, .75, .72], .2, 2.2); }
    if (inp.nitro || (car.flying && inp.gas)) for (const x of [-1, 1]) { const T = car.spec.tail, r = car.toWorld([x * T[0], T[1] - car.spec.ride + .05, T[2]]); for (let i = 0; i < 3; i++) puff(car.p[0] + r[0] - car.F[0] * i * .2, car.p[1] + r[1] - car.F[1] * i * .2, car.p[2] + r[2] - car.F[2] * i * .2, [car.v[0] - car.F[0] * 7, car.v[1] - car.F[1] * 7, car.v[2] - car.F[2] * 7], .34 - i * .07, .09, i ? [1.2, 2.2, 6] : [5, 4, 3], .75, -1.5, 0, 1); } }
  updateParticles(dt);
}
let prev = 0, manual = false;
function frame(now) {
  if (manual) return; requestAnimationFrame(frame); let dt = Math.min((now - prev) / 1000, .1); prev = now; advance(dt); draw(dt);
  if (state === 'play' && ++frames > 60) { slow = slow * .97 + dt * 1000 * .03; if (frames % 120 === 0) { if (slow > 24 && quality > .6) { quality = Math.max(.6, quality - .2); if (quality < 1) bloom.enabled = false; if (slow > 34) { sun.shadow.mapSize.setScalar(1024); sun.shadow.map?.dispose(); sun.shadow.map = null; } resize(); } } }
}
function advance(dt) {
  clock += dt; if (state === 'play') { if (hitStop > 0) hitStop -= dt; else { acc += dt; while (acc >= DT) { step(); acc -= DT; if (state !== 'play') break; } } updateTraffic(dt); effects(dt); glass.update(dt); hud(); } else if (state === 'title') updateTraffic(dt);
  if (trainCars.length) trainNear = updateTrain(); updateCash(dt, clock); updateCamera(dt, clock); bendCamera(); net?.update(dt, state === 'play'); updateRace(dt); if (state === 'map') drawBigMap(); if ((whereT += dt) > .25) { whereT = 0; const w = L.placeName(car.p[0], car.p[2], car.p[1]); updateLapHud(); if (w !== whereS) { whereS = w; $('where').textContent = w; $('where').hidden = !w; } } if ((playersT += dt) > .5) { playersT = 0; drawPlayers(); bendScene(false); } A.updateAudio({ speed: car.speed, rpm: car.rpm, tone: car.spec.pitch, gas: inp.gas, slip: car.slip, air: !car.contact, nitro: inp.nitro, jet: car.flying, train: trainNear, active: state === 'play' });
}

async function boot() {
  resize(); const { carG, lowG, treeD } = await load(); $('lbl').textContent = 'Building the city'; await new Promise(r => setTimeout(r, 30));
  const M = makeMaterials(tex, Math.min(8, renderer.capabilities.getMaxAnisotropy())); env = buildCity(scene, M, tex, treeD); propsSys = buildProps(scene); buildCar(carG); buildTraffic(lowG); buildCash(); buildTrain(); drawMapBase(); bendMap();
  // light the city from the sky, then take one reflection picture of the street for the car's paint
  const pmrem = new THREE.PMREMGenerator(renderer), es = new THREE.Scene(), s2 = sky.clone(); s2.material = sky.material.clone(); if (s2.material.uniforms.showSunDisc) s2.material.uniforms.showSunDisc.value = 0; es.add(s2); const fl = new THREE.Mesh(new THREE.CircleGeometry(1300, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x6a5f52 })); fl.material.onBeforeCompile = function nowarp() { }; fl.position.y = -4; es.add(fl);
  scene.environment = pmrem.fromScene(es, 0, .1, 3000).texture; scene.environmentIntensity = .85;
  car.reset(-2.6, -32, 0); car.step(DT, inp); carObj.visible = false; updateTraffic(.01); drawTraffic(); updateCash(0, 0);
  const rt = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), cc = new THREE.CubeCamera(.5, 1500, rt); cc.position.set(2.4, 2.2, -20); scene.add(cc); sun.target.position.set(0, 0, 0); sun.position.copy(SUN).multiplyScalar(230); const tmo = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping; cc.update(renderer, scene); renderer.toneMapping = tmo; const ce = pmrem.fromCubemap(rt.texture).texture; carEnv = ce; setCar(save.car); glass = buildGlass(scene, A.play); const bt = performance.now(); bendScene(true); console.log('bend', Math.round(performance.now() - bt) + ' ms');
  net = startNet({ scene, car, save, toast, bump, play: A.play, build: id => { const m = modelOf(id, true); m.root.traverse(q => { if (q.isMesh) { q.material.envMap = carEnv; } }); noWarp(m.root); return m; }, yaw: a => new THREE.Quaternion().setFromAxisAngle(YAX, -a), get paintMat() { return paintMat; }, nitroOn: () => !!inp.nitro, onlineChanged: () => drawPlayers(), extra: () => ({ rq: race.rq, rc: race.rc }), myName: () => { if (location.hostname.endsWith('vercel.app') || location.hostname === 'localhost') { try { return localStorage.getItem('skybound_name') || null; } catch { } } return null; } }); scene.remove(cc); carObj.visible = true;
  state = 'title'; $('load').hidden = true; show('title'); if (save.earned) { $('go').textContent = 'Keep driving'; $('stat').textContent = `${usd(save.money)} in the bank. Best combo ${usd(save.best)}.`; } prev = performance.now(); if (!location.hash.includes('manual')) requestAnimationFrame(frame); else manual = true;
}
window.game = { car, L, keys, press, lift, advance, draw, play, shop, pause, respawn, toggleFly, get net() { return net; }, race, askRace, browse, shiftGear, setManual, get glass() { return glass; }, traffic, renderer, scene, camera, sun, save, combo, composer, get state() { return state; }, set cam(v) { camMode = v; }, camPos, dirV, composer, sky, lens };
boot().catch(e => { console.error(e); $('lbl').textContent = 'This game could not start. It needs a browser with WebGL 2. Try updating your browser or another device.'; });
