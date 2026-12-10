// ============================================================================
//  core/time.js — единое «сейчас», МСК (UTC+3, без перевода часов) и местное время.
//  ВСЕ календарные расчёты (ночь, события, дела, daily, cal, date) идут через nowMs()/nowDate().
//  Таймеры реальной длительности (задержки, длительность сессии, анимации) остаются на Date.now().
// ============================================================================
const MSK_OFFSET = 3 * 3600000;
const TIME = { offset: 0, machine: false };           // offset — сдвиг «машины времени» (admin time)

const nowMs   = () => Date.now() + TIME.offset;
const nowDate = () => new Date(nowMs());              // для локальных компонентов: getHours() и т. п.
const two = n => String(n).padStart(2, '0');

// Компоненты даты по МСК (чистая арифметика, без таблиц часовых поясов). wd: 0 = понедельник … 6 = воскресенье.
function mskParts(ms = nowMs()) {
    const d = new Date(ms + MSK_OFFSET);
    return { y:d.getUTCFullYear(), mo:d.getUTCMonth() + 1, d:d.getUTCDate(), h:d.getUTCHours(), mi:d.getUTCMinutes(), s:d.getUTCSeconds(), wd:(d.getUTCDay() + 6) % 7, ms };
}
// Компоненты по местному времени игрока.
function localParts(ms = nowMs()) {
    const d = new Date(ms);
    return { y:d.getFullYear(), mo:d.getMonth() + 1, d:d.getDate(), h:d.getHours(), mi:d.getMinutes(), s:d.getSeconds(), wd:(d.getDay() + 6) % 7, ms };
}
const mskToMs = (y, mo, d, h = 0, mi = 0, s = 0) => Date.UTC(y, mo - 1, d, h, mi, s) - MSK_OFFSET;
const mskDayStart = (ms = nowMs()) => { const p = mskParts(ms); return mskToMs(p.y, p.mo, p.d); };
const mskWeekStart = (ms = nowMs()) => { const p = mskParts(ms); return mskToMs(p.y, p.mo, p.d - p.wd); };   // понедельник 00:00 МСК
const fmtParts = p => `${two(p.d)}.${two(p.mo)}.${p.y} ${two(p.h)}:${two(p.mi)}:${two(p.s)}`;
const fmtMsk = (ms = nowMs()) => fmtParts(mskParts(ms)) + ' МСК';
const fmtLocal = (ms = nowMs()) => fmtParts(localParts(ms)) + ' (местное)';
const isoMsk = (ms = nowMs()) => { const p = mskParts(ms); return `${p.y}-${two(p.mo)}-${two(p.d)}`; };
const isoLocal = (ms = nowMs()) => { const p = localParts(ms); return `${p.y}-${two(p.mo)}-${two(p.d)}`; };
const WEEKDAYS = ['понедельник','вторник','среда','четверг','пятница','суббота','воскресенье'];

// Ночь — по местному времени игрока (23:00–06:00).
const localHour = () => localParts().h;
function isNight() { const h = localHour(); return h >= 23 || h < 6; }
const hourNow = localHour;

// Машина времени (только для admin): задаётся время по МСК.
function setMachineTime(y, mo, d, h, mi) { TIME.offset = mskToMs(y, mo, d, h, mi) - Date.now(); TIME.machine = true; }
function clearMachineTime() { TIME.offset = 0; TIME.machine = false; }
