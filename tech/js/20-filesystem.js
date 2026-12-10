// ----------------------------------------------------------------------------
const F = (content, o = {}) => ({ type:'file', content, ...o });
const D = (children, o = {}) => ({ type:'dir', children, ...o });
function E(plain, method, key, hint, o = {}) {
    const c = CIPHERS[method];
    return { type:'file', plain, content:c.enc(plain, key), enc:{ method, key:key == null ? '' : String(key), hint, reveals:o.reveals || [] }, ...(o.lvl ? { lvl:o.lvl } : {}) };
}

// ----------------------------------------------------------------------------
//  7–9. ФАЙЛЫ, ПОЧТА И УЗЛЫ СЕТИ — ВСЁ ХРАНИТСЯ В data.js (DATA.terminal)
//  Здесь только сборка дерева из описания. Добавлять файлы нужно в data.js.
// ----------------------------------------------------------------------------
if (!DATA.terminal) throw new Error('В базе данных нет раздела terminal (файлы, почта, узлы). Используйте актуальную базу данных.');
const TERM = DATA.terminal;
const MAILS = TERM.mails;
const NODE_META = TERM.nodeMeta;
let NODES = {};

const GEN_FILES = {
    Registry:() => genRegistry(), ClassesRef:() => genClassesRef(), RiskRef:() => genRiskRef(),
    OrgsRef:() => genOrgsRef(), Chronology:() => genChronology(), Discoverers:() => genDiscoverers(), oilText:() => oilText()
};
const GEN_PROJECT = { projectStatusText:k => projectStatusText(k), budgetText:k => budgetText(k), risksText:k => risksText(k) };

function buildTree(spec) {
    const o = {};
    if (spec.lvl) o.lvl = spec.lvl;
    if (spec.night) o.night = true;
    if (spec.riddle) o.riddle = spec.riddle;
    if (spec.dir) {
        const ch = {};
        for (const [k, v] of Object.entries(spec.children || {})) { const c = buildTree(v); if (c) ch[k] = c; }
        return D(ch, o);
    }
    if (spec.tasks) { const t = projectTaskFiles(spec.project, spec.group); return t ? D(t, o) : null; }   // скрытая фаза: папки нет
    if (spec.live) return F(() => liveText(spec.live), Object.assign({ live:spec.live }, o));
    if (spec.gen) {
        if (GEN_PROJECT[spec.gen]) { const f = GEN_PROJECT[spec.gen], p = spec.project; return F(() => f(p), o); }
        const g = GEN_FILES[spec.gen];
        if (!g) throw new Error('Data Base: неизвестный gen «' + spec.gen + '»');
        return F(g, o);
    }
    if (spec.enc) {
        const e = spec.enc, c = CIPHERS[e.method];
        if (!c) throw new Error('Data Base: неизвестный метод шифра «' + e.method + '»');
        const key = c.key === 'number' ? parseInt(e.key) : c.key ? e.key : null;
        return E(spec.text, e.method, key, e.hint, { lvl:spec.lvl, reveals:e.reveals });
    }
    return F(spec.text == null ? '' : spec.text, o);
}

const FILESYSTEM = buildTree(TERM.fs);

function buildNodes() {
    NODES = { 'ZENITH-01': { fs:FILESYSTEM } };
    for (const [name, spec] of Object.entries(TERM.nodes)) NODES[name] = { fs:buildTree(spec) };
}

// ============================================================================
//                          ДВИЖОК ТЕРМИНАЛА
// ============================================================================

