// ============================================================================
//  Отрисовка файлов .md (cat). Безопасность: ТОЛЬКО DOM и textContent, innerHTML не используется.
//  Поддерживается: # ## ###, списки (- * 1.), таблицы, цитаты и врезки, ``` код ```, ---, **жирный**, *курсив*, `код`,
//    [текст](файл) — ссылка на файл (клик выполняет cat), [ДАННЫЕ УДАЛЕНЫ] — чёрная плашка,
//    {{bar:75}} / {{bar:75|подпись}} — полоска, {{risk:high}} — метка класса риска, {{stamp:СЕКРЕТНО}} — штамп.
//  Врезки: > [!ВНИМАНИЕ] текст · > [!ЗАСЕКРЕЧЕНО] текст · > [!ЗАМЕТКА] текст.
// ============================================================================
const MD_CALLOUT = { 'ВНИМАНИЕ':'warn', 'ЗАСЕКРЕЧЕНО':'secret', 'ЗАМЕТКА':'note' };
const MD_RISKS = ['low', 'moderate', 'high', 'critical', 'apocalyptic'];
const MD_MAX_LINES = 600;
const mdEl = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const mdSafePath = p => /^[^\s"'`<>|;&\\():]{1,80}$/.test(p);

function mdOpenLink(abs) {
    if (state.game || busy) return;
    const shown = abs.startsWith(HOMEP) ? '~' + abs.slice(HOMEP.length) : abs;
    input.value = ''; processCommand('cat ' + shown);
}
function mdInline(parent, text, ctx) {
    let buf = '', i = 0;
    const flush = () => { if (buf) { parent.appendChild(document.createTextNode(buf)); buf = ''; } };
    const closeAt = (open, close, from) => { const j = text.indexOf(close, from + open.length); return j; };
    while (i < text.length) {
        const rest = text.slice(i);
        if (rest.startsWith('[ДАННЫЕ УДАЛЕНЫ]')) { flush(); parent.appendChild(mdEl('span', 'md-redact', 'ДАННЫЕ УДАЛЕНЫ')); i += 16; continue; }
        if (rest.startsWith('{{')) {
            const j = closeAt('{{', '}}', i);
            if (j > 0) {
                const body = text.slice(i + 2, j), k = body.indexOf(':'), name = k > 0 ? body.slice(0, k) : '', arg = k > 0 ? body.slice(k + 1) : '';
                let node = null;
                if (name === 'bar') {
                    const [n, label] = arg.split('|'), v = Math.max(0, Math.min(100, parseFloat(n)));
                    if (Number.isFinite(v)) {
                        node = mdEl('span', 'md-bar');
                        const fill = mdEl('span', 'md-bar-fill'); fill.style.width = v + '%'; node.appendChild(fill);
                        node.appendChild(mdEl('span', 'md-bar-text', (label ? label.slice(0, 40) + ' ' : '') + fmtNum(Math.round(v)) + '%'));
                        node.setAttribute('role', 'img'); node.setAttribute('aria-label', (label || 'прогресс') + ' ' + Math.round(v) + '%');
                    }
                } else if (name === 'risk' && MD_RISKS.includes(arg)) {
                    const rk = typeof getRisk === 'function' ? getRisk(arg) : null;
                    node = mdEl('span', 'md-risk r-' + arg, rk ? rk.name : arg);
                } else if (name === 'stamp' && arg.length <= 40) node = mdEl('span', 'md-stamp', arg);
                if (node) { flush(); parent.appendChild(node); i = j + 2; continue; }
            }
        }
        if (rest.startsWith('**')) { const j = closeAt('**', '**', i); if (j > 0) { flush(); const e = mdEl('strong'); mdInline(e, text.slice(i + 2, j), ctx); parent.appendChild(e); i = j + 2; continue; } }
        if (rest[0] === '*' && rest[1] !== ' ' && rest[1] !== '*') { const j = text.indexOf('*', i + 1); if (j > i + 1) { flush(); const e = mdEl('em'); mdInline(e, text.slice(i + 1, j), ctx); parent.appendChild(e); i = j + 1; continue; } }
        if (rest[0] === '`') { const j = text.indexOf('`', i + 1); if (j > i) { flush(); parent.appendChild(mdEl('code', 'md-code', text.slice(i + 1, j))); i = j + 1; continue; } }
        if (rest[0] === '[') {
            const m = rest.match(/^\[([^\]\n]{1,80})\]\(([^)\n]{1,80})\)/);
            if (m && mdSafePath(m[2])) {
                flush();
                const abs = normPath(m[2].startsWith('~') || m[2].startsWith('/') ? abspath(m[2]) : (ctx.dir || state.cwd) + '/' + m[2]);
                const a = mdEl('span', 'md-link', m[1]); a.setAttribute('role', 'button'); a.tabIndex = 0; a.dataset.path = abs;
                a.addEventListener('click', () => mdOpenLink(abs));
                a.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); mdOpenLink(abs); } });
                parent.appendChild(a); i += m[0].length; continue;
            }
        }
        buf += text[i]; i++;
    }
    flush();
}
const mdCells = line => line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(c => c.trim());
function renderMarkdown(src, ctx = {}) {
    const root = mdEl('div', 'line md');
    const lines = String(src).replace(/\r/g, '').split('\n').slice(0, MD_MAX_LINES);
    let i = 0;
    const para = [];
    const flushPara = () => { if (!para.length) return; const p = mdEl('p', 'md-p'); mdInline(p, para.join('\n'), ctx); root.appendChild(p); para.length = 0; };
    while (i < lines.length) {
        const ln = lines[i];
        if (/^```/.test(ln)) {
            flushPara(); const code = []; i++;
            while (i < lines.length && !/^```/.test(lines[i])) code.push(lines[i++]);
            i++; root.appendChild(mdEl('pre', 'md-pre', code.join('\n'))); continue;
        }
        if (!ln.trim()) { flushPara(); i++; continue; }
        let m = ln.match(/^(#{1,3})\s+(.*)$/);
        if (m) { flushPara(); const h = mdEl('div', 'md-h md-h' + m[1].length); mdInline(h, m[2], ctx); root.appendChild(h); i++; continue; }
        if (/^(-{3,}|\*{3,})\s*$/.test(ln)) { flushPara(); root.appendChild(mdEl('hr', 'md-hr')); i++; continue; }
        if (/^\s*\|/.test(ln) && i + 1 < lines.length && /^\s*\|?\s*:?-{2,}/.test(lines[i + 1])) {
            flushPara();
            const head = mdCells(ln); i += 2; const rows = [];
            while (i < lines.length && /^\s*\|/.test(lines[i])) rows.push(mdCells(lines[i++]));
            const wrap = mdEl('div', 'md-tablewrap'), t = mdEl('table', 'md-table'), tr = mdEl('tr');
            head.forEach(c => { const th = mdEl('th'); mdInline(th, c, ctx); tr.appendChild(th); }); t.appendChild(tr);
            rows.forEach(r => { const row = mdEl('tr'); head.forEach((_, k) => { const td = mdEl('td'); mdInline(td, r[k] || '', ctx); row.appendChild(td); }); t.appendChild(row); });
            wrap.appendChild(t); root.appendChild(wrap); continue;
        }
        if (/^>/.test(ln)) {
            flushPara(); const q = [];
            while (i < lines.length && /^>/.test(lines[i])) q.push(lines[i++].replace(/^>\s?/, ''));
            const cm = q[0].match(/^\[!([^\]]{1,20})\]\s*(.*)$/), kind = cm && MD_CALLOUT[cm[1].toUpperCase()];
            const box = mdEl('div', 'md-quote' + (kind ? ' md-' + kind : ''));
            if (kind) { box.appendChild(mdEl('div', 'md-callout-title', cm[1].toUpperCase())); q[0] = cm[2]; }
            const p = mdEl('div', 'md-p'); mdInline(p, q.join('\n').trim(), ctx); box.appendChild(p); root.appendChild(box); continue;
        }
        m = ln.match(/^(\s*)([-*]|\d+\.)\s+(.*)$/);
        if (m) {
            flushPara(); const ordered = /\d/.test(m[2]), list = mdEl(ordered ? 'ol' : 'ul', 'md-list');
            while (i < lines.length && (m = lines[i].match(/^(\s*)([-*]|\d+\.)\s+(.*)$/)) && /\d/.test(m[2]) === ordered) {
                const li = mdEl('li'); li.style.marginLeft = Math.min(4, Math.floor(m[1].length / 2)) * 1.2 + 'em'; mdInline(li, m[3], ctx); list.appendChild(li); i++;
            }
            root.appendChild(list); continue;
        }
        para.push(ln); i++;
    }
    flushPara();
    if (String(src).split('\n').length > MD_MAX_LINES) root.appendChild(mdEl('p', 'md-p', '…файл длиннее ' + MD_MAX_LINES + ' строк, остальное не показано (cat -r — исходный текст).'));
    output.appendChild(root); output.scrollTop = output.scrollHeight;
    return root;
}
