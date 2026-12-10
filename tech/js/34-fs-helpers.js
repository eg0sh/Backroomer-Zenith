// ============================================================================
//  ФАЙЛОВАЯ СИСТЕМА: пути, доступ, операции
// ============================================================================
const textOf = n => typeof n.content === 'function' ? n.content() : (n.content || '');
const hiddenNow = n => n.night && !isNight();
const entriesOf = dir => Object.entries(dir.children).filter(([, c]) => !hiddenNow(c));

function normPath(path) {
    const out = [];
    for (const p of path.split('/')) {
        if (!p || p === '.') continue;
        if (p === '..') { out.pop(); continue; }
        out.push(p);
    }
    return '/' + out.join('/');
}
function abspath(p) {
    p = String(p || '');
    if (p === '~' || p.startsWith('~/')) p = HOMEP + p.slice(1);
    else if (!p.startsWith('/')) p = state.cwd + '/' + p;
    return normPath(p);
}
const inHome = p => p === HOMEP || p.startsWith(HOMEP + '/');
const fsRoot = () => NODES[state.node].fs;

// resolvePath: {node, path, need} или null; need — требуемая гостевая ступень по пути
function resolvePath(path) {
    path = normPath(path);
    let cur, parts, curPath;
    if (inHome(path)) { cur = state.x.home; parts = path.slice(HOMEP.length).split('/').filter(Boolean); curPath = HOMEP; }
    else { cur = fsRoot(); parts = path.split('/').filter(Boolean); curPath = '/'; }
    let need = 0;
    for (const p of parts) {
        if (cur.type !== 'dir' || !Object.prototype.hasOwnProperty.call(cur.children, p)) return null;
        cur = cur.children[p];
        if (hiddenNow(cur)) return null;
        need = Math.max(need, cur.lvl || 0);
        curPath = curPath === '/' ? '/' + p : curPath + '/' + p;
    }
    return { node:cur, path:curPath, need };
}
function denyLock(r) {
    if (r.need > state.x.level) {
        sfx('error');
        print(`Доступ запрещён. Требуется гостевая ступень G${r.need} (у вас ${lvlLabel()}).`, 'error');
        print('Повысить: login <ступень> <пароль>. Пароли ищите в файлах и письмах.', 'dim');
        return true;
    }
    return false;
}
const fileKey = p => (state.node === 'ZENITH-01' ? '' : state.node + ':') + p;
const sizeOf = n => n.type === 'file' ? textOf(n).length : 0;
const fmtSize = n => n < 1024 ? n + ' Б' : (n / 1024).toFixed(1) + ' КБ';
const fsClass = (name, node) => node.type === 'dir' ? 'warn' : name.endsWith('.secret') ? 'success' : name.endsWith('.enc') ? 'error' : 'dim';
function lockTag(node, inheritedNeed = 0) {
    const need = Math.max(node.lvl || 0, inheritedNeed);
    return need > state.x.level ? ` [G${need}]` : '';
}

// --- запись разрешена только в ~ (/home/guest) ---
function needWritable(abs) {
    if (!inHome(abs)) { print('Файловая система только для чтения. Рабочая папка: ~ (/home/guest).', 'error'); sfx('error'); return false; }
    return true;
}
function splitPath(abs) { const i = abs.lastIndexOf('/'); return { dir: i <= 0 ? '/' : abs.slice(0, i), name: abs.slice(i + 1) }; }
const MAX_NODES = 150, MAX_CHARS = 40000, MAX_FILE = 6000;
const MAX_CASE_NODES = 16, MAX_CASE_CHARS = 60000;        // ~/cases — отдельный запас для копий дел
const inCases = abs => abs === HOMEP + '/cases' || abs.startsWith(HOMEP + '/cases/');
function countHome(n = state.x.home, inner = false) {
    let nodes = 0, chars = 0;
    (function walk(d, top) { for (const [k, c] of Object.entries(d.children)) { if (top && !inner && k === 'cases' && c.type === 'dir') continue; nodes++; if (c.type === 'dir') walk(c, false); else chars += textOf(c).length; } })(n, true);
    return { nodes, chars };
}
const countCases = () => { const c = state.x.home.children.cases; return c && c.type === 'dir' ? countHome(c, true) : { nodes:0, chars:0 }; };
function quotaOk(addNodes, addChars, abs) {
    if (abs && inCases(abs)) {
        const c = countCases();
        if (c.nodes + addNodes > MAX_CASE_NODES) { print(`Папка ~/cases переполнена: не больше ${MAX_CASE_NODES} файлов и папок.`, 'error'); return false; }
        if (c.chars + addChars > MAX_CASE_CHARS) { print(`Папка ~/cases переполнена: не больше ${fmtNum(MAX_CASE_CHARS)} символов.`, 'error'); return false; }
        return true;
    }
    const c = countHome();
    if (c.nodes + addNodes > MAX_NODES) { print(`Домашняя папка переполнена: не больше ${MAX_NODES} файлов и папок вместе.`, 'error'); return false; }
    if (c.chars + addChars > MAX_CHARS) { print(`Домашняя папка переполнена: не больше ${fmtNum(MAX_CHARS)} символов.`, 'error'); return false; }
    return true;
}
const validName = n => n && n !== '.' && n !== '..' && n.length <= 40 && !/[\/\\\0]/.test(n);
function cloneNode(n) {
    if (n.type === 'dir') { const d = D({}); for (const [k, c] of Object.entries(n.children)) if (!hiddenNow(c) && !(c.lvl > state.x.level)) d.children[k] = cloneNode(c); return d; }
    const f = F(textOf(n));
    if (n.enc) { f.enc = { ...n.enc }; f.plain = n.plain; if (n.own) f.own = true; }
    return f;
}
function countTree(n) { return n.type === 'dir' ? 1 + Object.values(n.children).reduce((s, c) => s + countTree(c), 0) : 1; }

