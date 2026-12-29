// Городской автобус: низкий пол, большие окна, три двери. Марки нет
const glass = { mat: 'glass', color: '#0a0d10', inset: .015, gap: .02 }, parts = {}, box = (z0, z1, y0, y1, r = .06) => [[z0, y0, r], [z1, y0, r], [z1, y1, r], [z0, y1, r]];
const doors = [[4.02, 5.02], [-.6, .6], [-4.1, -3.0]];
for (let i = 0; i < 7; i++) parts[`win l${i}`] = { on: 'body', view: 'left', ...glass, area: box(-4.95 + i * 1.44, -3.63 + i * 1.44, 1.22, 2.3) };
[[-5.1, -4.24], [-2.86, -1.84], [-1.72, -.74], [.74, 1.72], [1.84, 2.86], [2.98, 3.88]].forEach(([a, b], i) => { parts[`win r${i}`] = { on: 'body', view: 'right', ...glass, area: box(a, b, 1.22, 2.3) }; });
doors.forEach(([a, b], i) => { const m = (a + b) / 2; [[a, m - .02], [m + .02, b]].forEach(([p, q], k) => { parts[`door ${i}${k}`] = { on: 'body', view: 'right', ...glass, area: box(p, q, .42, 2.36) }; }); });
export default { name: 'bus', size: [2.9, 2.96, 10.8], parts: {
  body: { mat: 'paint', color: '#1d4f8f', round: .09, bow: .06, crown: .03, side: [[-5.3, .32, .08], [-5.4, .7, .1], [-5.37, 2.7, .3], [-5.1, 2.94, .2], [4.9, 2.94, .2], [5.24, 2.72, .3], [5.38, 1.2, .3], [5.4, .6, .12], [5.3, .28, .08]], front: [[0, .28], [1.18, .28, .08], [1.26, .5, .1], [1.27, 1.4, .5], [1.24, 2.5, .3], [1.08, 2.92, .2], [0, 2.96]], top: [[-5.4, 0], [-5.38, 1.08, .12], [-5.2, 1.26, .14], [0, 1.27, 3], [5.0, 1.25, .3], [5.36, .98, .3], [5.4, 0]] },
  ...parts,
  windscreen: { on: 'body', view: 'front', ...glass, area: [[-1.1, 1.06, .12], [1.1, 1.06, .12], [1.06, 2.42, .16], [-1.06, 2.42, .16]] }, 'back glass': { on: 'body', view: 'back', ...glass, area: [[-.9, 1.5, .1], [.9, 1.5, .1], [.86, 2.3, .1], [-.86, 2.3, .1]] },
  route: { on: 'body', view: 'front', mat: 'lamp', color: '#ffb04a', power: 1.2, h: .004, area: [[-.7, 2.52, .03], [.7, 2.52, .03], [.7, 2.72, .03], [-.7, 2.72, .03]] },
  headlights: { on: 'body', view: 'front', mat: 'glass', color: '#20242a', inset: .01, mirror: true, area: [[.76, .56, .05], [1.12, .58, .05], [1.1, .8, .06], [.8, .78, .05]] }, beam: { use: 'lamp', on: 'body', view: 'front', at: [.94, .68], mirror: true, r: .075, light: 'head' },
  'tail lights': { on: 'body', view: 'back', mat: 'lens', color: '#b3120c', power: 2, byLamp: true, light: 'tail', area: [[1.0, .7, .04], [1.16, .7, .04], [1.16, 1.26, .04], [1.0, 1.26, .04]] }, 'tail lights left': { on: 'body', view: 'back', mat: 'lens', color: '#b3120c', power: 2, byLamp: true, area: [[-1.0, .7, .04], [-1.16, .7, .04], [-1.16, 1.26, .04], [-1.0, 1.26, .04]] },
  engine: { on: 'body', view: 'back', fill: 'mesh', pitch: .05, mat: 'plastic', color: '#101214', area: [[-.8, .55, .04], [.8, .55, .04], [.8, 1.1, .04], [-.8, 1.1, .04]] }, bumper: { on: 'body', view: 'front', mat: 'plastic', color: '#17191c', h: .02, area: [[-1.14, .32, .04], [1.14, .32, .04], [1.14, .48, .04], [-1.14, .48, .04]] },
  sill: { on: 'body', view: 'side', kind: 'trim', w: .1, h: .012, mat: 'plastic', color: '#17191c', line: [[-2.3, .4], [2.5, .4]] }, roof: { mat: 'plastic', color: '#c9cbcc', at: [0, 3.02, -1.2], block: [1.5, .2, 2.6], round: .06 }, mirrors: { mat: 'plastic', color: '#17191c', at: [1.36, 2.1, 5.36], mirror: true, block: [.12, .42, .2], round: .04 },
  wheels: { use: 'wheel', at: [1.09, .48, 3.06], r: .48, w: .28, look: 'spokes' }, 'wheels back': { use: 'wheel', at: [1.09, .48, -2.3], r: .48, w: .28, look: 'spokes' },
} };
