// All sound is made here with the Web Audio API: engine, tyres, wind, crashes, cash and music.
let ac, sfx, mus, master, eng, noiseBuf, loops = {}, muted = false, next = 0, step = 0;
export function startAudio() {
  if (ac) { ac.resume(); return; }
  ac = new (window.AudioContext || window.webkitAudioContext)();
  const comp = ac.createDynamicsCompressor(); master = ac.createGain(); master.gain.value = muted ? 0 : .9; master.connect(comp).connect(ac.destination);
  sfx = ac.createGain(); sfx.connect(master); mus = ac.createGain(); mus.gain.value = .3; mus.connect(master);
  const sr = ac.sampleRate; noiseBuf = ac.createBuffer(1, sr * 2, sr); const nd = noiseBuf.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
  // engine: eight uneven firing pulses per loop, pitched by revs
  const len = Math.floor(sr / 12), b = ac.createBuffer(1, len, sr), d = b.getChannelData(0), gap = [0, .118, .252, .374, .5, .631, .747, .872], amp = [1, .8, .95, .72, .9, .84, 1, .7];
  for (let i = 0; i < len; i++) for (let k = 0; k < 8; k++) { const t = ((i / len - gap[k] + 1) % 1) * len / sr; d[i] += amp[k] * Math.exp(-t * 190) * (Math.sin(t * 2 * Math.PI * 92) + .5 * Math.sin(t * 2 * Math.PI * 231) + .25 * nd[i] * Math.exp(-t * 300)); }
  eng = ac.createBufferSource(); eng.buffer = b; eng.loop = true; const ws = ac.createWaveShaper(), c = new Float32Array(257); for (let i = 0; i < 257; i++) c[i] = Math.tanh((i - 128) / 128 * 2.6); ws.curve = c;
  eng.f = ac.createBiquadFilter(); eng.f.type = 'lowpass'; eng.f.frequency.value = 700; eng.g = ac.createGain(); eng.g.gain.value = 0; eng.connect(ws).connect(eng.f).connect(eng.g).connect(sfx); eng.start();
  const loop = (n, type, f, q) => { const s = ac.createBufferSource(); s.buffer = noiseBuf; s.loop = true; const fl = ac.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const g = ac.createGain(); g.gain.value = 0; s.connect(fl).connect(g).connect(sfx); s.start(0, Math.random()); loops[n] = { g, f: fl }; };
  loop('skid', 'bandpass', 950, 5); loop('wind', 'lowpass', 500, .4); loop('nitro', 'bandpass', 1800, .7); loop('roll', 'lowpass', 160, .5); loop('train', 'lowpass', 140, .8);
  next = ac.currentTime + .1; setInterval(music, 60);
}
const to = (p, v, t = .06) => p.setTargetAtTime(v, ac.currentTime, t);
export function updateAudio(s) { // s: speed, gas, slip, air, nitro, active
  if (!ac) return; const v = Math.abs(s.speed);
  let rpm = .22 + s.rpm * .82; if (s.air) rpm = s.gas ? 1.12 : .6; rpm = Math.max(.24, Math.min(1.15, rpm));
  const on = s.active ? 1 : 0; to(eng.playbackRate, (.55 + rpm * 2.6) * s.tone, .05); to(eng.f.frequency, 380 + rpm * 1500 + (s.gas ? 1500 : 0)); to(eng.g.gain, on * (.1 + .13 * (s.gas ? 1 : .35) + rpm * .05));
  to(loops.skid.g.gain, on * (s.air ? 0 : Math.min(.3, Math.max(0, s.slip - 2.2) * .05))); to(loops.skid.f.frequency, 820 + Math.min(v, 40) * 9); to(loops.wind.g.gain, on * Math.min(.34, v * v * .00011 + (s.air ? .09 : 0))); to(loops.wind.f.frequency, 300 + v * 18); to(loops.nitro.g.gain, on * (s.nitro ? .22 : s.jet ? .1 : 0), .04); to(loops.roll.g.gain, on * (s.air ? 0 : Math.min(.4, v * .011)));
  to(loops.train.g.gain, on * Math.min(.6, (s.train || 0) * .8), .2);
  intensity = s.active ? Math.min(1, v / 45 + (s.air ? .5 : 0)) : 0;
}
export function setMuted(m) { muted = m; if (ac) to(master.gain, m ? 0 : .9, .03); }
export function pauseAudio(p) { if (ac) p ? ac.suspend() : ac.resume(); }
function tone(f, t, dur, type = 'sine', vol = .2, f2, out = sfx) { const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .005); g.gain.exponentialRampToValueAtTime(.0008, t + dur); o.connect(g).connect(out); o.start(t); o.stop(t + dur + .02); }
function noise(t, dur, type, f, f2, vol, q = .8, out = sfx) { const s = ac.createBufferSource(), g = ac.createGain(), b = ac.createBiquadFilter(); s.buffer = noiseBuf; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(f2, t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0008, t + dur); s.connect(b).connect(g).connect(out); s.start(t, Math.random()); s.stop(t + dur + .02); }
export function play(n, a = 1) {
  if (!ac) return; const t = ac.currentTime, r = .95 + Math.random() * .1;
  if (n === 'cash') { tone(1320 * r, t, .12, 'triangle', .16); tone(1760 * r, t + .06, .3, 'triangle', .16); noise(t, .05, 'highpass', 5000, 8000, .06); }
  if (n === 'land') { tone(95 * r, t, .22, 'sine', .5 * a, 34); noise(t, .18, 'lowpass', 900, 120, .4 * a); noise(t + .02, .22, 'bandpass', 1500, 900, .12 * a, 3); }
  if (n === 'crash') { tone(120 * r, t, .3, 'sine', .55 * a, 30); noise(t, .45, 'lowpass', 3800, 160, .6 * a); for (let i = 0; i < 5; i++) tone((500 + Math.random() * 2400), t + i * .018, .25 + Math.random() * .25, 'triangle', .05 * a); if (a > .6) for (let i = 0; i < 9; i++) tone(3000 + Math.random() * 4000, t + .05 + Math.random() * .4, .08, 'sine', .035); }
  if (n === 'smash') { noise(t, .14, 'bandpass', 900 * r, 300, .5); tone(220 * r, t, .12, 'triangle', .2, 90); }
  if (n === 'trick') [523, 659, 784, 1047].forEach((f, i) => tone(f, t + i * .06, .25, 'square', .05));
  if (n === 'bank') { [784, 988, 1175, 1568].forEach((f, i) => tone(f, t + i * .055, .35, 'triangle', .13)); for (let i = 0; i < 8; i++) noise(t + .1 + i * .035, .03, 'highpass', 6000, 7000, .07); }
  if (n === 'fail') [330, 294, 247].forEach((f, i) => tone(f, t + i * .13, .3, 'sawtooth', .05));
  if (n === 'shift') { noise(t, .05, 'bandpass', 2200, 1400, .25, 2); tone(170, t + .02, .07, 'square', .07, 90); noise(t + .05, .12, 'lowpass', 1400, 300, .22); }
  if (n === 'crack') { noise(t, .06, 'highpass', 3500, 5000, .5); for (let i = 0; i < 6; i++) tone(2600 + Math.random() * 3000, t + i * .03 * Math.random() * 2, .07, 'triangle', .07); }
  if (n === 'glass') { noise(t, .5, 'highpass', 2500, 6500, .55); noise(t + .04, .9, 'bandpass', 6000, 4200, .25, 1.5); for (let i = 0; i < 34; i++) tone(2200 + Math.random() * 5200, t + Math.random() ** 2 * 1.3, .05 + Math.random() * .16, 'sine', .05); }
  if (n === 'fly') { tone(220, t, .7, 'sawtooth', .06, 880); noise(t, .8, 'bandpass', 500, 3200, .3, 1); }
  if (n === 'land2') { tone(700, t, .5, 'sawtooth', .05, 200); noise(t, .5, 'bandpass', 2400, 500, .2, 1); }
  if (n === 'splash') { noise(t, .9, 'lowpass', 2600, 200, .7, .6); tone(90, t, .5, 'sine', .4, 40); for (let i = 0; i < 14; i++) tone(300 + Math.random() * 700, t + .15 + Math.random() * .8, .08, 'sine', .06, 900); }
  if (n === 'horn') { tone(392, t, .4, 'square', .07 * a); tone(494, t, .4, 'square', .06 * a); tone(392, t + .45, .3, 'square', .06 * a); tone(494, t + .45, .3, 'square', .05 * a); }
  if (n === 'beep') tone(660, t, .25, 'square', .09);
  if (n === 'beepgo') { tone(1320, t, .6, 'square', .1); tone(990, t, .6, 'square', .06); }
  if (n === 'trainhorn') { for (const f of [233, 294, 349]) tone(f, t, 1.3, 'sawtooth', .05); for (const f of [233, 294, 349]) tone(f, t + 1.5, .8, 'sawtooth', .05); }
  if (n === 'near') noise(t, .3, 'bandpass', 700, 2400, .3, 1.2);
  if (n === 'click') tone(700, t, .05, 'square', .05);
}
// a slow, driving loop in E minor that fills out with speed
let intensity = 0; const BASS = [41.2, 41.2, 49, 36.7], CH = [[164.8, 196, 246.9], [164.8, 196, 293.7], [196, 246.9, 293.7], [146.8, 185, 220]], LEAD = [0, 7, 10, 7, 12, 10, 7, 3];
function music() {
  if (!ac || ac.state !== 'running') { if (ac) next = Math.max(next, ac.currentTime + .05); return; } const sp = 60 / 112 / 4; if (next < ac.currentTime - .3) next = ac.currentTime + .05;
  while (next < ac.currentTime + .2) { const s = step % 16, bar = Math.floor(step / 16) % 4, t = next, I = intensity;
    if (s % 8 === 0 || (I > .6 && s === 10)) tone(120, t, .2, 'sine', .7, 40, mus); if (s % 8 === 4) noise(t, .15, 'highpass', 1400, 900, .3, .7, mus); if (s % 2 === 0 || I > .7) noise(t, .035, 'highpass', 8000, 9000, s % 4 === 2 ? .16 : .07, .7, mus);
    if ([0, 3, 6, 8, 11, 14].includes(s)) { tone(BASS[bar], t, .24, 'sawtooth', .16, 0, mus); tone(BASS[bar] * 2, t, .2, 'triangle', .28, 0, mus); }
    if (s === 0) CH[bar].forEach(f => tone(f, t, sp * 15, 'triangle', .07, 0, mus)); if (I > .45 && s % 2 === 0) tone(329.6 * Math.pow(2, LEAD[(step / 2 + bar) % 8] / 12), t, .18, 'square', .035 * I, 0, mus);
    step++; next += sp; }
}
