// Классический мотоцикл из набора и гонщик на нём: сидит прямее, чем на спортивном
import { createRequire } from 'node:module';
import { rider } from './rider.mjs';
const base = createRequire(import.meta.url)('../vendor/drawings.cjs').motorcycle, parts = { ...base.parts };
delete parts.stand; delete parts.kickstart; delete parts.badge;
const pose = { hip: [0, .945, -.33], chest: [0, 1.265, -.1], neck: [0, 1.39, .02], head: [0, 1.5, .1], shoulder: [.19, 1.325, -.04], elbow: [.36, 1.12, .06], hand: [.315, 1.045, .31], knee: [.2, .77, .12], ankle: [.2, .37, -.1], look: 2 };
export default { ...base, name: 'classic', size: [.86, 1.66, 2.1], joints: [pose.hand, pose.ankle], parts: { ...parts, ...rider({ ...pose, suit: '#3a2618' }) } };
