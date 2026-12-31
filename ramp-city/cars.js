// Builds the 3D model for each car in cars-data.js.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { CARS } from './cars-data.js';

// turn a side outline [[z, y], ...] into a solid of the given width with soft edges; taper narrows it above y0
function side(pts, width, bevel = .05, taper = 0, y0 = 0) {
  const s = new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], p[1]))), g = new THREE.ExtrudeGeometry(s, { depth: width - bevel * 2, bevelSize: bevel, bevelThickness: bevel, bevelOffset: -bevel, bevelSegments: 4, steps: 1 });
  g.translate(0, 0, -width / 2 + bevel); g.rotateY(-Math.PI / 2); const p = g.attributes.position;
  if (taper) for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) * (1 - Math.max(0, p.getY(i) - y0) * taper));
  g.deleteAttribute('uv'); g.computeVertexNormals(); return toCreasedNormals(g, .7);
}
const arch = (cz, cy, r, yb) => { const a = Math.asin(Math.max(-1, Math.min(1, (yb - cy) / r))), o = []; for (let i = 0; i <= 14; i++) { const t = Math.PI - a + (2 * a - Math.PI) * i / 14; o.push([cz + Math.cos(t) * r, cy + Math.sin(t) * r]); } return o; };
const flare = (cz, cy, r, yb, w) => { const a = arch(cz, cy, r, yb), b = arch(cz, cy, r + .09, yb).reverse(); return side([...a, ...b], w, .015); };
const box = (w, h, d, x, y, z, r = .02) => new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.1, h / 2.1, d / 2.1)).translate(x, y, z);
const tube = (r, len, x, y, z, axis = 'z') => { const g = new THREE.CylinderGeometry(r, r, len, 20); if (axis === 'z') g.rotateX(Math.PI / 2); if (axis === 'x') g.rotateZ(Math.PI / 2); return g.translate(x, y, z); };
// flat glass panel across the car between two [z, y] points
function pane(a, b, wa, wb) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-wa, a[1], a[0], wa, a[1], a[0], wb, b[1], b[0], -wb, b[1], b[0]], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.computeVertexNormals(); return g; }

export function makeCarBuilder(M, bodyParts, wheelParts) {
  const solid = g => { const o = new THREE.BufferGeometry(); for (const n of ['position', 'normal']) { const a = g.attributes[n], f = new Float32Array(a.count * 3); for (let i = 0; i < a.count; i++) f.set([a.getX(i), a.getY(i), a.getZ(i)], i * 3); o.setAttribute(n, new THREE.BufferAttribute(f, 3)); } o.setIndex(g.index); return o; };
  const std = o => new THREE.MeshStandardMaterial(o), lamp = std({ color: 0xffffff, emissive: 0xfff2d8, emissiveIntensity: 2 }), chrome = std({ color: 0xcfd2d4, roughness: .18, metalness: 1 }), plastic = std({ color: 0x141516, roughness: .7 }), seam = std({ color: 0x050505, roughness: .9 }), amber = std({ color: 0xc05a08, emissive: 0xff6a00, emissiveIntensity: .3 }), glass = std({ color: 0x0a0e10, roughness: .04, metalness: .35, side: 2 }), white = std({ color: 0xe9e9e4, roughness: .35 }), spring = std({ color: 0xd8b010, roughness: .4 }), jet = std({ color: 0x0a1820, emissive: 0x55ccff, emissiveIntensity: 0 });
  function wheelMesh(sx, s, rim) { const g = new THREE.Group(); for (const [geo, mat] of wheelParts) { const m = new THREE.Mesh(geo, rim && mat === M.Rim1 ? rim : mat); m.castShadow = true; g.add(m); } g.scale.set(sx, s, s); return g; }
  const build = {
    // the scanned sports car, optionally reshaped by fn(x, y, z)
    shaped(g, fn) { for (const [geo, mat] of bodyParts) { let q = geo; if (fn) { q = geo.clone(); const p = q.attributes.position; for (let i = 0; i < p.count; i++) p.setXYZ(i, ...fn(p.getX(i), p.getY(i), p.getZ(i))); q.computeVertexNormals(); } g.add(new THREE.Mesh(q, mat)); } },
    gt(g) { this.shaped(g); },
    rally(g, A) {
      this.shaped(g, (x, y, z) => [x * 1.02, y + .13, z]);
      A(box(1.16, .07, .1, 0, 1.37, .28), plastic); for (const x of [-.42, -.14, .14, .42]) { A(tube(.1, .1, x, 1.43, .34), plastic); A(tube(.085, .02, x, 1.43, .4), lamp); }
      for (const s of [-1, 1]) { A(box(.02, .34, .34, s * .98, .34, -1.78), M.Brakelight); A(box(.05, .28, .34, s * .62, 1.33, -1.72), plastic); A(box(.07, .05, 2.1, s * 1.03, .34, .1), plastic); } A(box(1.5, .04, .4, 0, 1.46, -1.78), M.paint); A(box(.36, .1, .62, 0, 1.4, -.35, .05), M.paint); A(box(1.15, .04, .5, 0, .22, 2.28), chrome);
    },
    longtail(g, A) {
      this.shaped(g, (x, y, z) => [x * (z < -1.3 ? 1 - (-1.3 - z) * .05 : 1), y * (y > .6 ? .97 : 1), z < -1.3 ? z + (z + 1.3) * .62 : z]);
      for (const s of [-1, 1]) { A(box(.035, .42, .3, s * .62, 1.04, -2.1), plastic); A(box(.03, .3, .62, s * 1.02, 1.24, -2.22), M.paint); A(box(.25, .03, .5, s * .86, .24, 2.2), plastic); } A(box(2.04, .045, .46, 0, 1.25, -2.2), M['Paint 2 Carmine']); A(box(1.95, .035, .2, 0, 1.33, -2.42), M['Paint 2 Carmine']); A(box(1.7, .035, .42, 0, .13, 2.28), plastic); A(box(.05, .34, .95, 0, 1.18, -1.15, .02), M.paint); for (const s of [-1, 1]) A(box(.06, .04, 2.4, s * 1.02, .16, .1), plastic);
    },
    ridge(g, A) {
      const c = CARS.ridge, yb = .52, w = 1.88, k = .1, t = y => 1 - Math.max(0, y - 1.28) * k;
      A(side([[-2.15, yb], ...arch(c.wr, c.r, .55, yb), ...arch(c.wf, c.r, .55, yb), [2.12, yb], [2.2, .74], [2.2, 1.18], [2.1, 1.27], [.9, 1.33], [-2.15, 1.33], [-2.2, 1.25]], w, .05), M.paint);
      A(side([[.98, 1.27], [.64, 1.95], [.52, 2.0], [-2.04, 2.0], [-2.14, 1.94], [-2.18, 1.27]], w - .04, .05, k, 1.28), M.paint);
      for (const q of [[[.76, 1.37], [.5, 1.86], [-.16, 1.86], [-.16, 1.37]], [[-.28, 1.37], [-.28, 1.86], [-1.06, 1.86], [-1.06, 1.37]], [[-1.18, 1.37], [-1.18, 1.86], [-1.96, 1.86], [-1.96, 1.37]]]) A(side(q, w + .0, .012, k, 1.28), glass);
      A(pane([.985, 1.34], [.7, 1.9], .8, .76), glass); A(pane([-2.195, 1.38], [-2.16, 1.86], -.72, -.69), glass);
      A(box(1.4, .6, 4.1, 0, .72, 0), plastic); for (const z of [c.wf, c.wr]) A(flare(z, c.r, .55, yb, w + .13), plastic);
      A(box(1.96, .2, .24, 0, .62, 2.22, .05), plastic); A(box(1.96, .2, .2, 0, .62, -2.24, .05), plastic); A(box(1.0, .3, .05, 0, 1.0, 2.2), seam); for (let i = 0; i < 4; i++) A(box(.96, .025, .04, 0, .9 + i * .068, 2.225), chrome);
      for (const s of [-1, 1]) { A(tube(.15, .07, s * .7, 1.0, 2.2), chrome); A(tube(.125, .03, s * .7, 1.0, 2.235), lamp); A(box(.16, .07, .1, s * .74, 1.32, 1.9), amber); A(box(.13, .3, .05, s * .84, 1.0, -2.2), M.Brakelight); A(box(.2, .16, .1, s * 1.04, 1.42, .78, .04), plastic); A(box(.05, .05, 2.3, s * .7, 2.07, -.8), plastic); A(box(.09, .06, 1.7, s * 1.0, .5, .03), plastic); for (const z of [.82, -.22, -1.12]) A(box(.012, .66, .016, s * .941, .98, z), seam); for (const z of [-.02, -.95]) A(box(.03, .035, .17, s * .95, 1.22, z), plastic); }
      for (let i = 0; i < 5; i++) A(box(1.45, .035, .05, 0, 2.09, .2 - i * .5), plastic); const sp = wheelMesh(1.05, 1.0); sp.rotation.y = Math.PI / 2; sp.position.set(.1, 1.08, -2.33); g.add(sp);
    },
    van(g, A) {
      const c = CARS.van, yb = .36, w = 2, k = .05;
      A(side([[-2.5, yb], ...arch(c.wr, c.r, .47, yb), ...arch(c.wf, c.r, .47, yb), [2.48, yb], [2.58, .6], [2.52, 1.08], [2.3, 1.2], [1.72, 1.33], [1.1, 2.22], [.8, 2.36], [-2.4, 2.38], [-2.56, 2.22]], w, .08, k, 1.2), M.paint);
      A(side([[1.5, 1.4], [1.0, 2.1], [.42, 2.1], [.42, 1.4]], w + .012, .012, k, 1.2), glass); A(pane([1.76, 1.36], [1.18, 2.17], .88, .82), glass); A(pane([-2.575, 1.45], [-2.565, 2.1], -.78, -.76), glass);
      A(box(1.5, .5, 4.7, 0, .58, 0), plastic); A(box(2.04, .2, .2, 0, .46, 2.52, .05), plastic); A(box(2.04, .2, .14, 0, .44, -2.54, .05), plastic); A(box(1.0, .2, .04, 0, .84, 2.555), seam); A(box(.014, 1.6, .02, 0, 1.3, -2.572), seam);
      for (const s of [-1, 1]) { A(box(.4, .22, .08, s * .74, .92, 2.53, .04), lamp); A(box(.12, .55, .05, s * .9, 1.15, -2.56), M.Brakelight); A(box(.14, .3, .12, s * 1.1, 1.5, 1.42, .04), plastic); A(box(.014, .07, 3.1, s * .998, .84, -.6), plastic); for (const z of [.3, -1.0, 1.42]) A(box(.012, z > 1 ? .8 : 1.5, .018, s * 1.0, z > 1 ? .95 : 1.28, z), seam); A(box(.03, .04, .2, s * 1.005, 1.16, .48), plastic); }
    },
    roadster(g, A) {
      const c = CARS.roadster, yb = .3, w = 1.92, seat = M['Interior 3 Carmine'];
      A(side([[-2.08, yb], ...arch(c.wr, c.r, .46, yb), ...arch(c.wf, c.r, .46, yb), [2.18, yb], [2.3, .44], [2.27, .6], [1.6, .72], [.62, .84], [-.9, .86], [-1.75, .86], [-2.08, .74], [-2.14, .5]], w, .07, .35, .5), M.paint);
      A(box(1.5, .3, 4.0, 0, .42, 0), plastic); A(box(1.32, .04, 1.45, 0, .87, -.18, .02), M['Interior 1']);
      for (const s of [-1, 1]) {
        A(box(.46, .12, .5, s * .33, .93, -.12, .05), seat); A(new RoundedBoxGeometry(.46, .55, .13, 3, .05).rotateX(.28).translate(s * .33, 1.16, -.48), seat);
        A(side([[-.52, .86], [-.62, 1.14], [-.82, 1.2], [-1.75, .87]], .38, .04).translate(s * .33, 0, 0), M.paint);
        A(box(.34, .08, .12, s * .68, .6, 2.2, .03), lamp); A(box(.42, .07, .05, s * .62, .68, -2.12), M.Brakelight); A(box(.03, .16, .55, s * .975, .52, -.65), seam);
        A(tube(.13, .32, s * .38, .5, -2.1), chrome); A(tube(.1, .04, s * .38, .5, -2.27), jet);
      }
      A(pane([.62, .86], [.3, 1.22], .8, .72), glass); A(box(1.46, .035, .04, 0, 1.22, .3), plastic);
      A(new THREE.TorusGeometry(.16, .025, 8, 24).rotateX(-.35).translate(.33, 1.03, .22), plastic);
      // folding wings with navigation lights: red on the left, green on the right
      const wings = []; for (const s of [-1, 1]) { const pv = new THREE.Group(), sh = new THREE.Shape([[0, .6], [2.1, -.05], [2.1, -.42], [0, -.78]].map(p => new THREE.Vector2(...p)));
        const m = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: .05, bevelEnabled: false }).rotateX(Math.PI / 2), M.paint); m.castShadow = true; pv.add(m);
        const nav = new THREE.Mesh(new THREE.BoxGeometry(.06, .06, .3).translate(2.12, -.02, -.22), std({ color: 0x111111, emissive: s > 0 ? 0xff2010 : 0x20ff50, emissiveIntensity: 3 })); pv.add(nav);
        pv.position.set(s * .9, .5, -.35); pv.userData.s = s; g.add(pv); wings.push(pv); }
      g.userData = { wings, jet };
    },
    monster(g, A) {
      const c = CARS.monster, up = .82, yb = .5 + up, w = 1.96, Y = p => p.map(([z, y]) => [z, y + up]), ar = .72, cy = yb - .02;
      A(side([[-2.4, yb + .05], ...arch(c.wr, cy, ar * .8, yb), ...arch(c.wf, cy, ar * .8, yb), [2.3, yb + .05], [2.42, .78 + up], [2.4, 1.14 + up], [2.2, 1.24 + up], [.95, 1.32 + up], [-2.4, 1.28 + up]], w, .07), M.paint);
      A(side(Y([[1.0, 1.24], [.5, 1.84], [.34, 1.89], [-.5, 1.89], [-.62, 1.82], [-.68, 1.24]]), w - .1, .06, .14, 1.28 + up), M.paint); A(side(Y([[.72, 1.36], [.36, 1.76], [-.48, 1.76], [-.48, 1.36]]), w - .08, .012, .14, 1.28 + up), glass); A(pane([1.0, 1.3 + up], [.55, 1.82 + up], .84, .78), glass); A(pane([-.69, 1.34 + up], [-.63, 1.8 + up], -.78, -.74), glass);
      A(box(1.62, .03, 1.5, 0, 1.29 + up, -1.55), seam); A(box(1.2, .5, 4.2, 0, .55 + up, 0), plastic); for (const s of [-1, 1]) A(box(.16, .2, 4.3, s * .45, .95, 0), M.Mechanical);
      for (const z of [c.wf, c.wr]) { A(tube(.11, 2.1, 0, c.r, z, 'x'), M.Mechanical); A(new THREE.SphereGeometry(.24, 18, 12).translate(0, c.r, z), M.Mechanical); for (const s of [-1, 1]) { A(tube(.05, .75, s * .72, 1.25, z - .2, 'y'), chrome); for (let i = 0; i < 6; i++) A(new THREE.TorusGeometry(.1, .022, 8, 18).rotateX(Math.PI / 2).translate(s * .72, 1.0 + i * .09, z - .2), spring); A(flare(z, cy, ar * .8, yb, w + .1), plastic); } }
      A(box(1.1, .3, .06, 0, 1.0 + up, 2.4), seam); for (let i = 0; i < 6; i++) A(box(.04, .28, .05, -.45 + i * .18, 1.0 + up, 2.43), chrome); A(tube(.07, 1.8, 0, .68 + up, 2.52, 'x'), chrome);
      for (const s of [-1, 1]) { A(box(.3, .2, .08, s * .76, 1.02 + up, 2.39, .04), lamp); A(box(.13, .34, .05, s * .86, 1.0 + up, -2.39), M.Brakelight); A(tube(.06, 1.5, s * .62, 1.45 + up, -.82, 'y'), chrome); A(tube(.045, .75, s * .72, 1.62 + up, -.82, 'y'), plastic); A(box(.18, .16, .1, s * 1.02, 1.42 + up, .72, .04), plastic); for (const z of [.82, -.52]) A(box(.012, .62, .016, s * .981, .98 + up, z), seam); }
      for (const x of [-.48, -.16, .16, .48]) { A(tube(.11, .12, x, 2.0 + up, .1), plastic); A(tube(.09, .02, x, 2.0 + up, .17), lamp); } A(box(.6, .16, .7, 0, 1.36 + up, 1.5, .06), plastic);
    }
  };
  const cache = {};
  return (id, fresh) => {
    if (cache[id] && !fresh) return cache[id]; const c = CARS[id], root = new THREE.Group(), body = new THREE.Group(), wheels = []; body.position.y = -(c.ride - .05); root.add(body);
    build[id](body, (geo, mat) => body.add(new THREE.Mesh(geo, mat))); body.traverse(m => { if (m.isMesh) { m.castShadow = m.material !== M.Glass; m.receiveShadow = true; } });
    const s = c.r / .38, rim = id === 'rally' ? white : id === 'longtail' ? plastic : id === 'monster' ? chrome : null;
    for (const [x, z] of [[c.wx, c.wf], [-c.wx, c.wf], [c.wx, c.wr], [-c.wx, c.wr]]) { const hub = new THREE.Group(), spin = new THREE.Group(), w = wheelMesh(id === 'monster' ? 2.3 : id === 'ridge' ? 1.15 : 1, s, rim); if (x < 0) w.rotation.y = Math.PI; spin.add(w); hub.add(spin); hub.position.set(x, 0, z); root.add(hub); wheels.push({ hub, spin }); }
    const made = { root, wheels, extra: body.userData }; if (!fresh) cache[id] = made; return made;
  };
}
