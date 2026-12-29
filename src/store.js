// Настройки и рекорды лежат только в этом браузере и никуда не уходят.
const KEY = 'sem-verst', read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
const kept = read();
export const settings = { track: 'city', vehicle: 'coupe', colors: {}, level: 'normal', quality: 'auto', measured: null, flow: 'normal', sound: .8, music: .5, view: 0, ...kept.settings };
export const best = kept.v === 3 && kept.best || {}; // 3: на дороге появились чужие машины, прежние рекорды с ними не сравнить
export function save() { try { localStorage.setItem(KEY, JSON.stringify({ v: 3, settings, best })); } catch { /* приватное окно: играем без памяти */ } }
/** Записать круг и заезд; возвращает, что из этого рекорд */
export const keyOf = (track, vehicle) => `${track}/${vehicle}${settings.flow === 'normal' ? '' : `/${settings.flow}`}`;
export function record(track, vehicle, lap, race, style = 0) {
  const key = keyOf(track, vehicle), b = best[key] ||= {}, out = { lap: !b.lap || lap < b.lap, race: !b.race || race < b.race, style: style > 0 && style > (b.style || 0) }; if (out.lap) b.lap = lap; if (out.race) b.race = race; if (out.style) b.style = style; save(); return out;
}
