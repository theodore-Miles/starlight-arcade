// Every car you can own and how it drives.
// ride: height of the car's centre. r: wheel size. hx, wf, wr: wheel positions. bar: 0-10 figures shown in the garage.
const base = { accel: 12, top: 52, grip: 1.75, mass: 1, flip: 1, ride: .55, r: .38, hx: .92, wx: .975, wf: 1.49, wr: -1.31, half: .95, zf: 2.3, zr: -2, high: 1.16, cam: 0, tail: [.45, .38, -2.05], pitch: 1 };
export const CARS = {
  gt: { ...base, name: 'Carmine GT', note: 'Balanced and quick. Your first car.', price: 0, bar: [7, 7, 6] },
  van: { ...base, name: 'Courier Van', note: 'Slow, but cash pickups pay double.', price: 3000, accel: 9.5, top: 41, grip: 1.6, mass: 1.7, flip: .92, wx: .9, hx: .88, wf: 1.62, wr: -1.6, half: 1, zf: 2.65, zr: -2.6, high: 2.36, cam: 1.5, tail: [.6, .35, -2.65], pitch: .78, cash: 2, bar: [4, 4, 5] },
  ridge: { ...base, name: 'Ridgeback 4x4', note: 'Grips anywhere and shoves traffic aside.', price: 6000, accel: 11.5, top: 45, grip: 2, mass: 1.8, ride: .66, r: .45, wx: .86, hx: .86, wf: 1.42, wr: -1.38, zf: 2.3, zr: -2.4, high: 2, cam: 1, tail: [.55, .45, -2.2], pitch: .85, bar: [6, 5, 8] },
  rally: { ...base, name: 'Dustline Rally', note: 'Spins and flips faster in the air.', price: 12000, accel: 14, top: 50, grip: 2.1, flip: 1.25, ride: .66, r: .42, tail: [.45, .5, -2.05], high: 1.45, pitch: 1.1, bar: [8, 6, 9] },
  monster: { ...base, name: 'Big Basher', note: 'Monster truck. Smashing things pays triple.', price: 25000, accel: 14, top: 44, grip: 2, mass: 3.2, ride: 1.3, r: .84, wx: 1.22, hx: 1.1, wf: 1.62, wr: -1.5, half: 1.3, zf: 2.5, zr: -2.5, high: 2.75, cam: 3, tail: [.6, 1.2, -2.3], pitch: .7, smash: 3, bar: [8, 5, 8] },
  roadster: { ...base, name: 'Aero Roadster', note: 'Open top and fast. Press F to fold out wings and fly.', price: 50000, accel: 15, top: 60, grip: 2.05, flip: 1.1, ride: .5, r: .36, hx: .9, wx: .93, wf: 1.42, wr: -1.3, zf: 2.25, zr: -2.05, high: 1.1, tail: [.38, .5, -2.15], pitch: 1.15, fly: 1, bar: [9, 9, 8] },
  longtail: { ...base, name: 'Longtail R', note: 'A racing car. The fastest thing in the city.', price: 45000, accel: 17, top: 66, grip: 2.15, flip: 1.05, zr: -2.45, tail: [.4, .36, -2.3], pitch: 1.25, bar: [10, 10, 9] }
};
