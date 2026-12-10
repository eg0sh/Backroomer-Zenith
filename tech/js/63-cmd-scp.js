// ============================================================================
//                          КОМАНДЫ — ЧАСТЬ 2: SCP, классы, организации, проекты
// ============================================================================
function scpLine(s) {
    const c = getClass(s.class), r = getRisk(s.risk);
    return [`  SCP-${s.id}  ${pad(s.name.length > 30 ? s.name.slice(0, 29) + '…' : s.name, 30)} ${pad(c ? c.name : s.class, 13)} ${pad(r ? r.name : s.risk, 12)} ${s.date}`, riskCls(s.risk)];
}
function printSCPList(list, title) {
    if (title) print(title, 'head');
    if (!list.length) return print('  (ничего не найдено)', 'dim');
    list.forEach(s => { const [t, c] = scpLine(s); print(t, c); });
    print(`Всего: ${list.length}`, 'dim');
}
function scpArg(a) { const s = getSCP(a); if (!s) err('Такого SCP нет: ' + a + ' (формат: 173 или SCP-173)'); return s; }

def('scp', { d:'реестр SCP: list, show, search, random, date, stats, sort, compare, timeline, by', u:'scp <подкоманда> …',
  ex:['scp list','scp list --class euclid','scp list --risk keter','scp show 000','scp search шум','scp random','scp date 6.03.26','scp stats','scp sort risk --desc','scp compare 001 043','scp timeline','scp by BEZL_gaming'],
  more:'  Список: введите scp без аргументов',
  fn(args) {
    const sub = (args[0] || '').toLowerCase();
    const { pos, flags } = parseFlags(args.slice(1));
    if (!sub) { print('═══ SCP: ПОДКОМАНДЫ ═══', 'head'); SCP_SUBS.forEach(([n, a, d]) => print(`  scp ${pad(n, 9)} ${pad(a, 36)} ${d}`, 'dim')); print('  scp <номер> — карточка объекта', 'dim'); return; }
    if (/^(scp-?)?\d+$/.test(sub)) { const s = getSCP(sub); return s ? printSCP(s) : err('Такого SCP нет: ' + sub); }
    switch (sub) {
        case 'list': {
            let list = SCP_OBJECTS.slice(), t = 'ВСЕ SCP-ОБЪЕКТЫ';
            if (flags.class) {
                const c = findClass(String(flags.class));
                if (!c) return err('Нет такого класса. Список: class');
                list = list.filter(s => s.class === c.id); t = `SCP КЛАССА «${c.name.toUpperCase()}»`; bump('listClass');
            }
            if (flags.risk) {
                const r = findRisk(String(flags.risk));
                if (!r) return err('Нет такого класса риска. Список: class risk');
                list = list.filter(s => s.risk === r.id); t += ` · РИСК «${r.name.toUpperCase()}»`;
            }
            return printSCPList(list, '═══ ' + t + ' ═══');
        }
        case 'show': { if (!pos[0]) return err('Формат: scp show <номер>'); const s = scpArg(pos[0]); if (s) printSCP(s); return; }
        case 'search': {
            const q = ye(pos.join(' ')); if (!q) return err('Формат: scp search <текст>');
            return printSCPList(SCP_OBJECTS.filter(s => ye(s.name + ' ' + s.description + ' ' + s.id + ' ' + s.discoverer).includes(q)), `═══ ПОИСК: «${q}» ═══`);
        }
        case 'random': return printSCP(rand(SCP_OBJECTS));
        case 'date': {
            if (!pos[0]) return err('Формат: scp date <дд.мм.гг>, например 6.03.26');
            const k = dateKey(pos[0]); if (!k) return err('Не похоже на дату. Пример: 6.03.26');
            return printSCPList(SCP_OBJECTS.filter(s => dateKey(s.date) === k), `═══ ОБНАРУЖЕНЫ ${pos[0]} ═══`);
        }
        case 'stats': {
            print('═══ СТАТИСТИКА РЕЕСТРА ═══', 'head');
            print(`Объектов: ${SCP_OBJECTS.length}`);
            print(''); print('По классам:', 'warn');
            SCP_CLASSES.forEach(c => { const n = SCP_OBJECTS.filter(s => s.class === c.id).length; if (n) print(`  ${pad(c.name, 14)} ${pad('█'.repeat(n), 24)} ${n}`); });
            print(''); print('По риску:', 'warn');
            RISK_CLASSES.forEach(r => { const n = SCP_OBJECTS.filter(s => s.risk === r.id).length; print(`  ${pad(r.name, 14)} ${pad('█'.repeat(n), 24)} ${n}`, riskCls(r.id)); });
            const { known } = sortedByDate();
            print(''); print(`Первый: SCP-${known[0].s.id} (${known[0].s.date}) · последний: SCP-${known[known.length - 1].s.id} (${known[known.length - 1].s.date})`, 'dim');
            return;
        }
        case 'sort': {
            const key = (pos[0] || 'id').toLowerCase(), desc = !!flags.desc;
            const cmp = {
                id: (a, b) => a.id.localeCompare(b.id),
                name: (a, b) => a.name.localeCompare(b.name, 'ru'),
                class: (a, b) => (getClass(a.class) || { name:a.class }).name.localeCompare((getClass(b.class) || { name:b.class }).name, 'ru'),
                risk: (a, b) => (RISK_ORDER[a.risk] || 0) - (RISK_ORDER[b.risk] || 0) || a.id.localeCompare(b.id),
                date: (a, b) => ((parseDate(a.date) || 0) - (parseDate(b.date) || 0)) || a.id.localeCompare(b.id)
            }[key];
            if (!cmp) return err('Ключи сортировки: id, name, class, risk, date');
            const list = SCP_OBJECTS.slice().sort(cmp); if (desc) list.reverse();
            state.x.sortUsed = state.x.sortUsed || []; if (!state.x.sortUsed.includes(key)) state.x.sortUsed.push(key);
            setMax('sortKeys', state.x.sortUsed.length);
            return printSCPList(list, `═══ СОРТИРОВКА: ${key}${desc ? ' (по убыванию)' : ''} ═══`);
        }
        case 'compare': {
            if (pos.length < 2) return err('Формат: scp compare <номер> <номер>');
            const a = scpArg(pos[0]), b = a && scpArg(pos[1]);
            if (!a || !b) return;
            if (a.id === b.id) return err('Нужны два разных объекта.');
            const ca = getClass(a.class), cb = getClass(b.class), ra = getRisk(a.risk), rb = getRisk(b.risk);
            const W = 28, row = (l, x, y) => print(`  ${pad(l, 11)} ${pad(String(x).slice(0, W), W)} ${String(y).slice(0, W)}`);
            print(`═══ СРАВНЕНИЕ: SCP-${a.id} ⇄ SCP-${b.id} ═══`, 'head');
            row('', 'SCP-' + a.id, 'SCP-' + b.id);
            row('Название', a.name, b.name); row('Класс', ca ? ca.name : a.class, cb ? cb.name : b.class);
            row('Риск', ra ? ra.name : a.risk, rb ? rb.name : b.risk); row('Дата', a.date, b.date);
            row('Кто нашёл', discKey(a.discoverer) || '—', discKey(b.discoverer) || '—');
            print('');
            const ka = RISK_ORDER[a.risk] || 0, kb = RISK_ORDER[b.risk] || 0;
            print(ka === kb ? '  Риск одинаков.' : `  Опаснее: SCP-${ka > kb ? a.id : b.id}.`, ka === kb ? 'dim' : riskCls(ka > kb ? a.risk : b.risk));
            const da = parseDate(a.date), db = parseDate(b.date);
            if (da && db) { const dd = Math.round((db - da) / 86400000); print(dd === 0 ? '  Обнаружены в один день.' : `  SCP-${dd > 0 ? a.id : b.id} обнаружен раньше на ${Math.abs(dd)} дн.`, 'dim'); }
            print(`  Описание SCP-${a.id}: ` + (a.description.length > 110 ? a.description.slice(0, 110) + '…' : a.description), 'dim');
            print(`  Описание SCP-${b.id}: ` + (b.description.length > 110 ? b.description.slice(0, 110) + '…' : b.description), 'dim');
            addX('compare', [a.id, b.id].sort().join('-')); saveState();
            return;
        }
        case 'timeline': {
            const { known, unknown } = sortedByDate(), groups = [];
            known.forEach(({ s, d }) => { const k = dstr(d), g = groups[groups.length - 1]; if (g && g.k === k) g.items.push(s); else groups.push({ k, items:[s] }); });
            print('═══ ХРОНОЛОГИЯ ОБНАРУЖЕНИЙ ═══', 'head');
            groups.forEach(g => print(`  ${g.k}  ${pad('█'.repeat(g.items.length), 14)} ${g.items.map(s => s.id).join(' ')}`));
            if (unknown.length) print('  дата неизвестна: ' + unknown.map(s => s.id).join(' '), 'dim');
            print(`Дней с находками: ${groups.length} · всего объектов: ${known.length + unknown.length}`, 'dim');
            bump('timeline'); return;
        }
        case 'by': {
            const m = discovererMap(), q = pos.join(' ').toLowerCase();
            bump('scpBy');
            if (!q) { print(genDiscoverers()); return print('Подробнее: scp by <имя>', 'dim'); }
            const keys = Object.keys(m).filter(k => k.toLowerCase().includes(q));
            if (!keys.length) return err('Такого автора нет. Список: scp by');
            keys.forEach(k => printSCPList(m[k], `═══ ОБНАРУЖИЛ: ${k} ═══`));
            return;
        }
        default: err('Неизвестная подкоманда. Список: scp');
    }
}});

def('class', { d:'классы объектов и классы риска', u:'class [list] | class <название> | class risk [название]', ex:['class','class euclid','class risk','class risk keter'], fn(args) {
    if ((args[0] || '').toLowerCase() === 'risk') {
        if (args[1]) { const r = findRisk(args[1]); if (!r) return err('Нет такого класса риска.'); print(`${r.name} (${r.latin})`, riskCls(r.id)); print(wrapLines(r.description, 78, '  ')); return; }
        print('═══ КЛАССЫ РИСКА ═══', 'head');
        RISK_CLASSES.forEach(r => { print(`${r.name} (${r.latin})`, riskCls(r.id)); print(wrapLines(r.description, 78, '  '), 'dim'); });
        return;
    }
    if (!args[0] || args[0].toLowerCase() === 'list') { print('═══ КЛАССЫ ОБЪЕКТОВ ═══', 'head'); SCP_CLASSES.forEach(c => print(`  ${pad(c.name, 14)} ${c.latin}`)); return print('class <название> — подробнее · class risk — классы риска', 'dim'); }
    const c = findClass(args.join(' ')); if (!c) return err('Нет такого класса. Список: class');
    print(`═══ ${c.name.toUpperCase()} (${c.latin}) ═══`, 'head');
    print(wrapLines(c.description, 78, '  ')); print('  Пример: ' + c.example, 'dim');
    state.classesViewed.add(c.id); saveState();
}});

function orgTreeOf(o, pre = '') {
    print(`${pre}${o.name}${o.subtitle ? ' — ' + o.subtitle : ''}`, 'warn');
    print(`${pre}├─ Основана: ${o.founded}`);
    print(`${pre}├─ Участники`);
    const mem = o.keyMembers.split(',').map(s => s.trim()).filter(Boolean);
    mem.forEach((m, i) => print(`${pre}│   ${i === mem.length - 1 ? '└─' : '├─'} ${m}`, 'dim'));
    print(`${pre}└─ Ранги`);
    const rk = o.ranks.split(',').map(s => s.trim()).filter(Boolean);
    rk.forEach((m, i) => print(`${pre}    ${i === rk.length - 1 ? '└─' : '├─'} ${m}`, 'dim'));
}
def('org', { d:'организации и их структура', u:'org [list] | org <название|номер> | org tree [название]', ex:['org','org 1','org К.О.Н.Т.У.Р','org tree'], fn(args) {
    if ((args[0] || '').toLowerCase() === 'tree') {
        const q = args.slice(1).join(' ').toLowerCase();
        const list = q ? ORGANIZATIONS.filter(o => o.name.toLowerCase().includes(q)) : ORGANIZATIONS;
        if (!list.length) return err('Такой организации нет.');
        print('═══ СТРУКТУРА ОРГАНИЗАЦИЙ ═══', 'head');
        list.forEach(o => { orgTreeOf(o); print(''); state.orgsViewed.add(o.name); });
        bump('orgTree'); saveState(); return;
    }
    if (!args[0] || args[0].toLowerCase() === 'list') { print('═══ ОРГАНИЗАЦИИ ═══', 'head'); ORGANIZATIONS.forEach((o, i) => print(`  ${i + 1}. ${pad(o.name, 32)} с ${o.founded}`)); return print('org <номер|название> · org tree', 'dim'); }
    const q = args.join(' ').toLowerCase(), n = parseInt(q);
    const o = n >= 1 && n <= ORGANIZATIONS.length && String(n) === q ? ORGANIZATIONS[n - 1] : ORGANIZATIONS.find(x => x.name.toLowerCase().includes(q));
    if (!o) return err('Такой организации нет. Список: org');
    print(`═══ ${o.name.toUpperCase()} ═══`, 'head');
    if (o.subtitle) print(o.subtitle, 'warn');
    print('Основана: ' + o.founded); print('Участники: ' + o.keyMembers);
    print(''); print(wrapLines(o.description, 80)); print(''); print(wrapLines('Ранги: ' + o.ranks, 80), 'dim');
    state.orgsViewed.add(o.name); saveState();
}});

def('open', { d:'открыть страницу проекта', u:'open [страница]', ex:['open','open arion','open scp-objects'], fn(args) {
    if (!args[0]) { print('Страницы:', 'head'); Object.keys(PAGE_MAP).forEach(k => print(`  ${pad(k, 20)} ${PAGE_MAP[k]}`)); return; }
    const k = args[0].toLowerCase(), f = PAGE_MAP[k];
    if (!f) return err('Нет такой страницы. Список: open');
    state.pagesOpened.add(k); saveState();
    print('Открываю ' + f + '…', 'dim');
    try { window.open(f, '_blank'); } catch (e) {}
}});

// ---------- проекты: arion / sentinel ----------
function printTaskList(P, tasks) { tasks.forEach(t => { const s = taskStatus(t); print(`  ${ST_ICON[s]} ${pad(t.id, 6)} ${pad(t.name.length > 44 ? t.name.slice(0, 43) + '…' : t.name, 44)} ${bar(t.pct, 10)} ${lpad(t.pct, 3)}%  ${ST_NAME[s]}`, ST_CLS[s]); }); }
function depTree(P, t, rev, depth, seen, pre) {
    const list = rev ? dependents(P, t) : depsOf(P, t);
    list.forEach((x, i) => {
        const last = i === list.length - 1, s = x.missing ? 'todo' : taskStatus(x);
        print(`${pre}${last ? '└─ ' : '├─ '}${ST_ICON[s]} ${x.id} ${x.name} (${x.pct}%)`, ST_CLS[s]);
        if (depth < 4 && !x.missing && !seen.has(x.id)) { seen.add(x.id); depTree(P, x, rev, depth + 1, seen, pre + (last ? '   ' : '│  ')); }
    });
}
function projectCmd(key, args) {
    const P = PROJ[key]; trackDash(key);
    const sub = (args[0] || '').toLowerCase(), rest = args.slice(1);
    if (!sub) { print(projectStatusText(key)); print(''); print(`Подкоманды: list · phase <${key === 'sentinel' ? 'c|m' : '№'}> · task <id> · deps <id> [rev] · risks · overdue · eta <id> · timeline [раздел] · search <текст> · budget`, 'dim'); return; }
    const needTask = () => { if (!rest[0]) { err('Укажите id задачи, например ' + P.all[0].id); return null; } const t = findTask(P, rest[0]); if (!t) err('Нет такой задачи: ' + rest[0]); return t; };
    switch (sub) {
        case 'list': print(`═══ ${P.name.toUpperCase()}: РАЗДЕЛЫ ═══`, 'head'); P.groups.forEach(g => print(groupLine(g))); return;
        case 'phase': case 'part': case 'раздел': case 'фаза': {
            const g = rest[0] && findGroup(P, rest[0]);
            if (!g) return err('Нет такого раздела. Список: ' + key + ' list');
            print(`═══ ${g.label} ═══`, 'head');
            if (g.start) print(`Сроки: ${fmtDate(g.start)} — ${fmtDate(g.end)}`);
            if (g.budget !== undefined) print(`Бюджет: ${g.budget} · потрачено: ${g.spent || 0}`);
            print(`Прогресс: ${bar(avg(g.tasks), 20)} ${avg(g.tasks)}%`); print('');
            printTaskList(P, g.tasks); return;
        }
        case 'fleet': { const g = findGroup(P, 'fleet'); if (!g) return err('У этого проекта нет флота.'); print(`═══ ${g.label} ═══`, 'head'); printTaskList(P, g.tasks); return; }
        case 'task': { const t = needTask(); if (t) print(taskCardText(P, t)); return; }
        case 'deps': {
            const t = needTask(); if (!t) return;
            const rev = ['rev', 'reverse', '-r', 'обратно'].includes((rest[1] || '').toLowerCase());
            print(`═══ ${rev ? 'КТО ЗАВИСИТ ОТ' : 'ЗАВИСИМОСТИ'} ${t.id} — ${t.name} ═══`, 'head');
            const l = rev ? dependents(P, t) : depsOf(P, t);
            if (!l.length) print(rev ? '  От этой задачи никто не зависит.' : '  Зависимостей нет.', 'dim'); else depTree(P, t, rev, 0, new Set([t.id]), '  ');
            bump('deps'); return;
        }
        case 'risks': print(risksText(key)); bump('risk_' + key); return;
        case 'overdue': {
            const o = P.all.filter(t => taskStatus(t) === 'overdue');
            print(`═══ ПРОСРОЧЕННЫЕ ЗАДАЧИ ${P.name.toUpperCase()} ═══`, 'head');
            if (!o.length) return print('  Просроченных задач нет.', 'success');
            o.forEach(t => { const d = Math.round((TODAY - new Date(t.endDate + 'T00:00:00')) / 86400000); print(`  ! ${pad(t.id, 6)} ${pad(t.name.slice(0, 40), 40)} ${t.pct}%  просрочено на ${cnt(d, 'день')}`, 'error'); });
            return;
        }
        case 'eta': { const t = needTask(); if (t) { print(`${t.id} — ${t.name}`, 'head'); print('Прогноз завершения: ' + etaOf(t).text); } return; }
        case 'budget': print(budgetText(key)); return;
        case 'search': {
            const q = rest.join(' ').toLowerCase(); if (!q) return err('Формат: ' + key + ' search <текст>');
            const f = P.all.filter(t => (t.id + ' ' + t.name + ' ' + (t.description || '') + ' ' + (t.characteristics || '')).toLowerCase().includes(q));
            print(`═══ ПОИСК «${q}»: ${f.length} ═══`, 'head'); printTaskList(P, f); return;
        }
        case 'timeline': {
            const g0 = rest[0] ? findGroup(P, rest[0]) : null;
            if (rest[0] && !g0) return err('Нет такого раздела. Список: ' + key + ' list');
            const ts = s => Date.parse(s + 'T00:00:00'), DAY = 86400000;
            const parts = (g0 ? [g0] : P.groups).map(g => ({ g, tasks: g.tasks.filter(t => t.startDate && t.endDate).sort((a, b) => ts(a.startDate) - ts(b.startDate) || String(a.id).localeCompare(String(b.id))) })).filter(x => x.tasks.length);
            const T = parts.flatMap(x => x.tasks);
            if (!T.length) return print('Нет задач с датами.', 'dim');
            const s0 = Math.min(...T.map(t => ts(t.startDate))), e0 = Math.max(...T.map(t => ts(t.endDate))), span = Math.max(DAY, e0 - s0);
            const W = 44, LBL = 27, cut = (s, n) => s.length > n ? s.slice(0, n - 1) + '…' : s;
            const col = ms => Math.max(0, Math.min(W - 1, Math.floor((ms - s0) / span * W)));
            const axis = Array(W).fill('─'), lab = Array(W).fill(' '), months = [];
            const d0 = new Date(s0);
            for (let m = new Date(d0.getFullYear(), d0.getMonth(), 1); +m <= e0; m = new Date(m.getFullYear(), m.getMonth() + 1, 1)) months.push(m);
            const step = Math.max(1, Math.ceil(6 * months.length / W));
            months.forEach((m, i) => {
                const c = col(Math.max(+m, s0)); axis[c] = '┬';
                if (i % step) return;
                const t = MONTHS[m.getMonth()].slice(0, 3) + (i === 0 || m.getMonth() === 0 ? "'" + String(m.getFullYear()).slice(2) : '');
                for (let k = 0; k < t.length && c + k < W; k++) lab[c + k] = t[k];
            });
            const tc = +TODAY >= s0 && +TODAY <= e0 ? col(+TODAY) : -1;
            if (tc >= 0) axis[tc] = '▼';
            print(`═══ ${P.name.toUpperCase()}: ГРАФИК${g0 ? ' · ' + g0.label : ''} ═══`, 'head');
            print(`${dstr(new Date(s0))} … ${dstr(new Date(e0))}`, 'dim');
            print(' '.repeat(LBL) + lab.join(''), 'dim');
            print(' '.repeat(LBL) + axis.join(''), 'dim');
            parts.forEach(({ g, tasks }) => {
                print(`── ${g.label} · ${avg(g.tasks)}% ──`, 'warn');
                tasks.forEach(t => {
                    const a = col(ts(t.startDate)), b = Math.max(a, col(ts(t.endDate))), len = b - a + 1, f = Math.round(len * t.pct / 100), s = taskStatus(t);
                    const row = Array(W).fill(' ');
                    for (let i = 0; i < len; i++) row[a + i] = i < f ? '█' : '░';
                    if (tc >= 0 && row[tc] === ' ') row[tc] = '┆';
                    print(`${ST_ICON[s]} ${pad(String(t.id).slice(0, 5), 5)} ${pad(cut(t.name, 18), 18)} ${row.join('')} ${lpad(t.pct, 3)}%`, ST_CLS[s]);
                });
            });
            print('█ выполнено · ░ осталось · ▼ ┆ сегодня · ! просрочено', 'dim');
            return;
        }
        default: {
            const g = findGroup(P, sub); if (g) return projectCmd(key, ['phase', sub]);
            const t = findTask(P, sub); if (t) return print(taskCardText(P, t));
            err('Неизвестная подкоманда. Список: ' + key);
        }
    }
}
['arion', 'sentinel', 'atlas', 'solaris'].forEach(k => def(k, { d:`проект ${PROJ[k].name}: фазы, задачи, зависимости, риски, ETA`, u:`${k} [list|phase|task|deps|risks|overdue|eta|timeline|search|budget]`,
    ex:[k, `${k} list`, `${k} ${k === 'sentinel' ? 'phase c' : 'phase 1'}`, `${k} task ${PROJ[k].all[0].id}`, `${k} deps ${PROJ[k].all[Math.min(3, PROJ[k].all.length - 1)].id}`, `${k} risks`, `${k} overdue`, `${k} eta ${PROJ[k].all[0].id}`],
    fn(args) { projectCmd(k, args); } }));
def('budget', { d:'бюджет проекта', u:'budget [arion|sentinel|atlas|solaris]', ex:['budget','budget sentinel','budget atlas'], fn(args) {
    const k = (args[0] || 'arion').toLowerCase(); if (!PROJ[k]) return err('Проекты: arion, sentinel, atlas, solaris');
    trackDash(k); print(budgetText(k));
}});
def('oil', { d:'цена нефти (данные Arion)', u:'oil [-n]', ex:['oil','oil -n  (без графика)'], fn(args) { trackDash('arion'); print(oilText(!args.includes('-n'))); } });

