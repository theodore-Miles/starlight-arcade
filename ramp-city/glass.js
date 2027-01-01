// Shop windows that crack, then shatter, when something hits them.
import * as THREE from 'three';
import { GLSL } from './warp.js';
import * as L from './layout.js';
const H = [.33, 3.31], UNIT = [24 / 512, 330 / 512]; // where the window sits in each shop front (see tex/shop_c)

// which window is at this point on this wall? n is the wall's outward direction
function findWindow(s, n, x, z) {
  let b = s.b, w, d, cx, cz, count;
  if (b) { if (!b.shop || b.y0) return null; w = b.w + .3; d = b.d + .3; cx = b.x; cz = b.z; }
  else if (s.edge) { const alongX = Math.abs(n[2]) > .5, c = Math.floor(((alongX ? x : z) + L.SIZE + 38) / 28) * 28 - L.SIZE - 24, o = L.SIZE + 26; w = d = 28.2; count = 5; cx = alongX ? c : -n[0] * o; cz = alongX ? -n[2] * o : c; }
  else return null;
  // each wall's shop fronts run left to right as seen from the street
  const len = Math.abs(n[2]) > .5 ? w : d, dir = n[2] > .5 ? [1, 0] : n[2] < -.5 ? [-1, 0] : n[0] > .5 ? [0, -1] : [0, 1], units = count || Math.max(1, Math.round(len / 6)), size = len / units;
  const t = (x - cx) * dir[0] + (z - cz) * dir[1] + len / 2; let best = null;
  for (let k = 0; k < units; k++) { const a = (k + UNIT[0]) * size, e = (k + UNIT[1]) * size, dist = Math.max(a - t, t - e, 0); if (dist < 1.1 && (!best || dist < best.dist)) best = { dist, k, a, e }; }
  if (!best) return null; const mid = (best.a + best.e) / 2 - len / 2, off = (n[2] ? d : w) / 2 + .025;
  return { key: [Math.round(cx), Math.round(cz), n[0], n[2], best.k].join(), x: cx + dir[0] * mid + n[0] * off, z: cz + dir[1] * mid + n[2] * off, w: best.e - best.a, n, hit: Math.max(-.48, Math.min(.48, (t - (best.a + best.e) / 2) / (best.e - best.a))) };
}

function crackTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 1024; const x = c.getContext('2d'), rays = []; x.lineCap = 'round'; const R = Math.random;
  for (let i = 0; i < 25; i++) { let a = i / 25 * 6.283 + (R() - .5) * .2, r = 0, p = [[512, 512]]; const end = 230 + R() * 290; while (r < end) { r += 16 + R() * 34; a += (R() - .5) * .13; p.push([512 + Math.cos(a) * r, 512 + Math.sin(a) * r]); } rays.push(p); }
  const line = (p, w, al) => { for (const [o, s] of [[1.6, `rgba(10,20,24,${al * .6})`], [0, `rgba(235,248,250,${al})`]]) { x.strokeStyle = s; x.lineWidth = w; x.beginPath(); p.forEach((q, i) => i ? x.lineTo(q[0] + o, q[1] + o) : x.moveTo(q[0] + o, q[1] + o)); x.stroke(); } };
  rays.forEach(p => { for (let i = 1; i < p.length; i++) line([p[i - 1], p[i]], Math.max(.8, 3.4 - i * .22), .95 - i * .03); if (R() < .6) { const m = p[Math.floor(p.length * .5)], a = R() * 6.28; line([m, [m[0] + Math.cos(a) * 60, m[1] + Math.sin(a) * 60]], 1, .7); } });
  for (let k = 1; k < 9; k++) for (let i = 0; i < 25; i++) if (R() < .86 - k * .07) { const a = rays[i][k], b = rays[(i + 1) % 25][k]; if (a && b) line([a, [(a[0] + b[0]) / 2 + (512 - (a[0] + b[0]) / 2) * .05, (a[1] + b[1]) / 2 + (512 - (a[1] + b[1]) / 2) * .05], b], 1.6, .8 - k * .05); }
  const g = x.createRadialGradient(512, 512, 4, 512, 512, 120); g.addColorStop(0, 'rgba(240,250,252,.95)'); g.addColorStop(.35, 'rgba(225,240,244,.4)'); g.addColorStop(1, 'rgba(225,240,244,0)'); x.fillStyle = g; x.fillRect(380, 380, 264, 264);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
// a broken window looks into a real-looking room: the ray through each pixel is followed to the shop's walls
const ROOM = {
  vertexShader: GLSL + 'uniform vec2 size; varying vec3 p, eye; void main(){ p=vec3(position.xy*size,0.); vec4 w=modelMatrix*vec4(p,1.); vec2 d=warpD(w.xz); eye=(inverse(modelMatrix)*vec4(cameraPosition-vec3(d.x,0.,d.y),1.)).xyz; w.xz+=d; gl_Position=projectionMatrix*viewMatrix*w; }',
  fragmentShader: `uniform vec2 size, hit; uniform float seed; varying vec3 p, eye;
  float h1(float n){return fract(sin(n*91.7+seed)*4375.5);} float h2(vec2 v){return fract(sin(dot(v,vec2(127.1,311.7))+seed)*43758.5);}
  float jag(float t){ float i=floor(t), f=fract(t); return mix(.02,h1(i),1.-abs(f*2.-1.)); }
  void main(){ vec3 d=normalize(p-eye), lo=vec3(-size.x*.5-.6,-size.y*.5-.25,-5.), hi=vec3(size.x*.5+.9,size.y*.5+.35,0.);
    vec3 t=max((lo-p)/d,(hi-p)/d); float k=min(t.x,min(t.y,t.z)); vec3 q=p+d*k; vec3 c; float shade=mix(1.,.4,-q.z/5.)*.5;
    if(k==t.z){ vec2 g=vec2(q.x*4.5,(q.y-lo.y)*2.); vec2 id=floor(g), f=fract(g); float tall=.35+.5*h2(id); c=vec3(.16,.11,.07); if(f.y<.07) c=vec3(.34,.24,.15); else if(f.y<tall&&f.x>.1&&f.x<.92) c=.12+.5*vec3(h2(id+3.),h2(id+7.),h2(id+11.)); shade=.5; }
    else if(k==t.y){ if(d.y<0.){ vec2 g=floor(q.xz*1.6); c=mix(vec3(.30,.27,.23),vec3(.22,.20,.17),mod(g.x+g.y,2.)); c+=.35*step(.93,h2(floor(q.xz*13.)))*smoothstep(-2.6,0.,q.z); } else { c=vec3(.4,.38,.34); if(abs(fract(q.x*.55)-.5)<.07&&fract(q.z*.5)<.8) { c=vec3(3.,2.5,1.8); shade=1.; } } }
    else c=vec3(.46,.40,.32)*(.8+.2*step(.04,fract(q.y*1.3)));
    vec2 e=size*.5-abs(p.xy); float lim=e.x<e.y? jag(p.y*3.3+9.*step(0.,p.x))*.46 : jag(p.x*3.1+31.*step(0.,p.y))*(p.y>0.?.62:.3); float edge=min(e.x,e.y); c*=shade;
    if(edge<lim){ float rim=smoothstep(.035,.0,lim-edge); c=mix(c,vec3(.30,.39,.43),.5)+rim*vec3(.5,.6,.62); }
    c*=.55+.45*smoothstep(0.,.1,edge); gl_FragColor=vec4(c,1.); }`
};
export function buildGlass(scene, play) {
  const tex = crackTexture(), plane = new THREE.PlaneGeometry(1, 1), broken = new Map(), FULL = H[1] - H[0], N = 240;
  const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([-.5, -.4, 0, .5, -.3, 0, .05, .6, 0, -.5, -.4, 0, .05, .6, 0, -.35, .25, 0], 3)); tri.computeVertexNormals();
  const bits = new THREE.InstancedMesh(tri, new THREE.MeshStandardMaterial({ color: 0xbfd6da, roughness: .04, metalness: .65, side: 2, transparent: true, opacity: .72 }), N), list = []; bits.frustumCulled = false; scene.add(bits); let at = 0, live = 0; const o = new THREE.Object3D(); o.scale.setScalar(0); o.updateMatrix(); for (let i = 0; i < N; i++) { list.push({ t: 0 }); bits.setMatrixAt(i, o.matrix); }
  const shards = (f, n, v) => { for (let i = 0; i < n; i++) { const q = list[at = (at + 1) % N], a = (Math.random() - .5) * f.w, dx = -f.n[2] * -1, dz = -f.n[0], s = .05 + Math.random() ** 2 * .32; Object.assign(q, { t: 9 + Math.random() * 5, x: f.x + dx * a + f.n[0] * .1, y: H[0] + Math.random() * FULL, z: f.z + dz * a + f.n[2] * .1, vx: f.n[0] * Math.random() * 4 + v[0] * .14 * Math.random() + (Math.random() - .5) * 2, vy: Math.random() * 2.5, vz: f.n[2] * Math.random() * 4 + v[2] * .14 * Math.random() + (Math.random() - .5) * 2, r: [Math.random() * 6, Math.random() * 6, Math.random() * 6], w: [Math.random() * 14 - 7, Math.random() * 14 - 7, Math.random() * 14 - 7], s }); } live = 15; };
  const place = (m, f) => { m.position.set(f.x, (H[0] + H[1]) / 2 + .1, f.z); m.rotation.y = Math.atan2(f.n[0], f.n[2]); scene.add(m); };
  const repair = k => { const f = broken.get(k); f.meshes.forEach(m => { scene.remove(m); m.material.map && m.material !== f.keep && m.material.map !== tex && m.material.map.dispose(); m.material.dispose(); if (m.geometry !== plane) m.geometry.dispose(); }); broken.delete(k); };
  return {
    broken,
    // returns 'crack', 'smash' or null
    hit(solid, n, x, y, z, force, v) {
      if (y > 3.6 || force < 2) return null; const f = findWindow(solid, n, x, z); if (!f) return null; const old = broken.get(f.key); if (old?.state === 'smash') return null;
      if (force < 8 && !old) {
        // the crack picture is centred on the point of impact
        const g = plane.clone(), uv = g.attributes.uv, span = 4.2, cy = .75 - FULL / 2; for (let i = 0; i < 4; i++) { const px = (uv.getX(i) - .5) * f.w, py = (uv.getY(i) - .5) * FULL; uv.setXY(i, .5 + (px - f.hit * f.w) / span, .5 + (py - cy) / span); }
        const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, color: 0xc8d4d6, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); m.scale.set(f.w, FULL, 1); place(m, f); broken.set(f.key, { ...f, state: 'crack', meshes: [m], at: performance.now() }); shards(f, 5, v); play('crack'); return 'crack';
      }
      if (old && performance.now() - old.at < 350) return null; if (old) repair(f.key);
      const m = new THREE.Mesh(plane, new THREE.ShaderMaterial({ ...ROOM, uniforms: { size: { value: new THREE.Vector2(f.w, FULL) }, hit: { value: new THREE.Vector2() }, seed: { value: Math.random() * 40 } } })); m.frustumCulled = false; place(m, f);
      broken.set(f.key, { ...f, state: 'smash', meshes: [m], at: performance.now() }); shards(f, 75, v); play('glass');
      if (broken.size > 40) repair(broken.keys().next().value); return 'smash';
    },
    update(dt) { if (live <= 0) return; live -= dt; list.forEach((q, i) => { if (q.t > 0) { q.t -= dt; q.vy -= 10 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; const g = L.ground(q.x, q.z, .6).h + .03; if (q.y < g) { q.y = g; if (q.vy < -2) q.vy *= -.22; else { q.vy = 0; q.r[0] = -Math.PI / 2; q.r[1] = 0; q.w = [0, 0, 0]; } q.vx *= .75; q.vz *= .75; } for (let k = 0; k < 3; k++) q.r[k] += q.w[k] * dt; } o.position.set(q.x || 0, q.y || 0, q.z || 0); o.rotation.set(...(q.r || [0, 0, 0])); o.scale.setScalar(q.t > 0 ? q.s * Math.min(1, q.t) : 0); o.updateMatrix(); bits.setMatrixAt(i, o.matrix); }); bits.instanceMatrix.needsUpdate = true; }
  };
}
