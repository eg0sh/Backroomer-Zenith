// ============================================================================
//  core/timers.js — учёт активных интервалов (для admin test_opt: поиск утечек таймеров)
// ============================================================================
const TIMERS = { intervals: new Set() };
(function () {
    const si = window.setInterval.bind(window), ci = window.clearInterval.bind(window);
    window.setInterval = function () { const id = si.apply(null, arguments); TIMERS.intervals.add(id); return id; };
    window.clearInterval = function (id) { TIMERS.intervals.delete(id); return ci(id); };
})();
