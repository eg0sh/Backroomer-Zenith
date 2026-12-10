// ---------- Утилиты ----------
const ROMAN = ['','I','II','III','IV','V','VI','VII','VIII','IX','X'];
const pad = (s, n) => String(s).padEnd(n);
const lpad = (s, n) => String(s).padStart(n);
const bar = (p, w = 20) => { const n = Math.max(0, Math.min(w, Math.round(p / 100 * w))); return '█'.repeat(n) + '░'.repeat(w - n); };
const fmtDate = iso => iso ? iso.split('-').reverse().join('.') : '—';
const sumVals = o => Object.values(o).reduce((a, b) => a + b, 0);
const avg = a => a.length ? Math.round(a.reduce((s, x) => s + x.pct, 0) / a.length) : 0;
function hashStr(s) { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function normalizeId(id) { return String(id).replace(/^scp-?/i, '').trim().padStart(3, '0'); }
function getClass(id) { return SCP_CLASSES.find(c => c.id === id); }
function getRisk(id) { return RISK_CLASSES.find(r => r.id === id); }
function getSCP(id) { return SCP_OBJECTS.find(s => s.id === normalizeId(id)); }
const ye = s => String(s).toLowerCase().replace(/ё/g, 'е').trim();
function findClass(q) { q = ye(q); return SCP_CLASSES.find(c => c.id === q || ye(c.name) === q || ye(c.latin) === q); }
function findRisk(q) { q = ye(q); return RISK_CLASSES.find(r => r.id === q || ye(r.name) === q || ye(r.latin) === q); }
const RISK_ORDER = { low:1, moderate:2, high:3, critical:4, apocalyptic:5, unknown:0 };
const riskCls = id => 'r-' + (RISK_ORDER[id] !== undefined ? id : 'unknown');
function parseDate(str) {
    const m = String(str).match(/(\d{1,2})\.(\d{1,2})\.(\d{2,4})/);
    if (!m) return null;
    let y = +m[3]; if (y < 100) y += 2000;
    return new Date(y, +m[2] - 1, +m[1]);
}
const dateKey = s => { const d = parseDate(s); return d ? `${d.getDate()}.${d.getMonth() + 1}.${d.getFullYear() % 100}` : null; };
const dstr = d => `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()}`;
const MONTHS = ['Январь','Февраль','Март','Апрель','Май','Июнь','Июль','Август','Сентябрь','Октябрь','Ноябрь','Декабрь'];
const MONTHS_GEN = ['января','февраля','марта','апреля','мая','июня','июля','августа','сентября','октября','ноября','декабря'];
function parseFlags(args) {
    const pos = [], flags = {};
    for (let i = 0; i < args.length; i++) {
        const a = args[i];
        let m;
        if ((m = a.match(/^--?([a-zа-я]+)=(.+)$/i))) flags[m[1].toLowerCase()] = m[2];
        else if (/^--[a-zа-я]+$/i.test(a)) { const k = a.slice(2).toLowerCase(); const nx = args[i + 1]; if (nx !== undefined && !nx.startsWith('-')) { flags[k] = nx; i++; } else flags[k] = true; }
        else pos.push(a);
    }
    return { pos, flags };
}
function levenshtein(a, b) {
    if (!a.length) return b.length; if (!b.length) return a.length;
    const m = [];
    for (let i = 0; i <= b.length; i++) m[i] = [i];
    for (let j = 0; j <= a.length; j++) m[0][j] = j;
    for (let i = 1; i <= b.length; i++)
        for (let j = 1; j <= a.length; j++)
            m[i][j] = b[i-1] === a[j-1] ? m[i-1][j-1] : Math.min(m[i-1][j-1] + 1, m[i][j-1] + 1, m[i-1][j] + 1);
    return m[b.length][a.length];
}
function wrapLines(s, w = 78, ind = '') {
    const out = []; let line = '';
    String(s).split(/\s+/).forEach(word => {
        if ((line + ' ' + word).trim().length > w) { out.push(ind + line.trim()); line = word; } else line += ' ' + word;
    });
    if (line.trim()) out.push(ind + line.trim());
    return out.join('\n');
}

// countdown(дата, { настройки }) — таймер где угодно. Возвращает элемент (у него есть .stop()).
function countdown(when, o = {}) {
    const target = typeof when === 'number' ? when : Date.parse(when);
    if (isNaN(target)) { print('countdown: неверная дата «' + when + '»', 'error'); return null; }
    const c = Object.assign({ style:'fancy', title:'ТАЙМЕР', sub:'до запуска', done:'ВРЕМЯ ВЫШЛО', doneSub:'', days:false, sound:true, parent:output, onDone:null }, o);
    const esc = s => String(s).replace(/[&<>]/g, ch => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;' }[ch]));
    const two = n => String(n).padStart(2, '0');
    const units = (c.days ? [['d', 'дни']] : []).concat([['h', 'часы'], ['m', 'минуты'], ['s', 'секунды']]);
    const el = document.createElement('div');
    if (c.style === 'line') el.className = 'line cd-line';
    else {
        el.className = 'countdown';
        el.innerHTML = `<div class="cd-title">${esc(c.title)}</div><div class="cd-sub">${esc(c.sub)}</div><div class="cd-time">`
            + units.map(([k, n]) => `<div class="cd-unit"><b data-u="${k}">--</b><i>${n}</i></div>`).join('<span class="cd-sep">:</span>')
            + '</div><div class="cd-bar"><span></span></div>';
    }
    c.parent.appendChild(el);
    if (c.parent === output) output.scrollTop = output.scrollHeight;

    let first = true, iv;
    const put = (node, v) => { const t = two(v); if (node.textContent === t) return; node.textContent = t; node.classList.remove('flip'); void node.offsetWidth; node.classList.add('flip'); };
    const finish = () => {
        clearInterval(iv);
        if (c.style === 'line') { el.className = 'line cd-line success'; el.textContent = `${c.title} ▸ ${c.done}`; }
        else { el.classList.remove('final'); el.innerHTML = `<div class="cd-title">${esc(c.title)}</div><div class="cd-done">${esc(c.done)}</div>` + (c.doneSub ? `<div class="cd-sub">${esc(c.doneSub)}</div>` : ''); }
        if (!first && c.sound) sfx('stageC');      // звук, только если время вышло на глазах
        if (c.onDone) c.onDone(first);             // аргумент true — таймер был уже просрочен при создании
    };
    const tick = () => {
        if (!el.isConnected) { clearInterval(iv); return; }      // после clear таймер сам останавливается
        const ms = target - nowMs();
        if (ms <= 0) return finish();
        const s = Math.floor(ms / 1000), fin = s < 60;
        const p = { d:Math.floor(s / 86400), h:c.days ? Math.floor(s % 86400 / 3600) : Math.floor(s / 3600), m:Math.floor(s % 3600 / 60), s:s % 60 };
        if (c.style === 'line') {
            el.className = 'line cd-line' + (fin ? ' warn' : '');
            el.textContent = `${c.title} ▸ ` + (c.days ? p.d + 'д ' : '') + `${two(p.h)}:${two(p.m)}:${two(p.s)}`;
        } else {
            units.forEach(([k]) => put(el.querySelector(`[data-u="${k}"]`), p[k]));
            el.querySelector('.cd-bar span').style.width = ((60 - p.s) / 60 * 100) + '%';
            el.classList.toggle('final', fin);
        }
        first = false;
    };
    iv = setInterval(tick, 250);
    tick();
    el.stop = () => clearInterval(iv);
    return el;
}
  
