// ============================================================================
//                          СИСТЕМНЫЕ КОМАНДЫ ФАЗЫ 3
//  Диалоги подтверждения, storage, settings, лимит вывода, changelog, map, требования к командам.
// ============================================================================

// ---------- диалог одной строкой (ввод перехватывает state.game) ----------
function ask(promptStr, onInput) { startGame({ name:'ask', prompt:promptStr, onInput }); }
const YES = ['y', 'н', 'да', 'yes'], NO = ['n', 'т', 'нет', 'no'];
const normSentence = s => ye(String(s)).replace(/[«»"'“”„.!]/g, '').replace(/\s+/g, ' ').trim();
// Двойное подтверждение: Y/N с описанием, затем полностью переписать предложение (3 попытки, опечатка отменяет).
function confirmDestroy({ lines, sentence, run }) {
    lines.forEach(l => print(l, 'warn'));
    ask('[Y/N]> ', t => {
        const k = t.trim().toLowerCase();
        if (YES.includes(k)) {
            endGame();
            print('Для подтверждения перепишите предложение полностью (регистр и пробелы не важны):', 'warn');
            print('  ' + sentence, 'head');
            let left = 3;
            ask('> ', t2 => {
                if (normSentence(t2) === normSentence(sentence)) { endGame(); run(); return; }
                left--;
                if (left <= 0) endGame('Предложение не совпало. Действие отменено.');
                else print(`Не совпало. ${leftWord(left)} ${cnt(left, 'попытка')}.`, 'error');
            });
        } else if (NO.includes(k)) endGame('Отменено.');
        else print('Введите Y или N.', 'dim');
    });
}

// ---------- категории хранилища ----------
const RECORD_STAT_KEYS = ['snakeBest', 'mazeWin', 'mazeWin3', 'memoryBest', 'guessBest', 'guessPerfect'];
const jlen = o => { try { return JSON.stringify(o).length; } catch (e) { return 0; } };
const homeDirOf = name => { const c = state.x.home.children[name]; return c && c.type === 'dir' ? c : null; };
const volRatio = () => { const l = jlen(volObject()) || 1, s = keyLen(SK.vol()) || l; return s / l; };
const STORAGE_CATS = [
    { id:'files', title:'файлы', desc:'ваши файлы и папки в ~ (кроме decrypted и cases); welcome.txt и notes вернутся',
      size:() => (jlen(state.x.home) - jlen(homeDirOf('decrypted')) - jlen(homeDirOf('cases'))) * volRatio(),
      clean() { const h = state.x.home.children; Object.keys(h).forEach(k => { if (k !== 'decrypted' && k !== 'cases') delete h[k]; }); const d = defaultHome().children; h['welcome.txt'] = d['welcome.txt']; h['notes'] = d['notes']; } },
    { id:'decrypted', title:'расшифрованное', desc:'содержимое ~/decrypted (достижения за расшифровку сохраняются)', size:() => jlen(homeDirOf('decrypted')) * volRatio(), clean() { const d = homeDirOf('decrypted'); if (d) d.children = {}; } },
    { id:'cases', title:'копии дел', desc:'содержимое ~/cases', size:() => jlen(homeDirOf('cases')) * volRatio(), clean() { const d = homeDirOf('cases'); if (d) d.children = {}; } },
    { id:'history', title:'история команд', desc:'список введённых команд (стрелки ↑/↓, history)', size:() => jlen(state.history) * volRatio(), clean() { state.history = []; state.historyIndex = -1; } },
    { id:'journal', title:'журнал улик', desc:'записи журнала улик', size:() => jlen(state.x.journal) * volRatio(), clean() { state.x.journal = []; } },
    { id:'achievements', title:'достижения', desc:'ВСЕ полученные достижения', size:() => jlen(state.unlocked), clean() { state.unlocked = {}; } },
    { id:'debug', title:'счётчики debug', desc:'статистика команд и действий (команда debug), числа для достижений', size:() => jlen(state.x.stats) + jlen(state.commandCounts) + jlen([...state.uniqueCommands]),
      clean() { state.x.stats = {}; state.commandCounts = {}; state.commands = 0; state.uniqueCommands = new Set(); state.wrongCommands = 0; state.secretAttempts = 0; } },
    { id:'records', title:'рекорды игр', desc:'личные рекорды в играх', size:() => jlen(state.x.records) + jlen(state.x.scores) + RECORD_STAT_KEYS.reduce((s, k) => s + (st(k) ? k.length + 6 : 0), 0),
      clean() { state.x.records = {}; state.x.scores = {}; RECORD_STAT_KEYS.forEach(k => { delete state.x.stats[k]; }); } },
    { id:'tutorial', title:'прогресс обучения', desc:'отметки о пройденных шагах обучения', size:() => jlen(state.x.tutorial), clean() { state.x.tutorial = null; } },
    { id:'settings', title:'настройки', desc:'настройки и доступность вернутся к значениям по умолчанию', size:() => jlen(state.settings), clean() { state.settings = defaultSettings(); applySettings(); } }
];
const fmtSize2 = n => n < 1024 ? Math.round(n) + ' Б' : n < 1048576 ? (n / 1024).toFixed(1).replace('.', ',') + ' КБ' : (n / 1048576).toFixed(2).replace('.', ',') + ' МБ';
const fmtPct = p => (Math.round(p * 10) / 10).toString().replace('.', ',') + '%';

function printStorage() {
    const u = storeUsage();
    print('═══ ХРАНИЛИЩЕ ═══', 'head');
    print(`[${bar(Math.min(100, u.fill), 30)}] ${fmtPct(u.fill)}`, u.fill >= 90 ? 'error' : u.fill >= 70 ? 'warn' : 'success');
    print(`  Занято: ${fmtNum(u.total)} из ~${fmtNum(STORE_LIMIT)} символов (считается весь адрес сайта: другие проекты делят это место).`, 'dim');
    print(`  Этот терминал: ${fmtNum(u.mine)} · другие проекты на адресе: ${fmtNum(u.other)}`, 'dim');
    print('');
    print('Категории (оценка размера на диске):', 'warn');
    let sum = 0;
    STORAGE_CATS.forEach(c => { const s = Math.max(0, c.size()); sum += s; print(`  ${pad(c.id, 13)} ${pad(c.title, 20)} ${lpad(fmtSize2(s), 9)}`, s > 0 ? '' : 'dim'); });
    print(`  ${pad('прочее', 13)} ${pad('копии и служебное', 20)} ${lpad(fmtSize2(Math.max(0, u.mine - sum)), 9)}`, 'dim');
    const bad = Object.keys(u.per).filter(k => k.startsWith('scp_term_bad_')).length;
    if (bad) print(`  Отложено повреждённых записей: ${bad}. Они не удаляются автоматически.`, 'dim');
    if (STORE.lastErr) print(`  ⚠ Последняя ошибка записи: ${new Date(STORE.lastErr.at).toLocaleTimeString('ru-RU')} (${STORE.lastErr.what}).`, 'error');
    print('');
    print('storage clean <категория> — очистить категорию (двойное подтверждение, без возможности восстановления)', 'dim');
    print('storage free — быстрые способы освободить место', 'dim');
}
function freeOptions() {
    const u = storeUsage(), r = volRatio();
    const copies = keyLen(SK.volPrev()) + keyLen(SK.corePrev()) + (TIME.machine ? 0 : keyLen(LEGACY_KEY));
    const last20 = jlen(state.history.slice(-20)), hist = Math.max(0, jlen(state.history) - last20) * r;
    const dec = jlen(homeDirOf('decrypted')) * r, cas = jlen(homeDirOf('cases')) * r;
    const o = [
        { k:'c', text:'сжать данные без потерь: убрать резервные копии и старый формат сохранения', size:copies, run() { lsDel(SK.volPrev()); lsDel(SK.corePrev()); if (!TIME.machine && lsGet(SK.core())) lsDel(LEGACY_KEY); } },
        { k:'h', text:'сократить историю команд до последних 20', size:hist, run() { state.history = state.history.slice(-20); state.historyIndex = state.history.length; } },
        { k:'d', text:'очистить ~/decrypted', size:dec, run() { const d = homeDirOf('decrypted'); if (d) d.children = {}; } },
        { k:'p', text:'удалить копии дел из ~/cases', size:cas, run() { const d = homeDirOf('cases'); if (d) d.children = {}; } }
    ];
    return { u, o: o.filter((x, i) => i === 0 || x.size > 0) };
}
function showStorageMenu(u) {
    const { o } = freeOptions(); u = u || storeUsage();
    print('');
    print(`⚠ Хранилище браузера заполнено на ${fmtPct(u.fill)}. Способы освободить место (достижения, счётчики, ваши файлы и журнал не затрагиваются):`, 'warn');
    o.forEach(x => print(`  ${x.k.toUpperCase()}  ${x.text} — освободится ~${fmtSize2(x.size)}`));
    print('Введите букву или нажмите Enter, чтобы пропустить. Полная картина: storage', 'dim');
    ask('[C/H/D/P]> ', t => {
        const k = t.trim().toLowerCase().replace('с', 'c').replace('н', 'h').replace('в', 'd').replace('з', 'p');   // русская раскладка: с н в з
        if (!k) return endGame('Пропущено.');
        const x = o.find(z => z.k === k);
        if (!x) return print('Введите одну из букв: ' + o.map(z => z.k.toUpperCase()).join(', ') + ' (или Enter).', 'dim');
        x.run(); saveNow(); endGame(`Готово. Занято теперь: ${fmtPct(storeUsage().fill)}.`);
    });
}
function checkStorageFill() {
    if (state.game || busy) return;
    const now = Date.now(); if (now - STORE.fillCheckAt < 30000) return; STORE.fillCheckAt = now;
    const u = storeUsage(), S = state.store; let top = 0; STORE_THRESHOLDS.forEach(t => { if (u.fill >= t) top = t; });
    if (u.fill < S.lastShown - 3) { S.lastShown = top; return; }          // место освободили — порог снова может сработать
    if (!top) return;
    const fresh = top > S.lastShown, remind = top === S.lastShown && top >= 90 && now - S.lastAt > 600000;
    if (!fresh && !remind) return;
    S.lastShown = top; S.lastAt = now; saveState(); showStorageMenu(u);
}
function hardReset() {
    ['core', 'corePrev', 'vol', 'volPrev'].forEach(n => lsDel(SK[n]()));
    if (!TIME.machine) lsDel(LEGACY_KEY);
    TIME.machine = false; ['core', 'corePrev', 'vol', 'volPrev'].forEach(n => lsDel('scp_term_tm_' + ({ core:'core', corePrev:'core_prev', vol:'vol', volPrev:'vol_prev' })[n]));
    print('Прогресс сброшен. Перезапуск...', 'success'); setTimeout(() => location.reload(), 800);
}
def('storage', { d:'хранилище: заполнение, категории, очистка', u:'storage | storage free | storage clean <категория>',
    ex:['storage','storage free','storage clean history','storage clean decrypted'],
    more:'  Категории: ' + STORAGE_CATS.map(c => c.id).join(', ') + '.\n  Очистка требует двойного подтверждения: сначала Y/N, затем нужно полностью переписать предложение.',
    fn(args) {
        const sub = (args[0] || '').toLowerCase();
        if (!sub) return printStorage();
        if (sub === 'free') return showStorageMenu();
        if (sub === 'clean') {
            const c = STORAGE_CATS.find(x => x.id === (args[1] || '').toLowerCase());
            if (!c) return err('Категория: ' + STORAGE_CATS.map(x => x.id).join(', '));
            const sz = Math.max(0, c.size());
            return confirmDestroy({
                lines:[`Будет удалено: ${c.title} — ${c.desc}.`, `Освободится примерно ${fmtSize2(sz)}. Это нельзя отменить.`, 'Продолжить?'],
                sentence:`Я подтверждаю удаление категории «${c.title}» без возможности восстановления.`,
                run() { c.clean(); saveNow(); print(`Категория «${c.title}» очищена. Занято: ${fmtPct(storeUsage().fill)}.`, 'success'); }
            });
        }
        err('Формат: storage | storage free | storage clean <категория>');
    } });
// reset защищён так же, как storage clean
COMMANDS.reset = { d:'сбросить достижения и весь прогресс', u:'reset', fn() {
    confirmDestroy({
        lines:['Будут удалены ВСЕ достижения, статистика, допуск, сеть, файлы и настройки. Это нельзя отменить.', 'Продолжить?'],
        sentence:'Я подтверждаю полный сброс прогресса без возможности восстановления.',
        run() { hardReset(); }
    });
} };

// ---------- лимит вывода консоли ----------
const CON = { asked:0, nextAt:0, lastAt:0, exempt:0 };
function checkConsoleLimit() {
    if (state.game || busy || CON.asked >= 3) return;
    const n = output.childElementCount - CON.exempt, need = CON.asked === 0 ? state.settings.consoleLimit : CON.nextAt;
    if (n < need) return;
    if (CON.asked > 0 && Date.now() - CON.lastAt < 180000) return;
    print('');
    print(`На экране уже ${cnt(n, 'строка')}. Очистить экран?`, 'warn');
    ask('[Y/N]> ', t => {
        const k = t.trim().toLowerCase();
        if (YES.includes(k)) { endGame(); output.innerHTML = ''; CON.asked = 0; CON.exempt = 0; }
        else if (NO.includes(k)) { endGame(); CON.asked++; CON.nextAt = output.childElementCount - CON.exempt + 600; CON.lastAt = Date.now(); if (CON.asked < 3) print('Хорошо. Спрошу позже, команда clear очищает экран в любой момент.', 'dim'); }
        else print('Введите Y или N.', 'dim');
    });
}
// clear сбрасывает счётчик отказов
COMMANDS.clear = { d:'очистить экран', u:'clear', fn() { output.innerHTML = ''; CON.asked = 0; CON.exempt = 0; } };

// ---------- settings ----------
function settingShow(d) {
    const v = state.settings[d.id];
    if (d.type === 'bool') return v ? 'вкл' : 'выкл';
    if (d.type === 'tri') return v === 'auto' ? 'auto' + (sysReducedMotion() ? ' (сейчас: вкл)' : ' (сейчас: выкл)') : (v === true || v === 'on' ? 'вкл' : 'выкл');
    if (d.type === 'enum') return d.names[v] || v;
    return String(v);
}
function settingParse(d, raw) {
    const r = ye(raw);
    if (d.type === 'bool') { if (['on', '1', 'да', 'вкл', 'true'].includes(r)) return true; if (['off', '0', 'нет', 'выкл', 'false'].includes(r)) return false; return undefined; }
    if (d.type === 'tri') { if (r === 'auto' || r === 'авто') return 'auto'; if (['on', '1', 'да', 'вкл'].includes(r)) return 'on'; if (['off', '0', 'нет', 'выкл'].includes(r)) return 'off'; return undefined; }
    if (d.type === 'enum') { const o = d.opts.find(x => x === r || ye(d.names[x]) === r); return o; }
    const n = parseInt(r); return Number.isFinite(n) && n >= d.min && n <= d.max ? n : undefined;
}
def('settings', { d:'настройки и доступность', u:'settings | settings <номер|имя> <значение> | settings reset',
    ex:['settings','settings 5 вкл','settings fontSize large','settings palette deut','settings volSfx 40'],
    more:'  Значения: вкл/выкл (on/off), для «Меньше движения» ещё auto; для размера шрифта и палитры — названия из списка; числа в пределах диапазона.',
    fn(args) {
        const first = (args[0] || '').toLowerCase();
        if (first === 'reset') { state.settings = defaultSettings(); applySettings(); saveState(); return print('Настройки возвращены к значениям по умолчанию.', 'success'); }
        if (!args.length) {
            print('═══ НАСТРОЙКИ ═══', 'head');
            SETTING_DEFS.forEach((d, i) => {
                print(`  ${lpad(i + 1, 2)}. ${pad(d.title, 30)} ${pad(settingShow(d), 22)} ${d.id}`);
                print('      ' + d.desc + (d.type === 'enum' ? ' · варианты: ' + d.opts.map(o => o + '=' + d.names[o]).join(', ') : d.type === 'num' ? ` · ${d.min}–${d.max}` : ''), 'dim');
            });
            print('');
            print('Изменить: settings <номер|имя> <значение> · сбросить: settings reset', 'dim');
            return;
        }
        const n = parseInt(first), d = String(n) === first ? SETTING_DEFS[n - 1] : SETTING_DEFS.find(x => x.id.toLowerCase() === first);
        if (!d) return err('Нет такой настройки. Список: settings');
        if (args.length < 2) return print(`${d.title}: ${settingShow(d)}\n${d.desc}`, 'dim');
        const v = settingParse(d, args.slice(1).join(' '));
        if (v === undefined) return err('Недопустимое значение для «' + d.title + '».');
        state.settings[d.id] = v; applySettings(); saveState();
        print(`${d.title}: ${settingShow(d)}`, 'success');
        if (d.id === 'volVibe' && v > 0) vibrate(60);
    } });

// ---------- карта узлов ----------
def('map', { d:'карта сети: где вы были и что известно', u:'map [save]', ex:['map','map save'],
    more:'  ▶ вы здесь · ● были · ○ известен · ✖ закрыт ступенью допуска. Скрытые, ещё не найденные узлы не показываются. map save — сохранить в ~/map.md',
    fn(args) {
        const names = visibleNodes(), L = ['═══ КАРТА СЕТИ ═══'];
        names.forEach(n => {
            const m = NODE_META[n], here = n === state.node, been = state.x.nodesVisited.includes(n), locked = (m.lvl || 0) > state.x.level;
            const mark = here ? '▶' : locked ? '✖' : been ? '●' : '○';
            L.push(`  ${mark} ${pad(n, 12)} ${pad(m.ip || '', 16)} ${locked ? 'нужна ступень G' + m.lvl : been ? 'были' : 'известен'}`);
        });
        L.push('', '▶ вы здесь · ● были · ○ известен · ✖ закрыт ступенью');
        if (args[0] === 'save') {
            const md = ['# Карта сети', '', '| Узел | Адрес | Статус |', '|---|---|---|'];
            names.forEach(n => { const m = NODE_META[n], locked = (m.lvl || 0) > state.x.level; md.push(`| ${n} | ${m.ip || ''} | ${n === state.node ? 'вы здесь' : locked ? 'закрыт ступенью G' + m.lvl : state.x.nodesVisited.includes(n) ? 'были' : 'известен'} |`); });
            if (!writeFile('~/map.md', md.join('\n'), false)) return;
            bump('mapSaved');
            print('Карта сохранена: ~/map.md', 'success');
        }
        L.forEach((l, i) => print(l, i === 0 ? 'head' : ''));
    } });

// ---------- changelog ----------
const CHANGELOG = {
    p1:['Фаза 1: реестр SCP-объектов, классы и организации, темы, достижения Этапа I, игры hack, guess, snake, maze, memory.'],
    p2:['Фаза 2: гостевые ступени G1–G4, письма и узлы сети, шифры (шесть методов), расшифровка файлов, домашняя папка ~, alias, daily, достижения Этапа II.'],
    p3:[
        'Новая справка: help с разделами (help 3, help games), справка по команде — help -c <команда>, у каждой команды работает -h.',
        'Команды могут требовать достижение или ступень G; закрытые помечены в справке, например [Э1], [G2].',
        'login принимает только следующую ступень по порядку.',
        'Хранилище: сжатие данных, предупреждения о заполнении, команда storage (очистка категорий с двойным подтверждением).',
        'Команда settings: доступность (меньше движения, размер шрифта, контраст, палитры, громкость, скринридер).',
        'Единое время: события и дела по МСК, ночные механики по вашему времени.',
        'Склонения: «1 файл», «2 файла», «5 файлов» во всех сообщениях.',
        'Лимит вывода консоли: терминал предложит очистить экран.',
        'Команды map (карта сети) и changelog.',
        'Новые узлы ATLAS-01 и SOLARIS-01 и команды atlas, solaris: разделы проектов открываются по мере их запуска.',
        'grep, diff и tail (с режимом -f для живых журналов в папках logs).',
        'encrypt — свои зашифрованные файлы; cipher analyze — определить класс шифра по тексту.',
        'Файлы .md показываются оформленными (таблицы, врезки, полоски); cat -r — исходный текст.',
        'journal — журнал улик: прочитанное, ключи, загадки и ваши заметки. profile — карточка игрока, profile png — картинка.',
        'Копии дел будут храниться в ~/cases, у неё свой запас места.',
        'Игры на canvas: лабиринт 2.0 (5 уровней, туман, ключи, бесконечный и ежедневный), chase (три охотника), змейка с ботами и аренами. Меню: games, рекорды: scores.',
        'Управление в играх: стрелки/WASD, свайп или плавающий джойстик, P — пауза, Q — выход; режим левши в settings.'
    ]
};
def('changelog', { d:'что нового по фазам', u:'changelog [p1|p2|p3]', ex:['changelog','changelog p3'], fn(args) {
    const k = (args[0] || 'p3').toLowerCase();
    if (!CHANGELOG[k]) return err('Формат: changelog [p1|p2|p3]');
    print(`═══ ЖУРНАЛ ИЗМЕНЕНИЙ · ${k.toUpperCase()} ═══`, 'head');
    CHANGELOG[k].forEach(l => print(wrapLines('• ' + l, 78, '  ')));
    if (!args[0]) print('\nchangelog p1 · changelog p2 · changelog p3', 'dim');
} });

// ---------- требования к командам (достижение и/или ступень G) ----------
const ACH_NAMES = { stage1_complete:'Всё под контролем', stage2_complete:'Берег Леты' };
const ACH_TAGS = { stage1_complete:'Э1', stage2_complete:'Э2' };
// Таблица по умолчанию (п. Э3-5). Команды, которых ещё нет, подхватят требование автоматически, когда появятся.
const REQ = { chase:{ ach:'stage1_complete' }, grep:{ lvl:1 }, diff:{ lvl:2 }, tail:{ lvl:3 } };
const SUB_REQ = { 'cipher analyze':{ lvl:2 }, 'tutorial p2':{ ach:'stage1_complete' } };
function reqFor(cmd, args) {
    const c = COMMANDS[cmd] || {};
    let r = c.need || REQ[cmd] || null;
    const sub = SUB_REQ[cmd + ' ' + String(args[0] || '').toLowerCase()];
    if (sub) r = Object.assign({}, r || {}, sub);
    return r;
}
function reqMissing(r) {
    if (!r) return null;
    if (r.ach && !state.unlocked[r.ach]) return `Для выполнения команды требуется достижение «${ACH_NAMES[r.ach] || r.ach}»`;
    if (r.lvl && state.x.level < r.lvl) return `Для выполнения команды требуется гостевая ступень G${r.lvl}`;
    return null;
}
const reqTag = r => !r ? '' : ' [' + [r.ach ? (ACH_TAGS[r.ach] || 'Э') : '', r.lvl ? 'G' + r.lvl : ''].filter(Boolean).join('+') + ']';
const reqText = r => !r ? '' : [r.ach ? `достижение «${ACH_NAMES[r.ach] || r.ach}»` : '', r.lvl ? `гостевая ступень G${r.lvl}` : ''].filter(Boolean).join(' и ');
