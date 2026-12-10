// ============================================================================
//  ПРОЕКТЫ: Arion, Sentinel (из data.js)
// ============================================================================
const canon = s => String(s).toLowerCase().replace(/[сcс]/g, 'c').replace(/м/g, 'm').replace(/а/g, 'a').replace(/е/g, 'e').replace(/о/g, 'o').replace(/f/g, 'ф').replace(/\s+/g, '');
// Правило скрытых фаз: фаза с hidden:true не существует для игрока, пока endDate предыдущей фазы равен null.
// ВСЕ команды, файлы, подсказки и счётчики проекта работают через P.groups / P.all, а они считаются только по видимым группам.
function visibleGroups(full) {
    const out = []; let prevVis = true;
    full.forEach((g, i) => { const vis = !g.hidden || (i > 0 && prevVis && full[i - 1].end != null); if (vis) out.push(g); prevVis = vis; });
    return out;
}
function makeProject(key, name, risks, full) {
    const P = { key, name, risks, full };
    Object.defineProperties(P, {
        groups:{ get() { return visibleGroups(full); }, enumerable:true },
        all:{ get() { return this.groups.flatMap(g => g.tasks); }, enumerable:true },
        progress:{ get() { return avg(this.all); }, enumerable:true },
        hiddenIds:{ get() { const vis = new Set(this.groups); return new Set(full.filter(g => !vis.has(g)).flatMap(g => g.tasks.map(t => canon(t.id)))); } }
    });
    // Упоминания скрытых фаз и задач в тексте видимых задач закрываются чёрной плашкой (без lookbehind: работает на старых iPhone)
    P.scrub = function (text) {
        const vis = new Set(this.groups), hid = full.filter(g => !vis.has(g));
        if (!hid.length || !text) return text;
        const ids = hid.flatMap(g => [g.id, ...g.tasks.map(t => t.id)]).sort((a, b) => b.length - a.length).map(x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
        return String(text).replace(new RegExp('(^|[^A-Za-z0-9.])((?:фаз[аыуе]\\s+)?(?:' + ids.join('|') + '))(?![A-Za-z0-9])', 'g'), '$1[ДАННЫЕ УДАЛЕНЫ]');
    };
    return P;
}
const phaseGroups = (D2) => D2.phases.map((p, i) => ({ id:p.id, num:String(i + 1), dir:p.id.toLowerCase(), label:p.label, start:p.startDate, end:p.endDate, budget:p.budget, spent:p.spent, hidden:!!p.hidden, tasks:D2.subPhases.filter(t => t.phaseId === p.id) }));
const PROJ = {
    arion: makeProject('arion', 'Arion', DATA.arion.risks, [
        ...DATA.arion.phases.map((p, i) => ({ id:p.id, num:String(i + 1), dir:'phase' + (i + 1), label:p.label, start:p.startDate, end:p.endDate, hidden:!!p.hidden, tasks:DATA.arion.subPhases.filter(t => t.phaseId === p.id) })),
        { id:'fleet', num:'6', dir:'fleet', label:'Флот и судостроение', start:null, end:null, tasks:DATA.arion.fleetPhases, flat:true, alias:['флот'] }
    ]),
    sentinel: makeProject('sentinel', 'Sentinel', DATA.sentinel.risks, [
        { id:'underground', num:'1', dir:'underground', label:'Sentinel A — Подземная часть', start:null, end:null, tasks:DATA.sentinel.undergroundPhases, alias:['c','under','подземная'] },
        { id:'surface', num:'2', dir:'surface', label:'Sentinel A — Наземная часть', start:null, end:null, tasks:DATA.sentinel.surfacePhases, alias:['m','наземная'] }
    ]),
    atlas: makeProject('atlas', 'Atlas', DATA.atlas.risks, phaseGroups(DATA.atlas)),
    solaris: makeProject('solaris', 'Solaris', DATA.solaris.risks, phaseGroups(DATA.solaris))
};
function findGroup(P, q) {
    q = canon(q);
    return P.groups.find(g => canon(g.id) === q || g.num === q || canon(g.dir) === q || (g.alias || []).some(a => canon(a) === q));
}
function findTask(P, q) { q = canon(q); return P.all.find(t => canon(t.id) === q); }
function groupOf(P, t) { return P.groups.find(g => g.tasks.includes(t)); }
function taskStatus(t) {
    if (t.pct >= 100) return 'done';
    if (t.endDate && new Date(t.endDate + 'T00:00:00') < TODAY) return 'overdue';
    return t.pct > 0 ? 'progress' : 'todo';
}
const ST_ICON = { done:'✔', progress:'▶', todo:'○', overdue:'!' };
const ST_NAME = { done:'готово', progress:'в работе', todo:'не начато', overdue:'ПРОСРОЧЕНО' };
const ST_CLS = { done:'success', progress:'warn', todo:'dim', overdue:'error' };
const depsOf = (P, t) => (t.dependencies || []).map(id => findTask(P, id) || { id:P.hiddenIds && P.hiddenIds.has(canon(id)) ? '—' : id, name:'(вне проекта)', pct:0, dependencies:[], missing:true });
const dependents = (P, t) => P.all.filter(x => (x.dependencies || []).some(d => canon(d) === canon(t.id)));
function etaOf(t) {
    if (t.pct >= 100) return { text:'выполнено' };
    if (!t.startDate || t.pct <= 0) return { text:'нет данных (задача не начата)' };
    const start = new Date(t.startDate + 'T00:00:00');
    const days = Math.max(1, Math.round((TODAY - start) / 86400000));
    const rate = t.pct / days;
    const left = Math.ceil((100 - t.pct) / rate);
    const eta = new Date(TODAY.getTime() + left * 86400000);
    return { date:eta, days:left, text:`${dstr(eta)} (через ~${cnt(left, 'день')}, темп ${rate.toFixed(1)}%/сут.)` };
}
function taskCardText(P, t) {
    const g = groupOf(P, t), s = taskStatus(t);
    const L = [];
    L.push(`═══ ${t.id} — ${t.name} ═══`);
    L.push(`Проект: ${P.name} · Раздел: ${g ? g.label : '—'}`);
    L.push(`Статус: ${ST_NAME[s]} · ${t.pct}%  ${bar(t.pct)}`);
    L.push(`Начало: ${fmtDate(t.startDate)} · Окончание: ${fmtDate(t.endDate)}`);
    const d = depsOf(P, t);
    L.push('Зависит от: ' + (d.length ? d.map(x => x.id).join(', ') : 'нет'));
    const r = dependents(P, t);
    L.push('Нужна для: ' + (r.length ? r.map(x => x.id).join(', ') : 'нет'));
    L.push('');
    L.push('Описание:'); L.push(wrapLines(P.scrub ? P.scrub(t.description || '—') : (t.description || '—'), 90, '  '));
    L.push(''); L.push('Характеристики:'); L.push(wrapLines(P.scrub ? P.scrub(t.characteristics || '—') : (t.characteristics || '—'), 90, '  '));
    return L.join('\n');
}
function projectTaskFiles(key, groupId) {
    const P = PROJ[key], g = P.groups.find(x => x.id === groupId), out = {};
    if (!g) return null;
    g.tasks.forEach(t => { out[t.id + '.txt'] = F(() => taskCardText(P, t)); });
    return out;
}
function projectDirs(key) {
    const P = PROJ[key], out = {};
    P.groups.filter(g => !g.flat).forEach(g => { out[g.dir] = D(projectTaskFiles(key, g.id)); });
    return out;
}
function groupLine(g) { return `  ${pad(g.num, 2)} ${pad(g.dir, 11)} ${pad(g.label.length > 44 ? g.label.slice(0, 43) + '…' : g.label, 44)} ${bar(avg(g.tasks), 14)} ${lpad(avg(g.tasks), 3)}%  (${g.tasks.length})`; }
function countsOf(tasks) { const c = { done:0, progress:0, todo:0, overdue:0 }; tasks.forEach(t => c[taskStatus(t)]++); return c; }
function projectStatusText(key) {
    const P = PROJ[key], c = countsOf(P.all), L = [];
    L.push(`═══ ${P.name.toUpperCase()}: СВОДКА ═══`);
    L.push(`Дата отчёта: ${dstr(TODAY)}`);
    L.push(`Общий прогресс: ${P.progress}%  ${bar(P.progress, 30)}`);
    L.push(`Задач: ${P.all.length} · готово ${c.done} · в работе ${c.progress} · не начато ${c.todo} · просрочено ${c.overdue}`);
    L.push(''); P.groups.forEach(g => L.push(groupLine(g)));
    return L.join('\n');
}
function riskLevel(score) { return score >= 0.2 ? 'ВЫСОКИЙ' : score >= 0.1 ? 'СРЕДНИЙ' : 'НИЗКИЙ'; }
function risksText(key) {
    const P = PROJ[key], L = [`═══ РИСКИ ПРОЕКТА ${P.name.toUpperCase()} ═══`, `${pad('Риск', 34)} ${lpad('вер.', 5)} ${lpad('влиян.', 7)} ${lpad('оценка', 7)}  уровень`];
    [...P.risks].sort((a, b) => b.probability * b.impact - a.probability * a.impact).forEach(r => {
        const sc = r.probability * r.impact;
        L.push(`${pad(r.name, 34)} ${lpad(Math.round(r.probability * 100) + '%', 5)} ${lpad(Math.round(r.impact * 100) + '%', 7)} ${lpad(sc.toFixed(2), 7)}  ${bar(sc * 100 / 0.5, 10)} ${riskLevel(sc)}`);
    });
    const tot = P.risks.reduce((s, r) => s + r.probability * r.impact, 0);
    L.push('', `Суммарная оценка: ${tot.toFixed(2)} (среднее ${(tot / P.risks.length).toFixed(2)})`);
    return L.join('\n');
}
function budgetText(key) {
    const L = [];
    if (key === 'arion') {
        const A = DATA.arion, names = { fleet:'Флот и судостроение' };
        A.phases.forEach(p => names[p.id] = p.label);
        const total = sumVals(A.budgetByPhase), spent = sumVals(A.spentByPhase);
        L.push('═══ БЮДЖЕТ ARION (млн $) ═══', `${pad('Раздел', 34)} ${lpad('план', 6)} ${lpad('потрачено', 10)} ${lpad('остаток', 8)}`);
        Object.keys(A.budgetByPhase).forEach(k => {
            const b = A.budgetByPhase[k], s = A.spentByPhase[k] || 0;
            L.push(`${pad(names[k] || k, 34)} ${lpad(b, 6)} ${lpad(s, 10)} ${lpad(b - s, 8)}  ${b ? bar(s / b * 100, 10) : ''}`);
        });
        L.push('', `ИТОГО: план $${total} млн · потрачено $${spent} млн · остаток $${total - spent} млн  ${bar(total ? spent / total * 100 : 0, 20)} ${total ? Math.round(spent / total * 100) : 0}%`);
    } else {
        const P = PROJ[key];
        const total = P.groups.reduce((s, g) => s + (g.budget || 0), 0), spent = P.groups.reduce((s, g) => s + (g.spent || 0), 0);
        L.push(`═══ БЮДЖЕТ ${P.name.toUpperCase()} ═══`);
        P.groups.forEach(g => L.push(`  ${pad(g.id, 4)} ${pad(g.label.slice(0, 46), 46)} план ${lpad(g.budget || 0, 5)} · потрачено ${lpad(g.spent || 0, 5)}`));
        L.push('', total ? `ИТОГО: план ${total} · потрачено ${spent}` : 'Бюджет проекта ещё не утверждён (во всех разделах 0).');
    }
    return L.join('\n');
}
function oilText(chart = true) {
    const O = DATA.arion.oilPrices, max = Math.max(...O.map(o => o.value)), L = ['═══ ЦЕНА НЕФТИ ARION (USD/барр) ═══'];
    O.forEach((o, i) => {
        const prev = i ? O[i - 1].value : null;
        const ch = prev ? ` ${o.value >= prev ? '▲' : '▼'} ${Math.abs(Math.round((o.value - prev) / prev * 100))}%` : '';
        L.push(`${pad(o.month, 12)} ${lpad(o.value, 5)}  ${chart ? '█'.repeat(Math.round(o.value / max * 34)) : ''}${ch}`);
    });
    const last = O[O.length - 1], first = O.find(o => o.value > 0);
    L.push('', `Последняя цена: $${last.value} (${last.month}). Рост с ${first.month}: ×${(last.value / first.value).toFixed(1)}.`);
    return L.join('\n');
}
const PROJECTS = {
    arion:{ name:'Arion', get progress() { return PROJ.arion.progress; } },
    sentinel:{ name:'Sentinel', get progress() { return PROJ.sentinel.progress; } },
    atlas:{ name:'Atlas', get progress() { return PROJ.atlas.progress; } },
    solaris:{ name:'Solaris', get progress() { return PROJ.solaris.progress; } },
    oil:{ price:DATA.arion.oilPrices[DATA.arion.oilPrices.length - 1].value, currency:'USD/барр', period:DATA.arion.oilPrices[DATA.arion.oilPrices.length - 1].month }
};
function trackDash(s) { if (addX('dash', s)) saveState(); }

// ---------- Карточка SCP (цвет по классу риска) ----------
function printSCP(scp) {
    const cls = getClass(scp.class), risk = getRisk(scp.risk), rc = riskCls(scp.risk);
    print(`═══════════ SCP-${scp.id} — ${scp.name} ═══════════`, rc);
    print(`  Класс:      ${cls ? cls.name + ' (' + cls.latin + ')' : scp.class}`);
    print(`  Риск:       ${risk ? risk.name + ' (' + risk.latin + ')' : scp.risk}`, rc);
    print(`  Обнаружен:  ${scp.date}`);
    print(`  Кто:        ${scp.discoverer}`);
    print(`  Содержание: ${scp.conditions}`);
    print('');
    print(`  Описание:`);
    print('  ' + scp.description, 'dim');
    if (scp.addendum) { print(''); print('  ДОПОЛНЕНИЕ:', 'warn'); print('  ' + scp.addendum, 'dim'); }
    print('═════════════════════════════════════', rc);
    state.scpsViewed.add(scp.id);
    saveState();
    checkAchievements();
}
const SCP_SUBS = [
    ['list',     '[--class X] [--risk Y]',               'список объектов'],
    ['show',     '<номер>',                              'карточка объекта'],
    ['search',   '<текст>',                              'поиск'],
    ['random',   '',                                     'случайный объект'],
    ['date',     '<дд.мм.гг>',                           'найденные в этот день'],
    ['stats',    '',                                     'статистика реестра'],
    ['sort',     '<id|name|class|risk|date> [--desc]',   'сортировка'],
    ['compare',  '<a> <b>',                              'сравнить два объекта'],
    ['timeline', '',                                     'хронология обнаружений'],
    ['by',       '[имя]',                                'кто что обнаружил']
];

// ---------- Попап достижений (очередь) ----------
const popupQueue = []; let popupBusy = false;
function showPopup(ach) { popupQueue.push(ach); if (!popupBusy) nextPopup(); }
function nextPopup() {
    const a = popupQueue.shift();
    if (!a) { popupBusy = false; return; }
    popupBusy = true;
    popup.innerHTML = '';
    const t = document.createElement('div'); t.className = 'title'; t.textContent = (a.stageEnd ? '♛ ' : '★ ') + a.name;
    const d = document.createElement('div'); d.className = 'desc'; d.textContent = a.desc;
    popup.appendChild(t); popup.appendChild(d);
    popup.classList.add('show');
    setTimeout(() => { popup.classList.remove('show'); setTimeout(nextPopup, 350); }, 3200);
}

