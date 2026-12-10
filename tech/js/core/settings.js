// ============================================================================
//  core/settings.js — настройки и доступность (хранятся в «ядре» сохранения).
//  Определения тут; применение к странице — applySettings(); команда settings — в 60-cmd-basic.js.
// ============================================================================
const SETTING_DEFS = [
    { id:'motion',     type:'tri',  def:'auto', title:'Меньше движения',            desc:'уменьшает анимации и дрожание; «auto» — по системной настройке устройства' },
    { id:'noFlicker',  type:'bool', def:false,  title:'Отключить мерцание',          desc:'убирает мерцание экрана' },
    { id:'noScanlines',type:'bool', def:false,  title:'Отключить сканлайны',         desc:'убирает полосы и виньетку поверх экрана' },
    { id:'noShake',    type:'bool', def:false,  title:'Отключить дрожание',          desc:'убирает дрожание при сбоях связи' },
    { id:'instantType',type:'bool', def:false,  title:'Мгновенная печать текста',    desc:'текст появляется сразу, без «печатной машинки»' },
    { id:'fontSize',   type:'enum', def:'normal', opts:['small','normal','large','xlarge'], names:{ small:'мелкий', normal:'обычный', large:'крупный', xlarge:'очень крупный' }, title:'Размер шрифта', desc:'размер текста терминала' },
    { id:'contrast',   type:'bool', def:false,  title:'Высокий контраст',            desc:'усиливает контраст текста и рамок' },
    { id:'palette',    type:'enum', def:'default', opts:['default','deut','prot','trit','mono'], names:{ default:'обычная', deut:'дейтеранопия', prot:'протанопия', trit:'тританопия', mono:'монохром' }, title:'Палитра', desc:'цвета для людей с нарушениями цветового зрения; в играх цвет всегда дублируется символом' },
    { id:'volSfx',     type:'num',  def:100, min:0, max:100, title:'Громкость звуков',   desc:'щелчки, сигналы, достижения (0 — выключено)' },
    { id:'volAmbient', type:'num',  def:60,  min:0, max:100, title:'Громкость атмосферы', desc:'фоновый звук атмосферы (0 — выключено)' },
    { id:'volVibe',    type:'num',  def:100, min:0, max:100, title:'Сила вибрации',       desc:'вибрация в играх на Android (0 — выключено); на iPhone вибрации нет' },
    { id:'screenreader',type:'bool',def:false,  title:'Режим скринридера',           desc:'вывод озвучивается программой экранного доступа, текст печатается сразу' },
    { id:'bigTouch',   type:'bool', def:false,  title:'Крупные цели касания',        desc:'увеличивает кнопки и поле ввода на телефоне' },
    { id:'leftHand',   type:'bool', def:false,  title:'Режим левши',                  desc:'кнопки паузы и действий в играх перемещаются на другую сторону' },
    { id:'gameAssist', type:'bool', def:false,  title:'Помощь в играх',              desc:'охотники медленнее, больше времени на ход' },
    { id:'consoleLimit',type:'num', def:1500, min:300, max:20000, title:'Порог вывода консоли', desc:'после скольких строк терминал предложит очистить экран' }
];
const defaultSettings = () => { const o = {}; SETTING_DEFS.forEach(d => { o[d.id] = d.def; }); return o; };
const settingDef = id => SETTING_DEFS.find(d => d.id === id);
const sysReducedMotion = () => { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };

// Эффективные значения (с учётом системных настроек)
const reduceMotion = () => { const v = state.settings.motion; return v === true || v === 'on' || (v === 'auto' && sysReducedMotion()); };
const fxShake = () => !(state.settings.noShake || reduceMotion());
const instantText = () => !!(state.settings.instantType || state.settings.screenreader);

function applySettings() {
    const s = state.settings, h = document.documentElement, cl = h.classList;
    cl.toggle('s-nomotion', reduceMotion());
    cl.toggle('s-noflicker', !!s.noFlicker || reduceMotion());
    cl.toggle('s-noscan', !!s.noScanlines);
    cl.toggle('s-contrast', !!s.contrast);
    cl.toggle('s-bigtouch', !!s.bigTouch);
    ['deut', 'prot', 'trit', 'mono'].forEach(p => cl.toggle('pal-' + p, s.palette === p));
    h.setAttribute('data-fs', s.fontSize || 'normal');
    const out = document.getElementById('output');
    if (out) {
        if (s.screenreader) { out.setAttribute('role', 'log'); out.setAttribute('aria-live', 'polite'); out.setAttribute('aria-relevant', 'additions'); }
        else { out.removeAttribute('role'); out.removeAttribute('aria-live'); out.removeAttribute('aria-relevant'); }
    }
}
// Вибрация (для игр): учитывает силу вибрации
function vibrate(ms) { const v = state.settings.volVibe; if (!v || !navigator.vibrate) return; try { navigator.vibrate(Math.max(5, Math.round(ms * v / 100))); } catch (e) {} }
