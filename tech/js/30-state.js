// ============================================================================
//                          ЭЛЕМЕНТЫ СТРАНИЦЫ, СОСТОЯНИЕ, СОХРАНЕНИЕ
//  Хранилище устроено в core/storage.js: «ядро» + сжатый «объём».
// ============================================================================
const output = document.getElementById('output');
const input = document.getElementById('input');
const terminal = document.getElementById('terminal');
const statusbar = document.getElementById('statusbar');
const footer = document.getElementById('footer');
const popup = document.getElementById('achievement-popup');
const promptEl = document.getElementById('prompt');

const HOMEP = '/home/guest';
let SESSION_START = Date.now();

// ---------- Состояние ----------
// Этап I — поля верхнего уровня. Этап II и далее — всё в state.x (сохраняется целиком).
const defaultHome = () => D({
    'welcome.txt': F('Это ваша домашняя папка (~).\nЗдесь можно создавать, копировать, перемещать и удалять файлы.\n\n  mkdir заметки\n  echo привет > заметки/первая.txt\n  cat заметки/первая.txt\n\nРасшифрованные файлы сохраняются в папку decrypted.'),
    'decrypted': D({}),
    'notes': D({})
});
const defaultX = () => ({
    level:0, decrypted:[], mailRead:[], nodesFound:[], nodesVisited:['ZENITH-01'], ciphers:[],
    dash:[], themes:[], compare:[], stats:{},
    daily:{ last:'', streak:0, best:0, done:'', day:'', step:0, act:null }, home:null,
    records:{}, scores:{}, journal:[], tutorial:null, aliases:{}, helpSections:[]
});
const state = {
    commands:0, uniqueCommands:new Set(), commandCounts:{},
    scpsViewed:new Set(), classesViewed:new Set(), orgsViewed:new Set(), pagesOpened:new Set(),
    themesChanged:0, filesRead:new Set(), wrongCommands:0, secretAttempts:0, konamiDone:false,
    unlocked:{}, history:[], historyIndex:-1,
    cwd:'/', node:'ZENITH-01', theme:CONFIG.defaultTheme, sound:true, game:null,
    settings:defaultSettings(), store:{ lastShown:0, lastAt:0 }, dataVersionSeen:'',
    x:defaultX()
};

// Применить сохранённые данные (формат Фазы 2 и новый «ядро» — поля те же). Только добавляет недостающее.
function applySaved(saved) {
    state.unlocked = saved.unlocked || {};
    if (saved.history) state.history = saved.history;
    state.theme = saved.theme || CONFIG.defaultTheme;
    state.scpsViewed = new Set(saved.scpsViewed || []);
    state.classesViewed = new Set(saved.classesViewed || []);
    state.orgsViewed = new Set(saved.orgsViewed || []);
    state.pagesOpened = new Set(saved.pagesOpened || []);
    state.filesRead = new Set(saved.filesRead || []);
    state.themesChanged = saved.themesChanged || 0;
    state.konamiDone = saved.konamiDone || false;
    state.commandCounts = saved.commandCounts || {};
    state.commands = saved.commands || 0;
    state.uniqueCommands = new Set(saved.uniqueCommands || []);
    state.wrongCommands = saved.wrongCommands || 0;
    state.secretAttempts = saved.secretAttempts || 0;
    if (saved.sound !== undefined) state.sound = saved.sound;
    state.settings = Object.assign(defaultSettings(), saved.settings || {});
    state.store = Object.assign({ lastShown:0, lastAt:0 }, saved.store || {});
    state.dataVersionSeen = saved.dv || '';
    if (saved.x) {
        const d = defaultX();
        state.x = Object.assign(d, saved.x);
        state.x.stats = Object.assign({}, saved.x.stats);
        state.x.daily = Object.assign(d.daily, saved.x.daily);
        state.x.records = Object.assign({}, saved.x.records);
    }
}
function loadAll() {
    let r;
    try { r = storeRead(); } catch (e) { r = { core:null, vol:null, legacy:null }; }
    try {
        if (r.core) applySaved(r.core); else if (r.legacy) applySaved(r.legacy);
        if (r.vol) {
            if (r.vol.home) state.x.home = r.vol.home;
            if (Array.isArray(r.vol.history)) state.history = r.vol.history;
            if (Array.isArray(r.vol.journal)) state.x.journal = r.vol.journal;
        }
    } catch (e) {}
}
// Загрузка сохранения и подключение ~ выполняются в 35-load.js (после утилит: нужен hashStr).

// ---------- Сохранение ----------
function coreObject() {
    const x = Object.assign({}, state.x); delete x.home; delete x.journal;
    return {
        sv:SAVE_VERSION, dv:CONFIG.dataVersion, unlocked:state.unlocked, theme:state.theme,
        scpsViewed:[...state.scpsViewed], classesViewed:[...state.classesViewed], orgsViewed:[...state.orgsViewed],
        pagesOpened:[...state.pagesOpened], filesRead:[...state.filesRead], themesChanged:state.themesChanged,
        konamiDone:state.konamiDone, commandCounts:state.commandCounts, commands:state.commands,
        uniqueCommands:[...state.uniqueCommands], wrongCommands:state.wrongCommands,
        secretAttempts:state.secretAttempts, sound:state.sound, settings:state.settings, store:state.store, x
    };
}
const volObject = () => ({ home:state.x.home, history:state.history.slice(-200), journal:state.x.journal });
function flushVol() { STORE.volTimer = null; storeWriteVol(JSON.stringify(volObject())); }
function saveState() {
    storeWriteCore(JSON.stringify(coreObject()));          // ядро — всегда первым
    const json = JSON.stringify(volObject());
    if (json === STORE.lastVol && STORE.lastVolKey === SK.vol()) return;
    const wait = 1000 - (Date.now() - STORE.lastVolAt);     // объём — не чаще раза в секунду
    if (wait <= 0) { if (STORE.volTimer) { clearTimeout(STORE.volTimer); STORE.volTimer = null; } storeWriteVol(json); }
    else if (!STORE.volTimer) STORE.volTimer = setTimeout(flushVol, wait);
}
function saveNow() { if (STORE.volTimer) { clearTimeout(STORE.volTimer); STORE.volTimer = null; } storeWriteCore(JSON.stringify(coreObject())); storeWriteVol(JSON.stringify(volObject())); }
window.addEventListener('pagehide', () => { try { saveNow(); } catch (e) {} });
document.addEventListener('visibilitychange', () => { if (document.hidden) { try { saveNow(); } catch (e) {} } });

// счётчики
const bump = (k, n = 1) => { state.x.stats[k] = (state.x.stats[k] || 0) + n; };
const setMax = (k, v) => { if (v > (state.x.stats[k] || 0)) state.x.stats[k] = v; };
const st = k => state.x.stats[k] || 0;
function addX(arr, v) { if (state.x[arr].includes(v)) return false; state.x[arr].push(v); return true; }

