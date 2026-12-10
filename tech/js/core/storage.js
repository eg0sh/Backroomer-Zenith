// ============================================================================
//  core/storage.js — хранилище: «ядро» (несжатое, пишется первым) + «объём» (всегда сжатый).
//  Ядро:  scp_term_core       — ступень, достижения, счётчики, настройки, рекорды (лимит ~200 КБ).
//  Объём: scp_term_vol        — домашняя папка ~, история команд, журнал, копии дел; формат «контрольная_сумма:LZ-строка».
//  Копии: scp_term_core_prev, scp_term_vol_prev — предыдущая удачная запись.
//  Испорченное никогда не удаляется: откладывается под ключ scp_term_bad_*.
//  Пока включена «машина времени», префикс меняется на scp_term_tm_ (реальные данные не трогаются).
//  Старый формат (Фаза 2): ключ scp_term_state — читается один раз при миграции и остаётся нетронутым.
// ============================================================================
const SAVE_VERSION = 2;
const STORE_LIMIT = 5000000;                       // условный лимит localStorage в символах (точнее: admin test_opt)
const STORE_THRESHOLDS = [70, 80, 90, 99];
const LEGACY_KEY = 'scp_term_state';
const SK = {
    p: () => TIME.machine ? 'scp_term_tm_' : 'scp_term_',
    core: () => SK.p() + 'core', corePrev: () => SK.p() + 'core_prev',
    vol: () => SK.p() + 'vol', volPrev: () => SK.p() + 'vol_prev'
};
const lsGet = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const lsSet = (k, v) => localStorage.setItem(k, v);          // бросает исключение — это нужно для обработки ошибок
const lsDel = k => { try { localStorage.removeItem(k); } catch (e) {} };

const STORE = { lastCore:'', lastVol:'', lastCorePrevAt:0, lastVolAt:0, volTimer:null, errAt:0, lastErr:null, fillCheckAt:0, remindAt:0, badKnown:new Set(), info:{ source:'new', notes:[] } };

function stashBad(name, raw) {
    if (!raw) return;
    const sig = name + ':' + hashStr(raw);
    if (STORE.badKnown.has(sig)) return; STORE.badKnown.add(sig);
    try {
        for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith('scp_term_bad_') && k.endsWith('_' + hashStr(raw).toString(36))) return; }
        lsSet('scp_term_bad_' + Date.now().toString(36) + '_' + name + '_' + hashStr(raw).toString(36), raw);
    } catch (e) {}
}
function parseCore(raw) {
    if (!raw) return null;
    try { const o = JSON.parse(raw); return o && typeof o === 'object' && o.sv ? o : null; } catch (e) { return null; }
}
function parseVol(raw) {
    if (!raw) return null;
    const i = raw.indexOf(':'); if (i < 1) return null;
    const sum = raw.slice(0, i), data = raw.slice(i + 1);
    if (hashStr(data).toString(16) !== sum) return null;
    const json = LZ.unpack(data); if (json === null) return null;
    try { const o = JSON.parse(json); return o && typeof o === 'object' ? o : null; } catch (e) { return null; }
}
// Загрузка. Возвращает { core, vol, legacy } и заполняет STORE.info (источник, заметки для игрока).
function storeRead() {
    const info = STORE.info = { source:'new', notes:[] };
    let core = null, vol = null, legacy = null;
    const rawC = lsGet(SK.core());
    core = parseCore(rawC);
    if (rawC && !core) { stashBad('core', rawC); info.notes.push('Основная запись прогресса повреждена и отложена (scp_term_bad_*).'); }
    if (!core) { const rawP = lsGet(SK.corePrev()); core = parseCore(rawP); if (core) { info.source = 'prev'; info.notes.push('Прогресс восстановлен из предыдущей копии.'); } else if (rawP) stashBad('core_prev', rawP); }
    else info.source = 'core';
    if (!core && !TIME.machine) {
        const rawL = lsGet(LEGACY_KEY);
        if (rawL) { try { legacy = JSON.parse(rawL); info.source = 'legacy'; info.notes.push('Сохранение Фазы 2 перенесено в новый формат. Старая запись осталась нетронутой.'); } catch (e) { stashBad('legacy', rawL); } }
    }
    const rawV = lsGet(SK.vol());
    vol = parseVol(rawV);
    if (rawV && !vol) { stashBad('vol', rawV); info.notes.push('Основная копия файлов и истории повреждена и отложена.'); }
    if (!vol) { const rawVP = lsGet(SK.volPrev()); vol = parseVol(rawVP); if (vol) info.notes.push('Файлы и история восстановлены из предыдущей копии.'); else if (rawVP) stashBad('vol_prev', rawVP); }
    return { core, vol, legacy };
}
// Запись ядра (быстро, всегда первым).
function storeWriteCore(str) {
    if (STORE.frozen) return true;
    if (str === STORE.lastCore && STORE.lastCoreKey === SK.core()) return true;
    try {
        const now = Date.now();
        if (now - STORE.lastCorePrevAt > 60000) { const old = lsGet(SK.core()); if (old && parseCore(old)) { try { lsSet(SK.corePrev(), old); } catch (e) {} STORE.lastCorePrevAt = now; } }
        lsSet(SK.core(), str); STORE.lastCore = str; STORE.lastCoreKey = SK.core(); return true;
    } catch (e) { return storeFail('core', e, () => { try { lsSet(SK.core(), str); STORE.lastCore = str; STORE.lastCoreKey = SK.core(); return true; } catch (e2) { return false; } }); }
}
// Запись объёма (сжатие, контрольная сумма, предыдущая копия).
function storeWriteVol(json) {
    if (STORE.frozen) return true;
    if (json === STORE.lastVol && STORE.lastVolKey === SK.vol()) return true;
    const packed = LZ.pack(json), full = hashStr(packed).toString(16) + ':' + packed;
    try {
        const old = lsGet(SK.vol());
        if (old && parseVol(old)) { try { lsSet(SK.volPrev(), old); } catch (e) {} }
        lsSet(SK.vol(), full); STORE.lastVol = json; STORE.lastVolKey = SK.vol(); STORE.lastVolAt = Date.now(); return true;
    } catch (e) {
        return storeFail('vol', e, () => { try { lsSet(SK.vol(), full); STORE.lastVol = json; STORE.lastVolKey = SK.vol(); STORE.lastVolAt = Date.now(); return true; } catch (e2) { return false; } });
    }
}
// Ошибка записи не должна быть тихой: пробуем освободить копии, потом сообщаем игроку.
function storeFail(what, e, retry) {
    lsDel(SK.volPrev()); lsDel(SK.corePrev());
    if (retry()) return true;
    if (what === 'vol' && state.history.length > 20) { state.history = state.history.slice(-20); }
    const now = Date.now();
    STORE.lastErr = { what, at:now, msg:String(e && e.name || e) };
    if (now - STORE.errAt > 120000) {
        STORE.errAt = now;
        try { print('⚠ Не удалось сохранить ' + (what === 'core' ? 'прогресс' : 'файлы и историю') + ': хранилище браузера переполнено. Введите storage, чтобы освободить место. Достижения и счётчики имеют приоритет и сохраняются первыми.', 'error'); } catch (x) {}
    }
    return false;
}

// ---------- объёмы и заполнение ----------
function storeUsage() {
    let total = 0, mine = 0; const per = {};
    try {
        for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i), n = k.length + (lsGet(k) || '').length;
            total += n; if (k.startsWith('scp_term_')) { mine += n; per[k] = n; }
        }
    } catch (e) {}
    return { total, mine, other:total - mine, per, fill:total / STORE_LIMIT * 100 };
}
const keyLen = k => { const v = lsGet(k); return v ? k.length + v.length : 0; };
