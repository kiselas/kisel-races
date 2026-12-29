// Настройки и рекорды лежат только в этом браузере и никуда не уходят.
const KEY = 'sem-verst', read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
const kept = read();
export const settings = { track: 'city', vehicle: 'coupe', colors: {}, level: 'normal', quality: 'auto', measured: null, sound: .8, music: .5, view: 0, ...kept.settings };
export const best = kept.v === 2 && kept.best || {}; // 2: новая трасса и новая физика, прежние рекорды с ними не сравнить
export function save() { try { localStorage.setItem(KEY, JSON.stringify({ v: 2, settings, best })); } catch { /* приватное окно: играем без памяти */ } }
/** Записать круг и заезд; возвращает, что из этого рекорд */
export function record(track, vehicle, lap, race) {
  const key = `${track}/${vehicle}`, b = best[key] ||= {}, out = { lap: !b.lap || lap < b.lap, race: !b.race || race < b.race }; if (out.lap) b.lap = lap; if (out.race) b.race = race; save(); return out;
}
