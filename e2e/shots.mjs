// Снимки для описания: npm run shots → docs/*.jpg. Гонку прокручиваем до нужной секунды и снимаем настоящий экран игры.
import { open } from './browser.mjs';
import fs from 'node:fs';
fs.mkdirSync('docs', { recursive: true });
const LIST = [['city-car', 'city', 'coupe', 2.6, 5], ['city-river', 'city', 'hatch', 25, 5], ['city-bike', 'city', 'sportbike', 43, 3], ['forest-car', 'forest', 'hatch', 14, 5], ['forest-bike', 'forest', 'classic', 25, 2]], only = process.argv[2], W = { width: 1600, height: 900 };
for (const [name, track, vehicle, t, seed] of LIST) {
  if (only && only !== name) continue; const b = await open({ query: `?q=ultra&go&auto&seed=${seed}&track=${track}&vehicle=${vehicle}`, ...W }), p = b.page; await p.waitForFunction(() => window.game?.up, null, { timeout: 60000 });
  await p.evaluate(async t => { const g = game, R = g.race; while (R.t < t - 1.2) R.step(); R.take(); g.S.chase.h = null; await new Promise(r => { const end = performance.now() + 2600, f = () => performance.now() > end ? r() : requestAnimationFrame(f); f(); }); }, t); await p.screenshot({ path: `docs/${name}.jpg`, type: 'jpeg', quality: 88 }); console.log(name, p.errors.length ? p.errors[0].slice(0, 200) : 'ок'); await b.close();
}
if (!only || only === 'garage') { const b = await open({ query: '?q=ultra&vehicle=sportbike&track=city', ...W }), p = b.page; await p.waitForFunction(() => window.game?.up, null, { timeout: 60000 }); await p.waitForTimeout(1500); await p.screenshot({ path: 'docs/garage.jpg', type: 'jpeg', quality: 88 }); console.log('garage ок'); await b.close(); }
