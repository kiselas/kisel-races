// Что не так с чертежом, словами: node tools/check-drawing.mjs sportbike
import { createRequire } from 'node:module';
const need = createRequire(import.meta.url), Blueprint = need('./vendor/blueprint.cjs'), kept = need('./vendor/drawings.cjs');
for (const name of process.argv.slice(2)) {
  const spec = kept[name] || (await import(`./drawings/${name}.mjs`)).default, t = Date.now(), B = Blueprint.build(spec, { bake: false, quality: .45 });
  console.log(`${name}: ${B.items.length} частей, ${B.triangles} треугольников, ${Date.now() - t} мс, от ${B.box.lo.map(v => v.toFixed(2))} до ${B.box.hi.map(v => v.toFixed(2))}`);
  for (const p of Blueprint.check(spec, B)) console.log(`${p.level.padEnd(7)} ${p.message}\n        ${p.fix}`);
}
