// Гонщик: тело из труб с мягкими стыками, шлем и ботинки по чертежам. Поза задаётся точками суставов (метры: вбок, вверх, вперёд).
const RAD = Math.PI / 180;
const mid = (a, b, k = .5) => a.map((v, i) => +(v + (b[i] - v) * k).toFixed(4));

export function rider({ hip, chest, neck, head, shoulder, elbow, hand, knee, ankle, look = 0, suit = '#30333b' }) {
  const thigh = [.095, hip[1] - .01, hip[2] + .02], tilt = [-look, 0, 0], H = head;
  return {
    'rider body': {
      mat: 'leather', color: suit, blend: .05, cell: .011,
      pipe: [hip, mid(hip, chest, .5).map((v, i) => i === 1 ? v + .03 : v), chest, neck], r: [.135, .14, .158, .075], curve: true,
      join: [
        { pipe: [[.1, shoulder[1], shoulder[2]], shoulder, mid(shoulder, elbow), elbow, mid(elbow, hand, .55), hand], r: [.085, .082, .064, .052, .046, .034], bend: .03, mirror: true, blend: .06 },
        { pipe: [thigh, mid(thigh, knee, .45).map((v, i) => i === 1 ? v + .012 : v), knee, mid(knee, ankle, .4), ankle], r: [.112, .1, .072, .066, .048], bend: .05, mirror: true, blend: .06 },
      ],
    },
    // горб на спине, защита на коленях и плечах
    'rider hump': { mat: 'leather', color: suit, at: mid(chest, neck, .35).map((v, i) => i === 1 ? v + .115 : i === 2 ? v - .05 : v), rot: tilt.map(v => v - 18), round: .03, bow: .03, side: [[-.16, -.02, .02], [-.1, .045, .06], [.05, .05, .05], [.13, .0, .02], [.1, -.05], [-.12, -.05]], top: [[-.16, 0], [-.13, .05, .03], [.02, .085], [.1, .06, .03], [.13, 0]] },
    'rider knees': { mat: 'plastic', color: '#c9ccd2', at: [knee[0] + .058, knee[1] - .01, knee[2]], rot: [0, 90, 0], mirror: true, turn: [[.045, -.03], [.045, .008, .01], [.03, .02, .01], [0, .022]], axis: 'along' },
    'rider shoulders': { mat: 'plastic', color: '#c9ccd2', at: [shoulder[0] + .052, shoulder[1] + .038, shoulder[2]], rot: [0, 62, 0], mirror: true, turn: [[.05, -.03], [.05, .008, .01], [.03, .02, .01], [0, .022]], axis: 'along' },
    'rider gloves': { mat: 'leather', color: '#0e0f12', at: [hand[0], hand[1], hand[2]], mirror: true, round: .024, block: [.1, .066, .088] },
    'rider cuffs': { mat: 'leather', color: '#0e0f12', mirror: true, pipe: [mid(hand, elbow, .1), mid(hand, elbow, .42)], r: [.044, .057], flat: true },
    'rider boots': { mat: 'leather', color: '#0e0f12', at: [ankle[0], ankle[1], ankle[2]], mirror: true, round: .022, side: [[-.075, -.075, .02], [.15, -.085, .02], [.185, -.06, .03], [.13, -.012, .04], [.045, .04, .04], [.03, .15, .02], [-.07, .16, .02], [-.075, .02]], wide: .098 },
    helmet: {
      mat: 'paint', color: '#e8e6e0', at: H, rot: tilt, round: .05, bow: .035, crown: .02, cell: .005,
      side: [[-.155, .02], [-.13, .1], [-.06, .148], [.03, .15], [.105, .105], [.138, .03], [.15, -.05, .04], [.135, -.115, .03], [.06, -.125, .03], [-.03, -.108, .03], [-.1, -.1, .04], [-.148, -.05]],
      front: [[0, -.128], [.075, -.12, .04], [.122, -.04], [.13, .03], [.105, .1], [.05, .143], [0, .152]],
      top: [[-.158, 0], [-.14, .07], [-.07, .121], [.02, .13], [.1, .105], [.145, .045], [.152, 0]],
    },
    visor: { on: 'helmet', view: 'front', mat: 'glass', color: '#0b0e12', inset: .003, gap: .003, area: [[0, H[1] - .035 + look * RAD * .1], [.1, H[1] - .022, .02], [.115, H[1] + .02, .02], [.095, H[1] + .068, .02], [0, H[1] + .078]] },
  };
}
