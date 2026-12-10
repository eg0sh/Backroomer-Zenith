// ============================================================================
//                          КОМАНДЫ — ЧАСТЬ 3: сеть, утилиты, пасхалки, debug
// ============================================================================
const sleep = ms => new Promise(r => setTimeout(r, ms));
const visibleNodes = () => Object.keys(NODE_META).filter(n => !NODE_META[n].hidden || state.x.nodesFound.includes(n));
const findNode = q => { q = String(q || '').toLowerCase(); return Object.keys(NODE_META).find(n => n.toLowerCase() === q) || Object.keys(NODE_META).find(n => n.toLowerCase().startsWith(q)); };

def('nodes', { d:'узлы сети', u:'nodes', fn() {
    print('═══ УЗЛЫ СЕТИ ═══', 'head');
    visibleNodes().forEach(n => {
        const m = NODE_META[n], ok = m.lvl <= state.x.level;
        print(`  ${n === state.node ? '▶' : ' '} ${pad(n, 12)} ${pad(m.ip, 10)} G${m.lvl}  ${ok ? 'доступен' : 'закрыт  '}  ${m.desc}`, n === state.node ? 'success' : ok ? '' : 'dim');
    });
    const hid = Object.keys(NODE_META).filter(n => NODE_META[n].hidden && !state.x.nodesFound.includes(n)).length;
    if (hid) print(`  ...и ещё ${cnt(hid, 'узел')} не найдено. Ищите командой scan (G2+) или в текстах.`, 'dim');
    print('connect <узел> · disconnect · ping <узел>', 'dim');
}});
def('connect', { d:'подключиться к узлу', u:'connect <узел>', ex:['connect arion-01','connect sentinel'], fn: async args => {
    if (!args[0]) return err('Формат: connect <узел>. Список: nodes');
    const n = findNode(args[0]);
    if (!n || (NODE_META[n].hidden && !state.x.nodesFound.includes(n))) return err('Узел не найден: ' + args[0]);
    if (n === state.node) return print('Вы уже на этом узле.', 'dim');
    const m = NODE_META[n];
    if (m.lvl > state.x.level) { sfx('error'); print(`Подключение отклонено: узлу ${n} нужна ступень G${m.lvl} (у вас ${lvlLabel()}).`, 'error'); return; }
    print(`Соединение с ${n} (${m.ip})…`, 'dim'); await sleep(350);
    print('Рукопожатие… OK', 'dim'); await sleep(250);
    state.node = n; state.cwd = '/'; sfx('login');
    if (addX('nodesVisited', n)) print('Новый узел в вашем журнале.', 'dim');
    print(`Подключено: ${n}. ${m.desc}`, 'success');
    print('Файлы: ls · вернуться: disconnect', 'dim'); saveState();
}});
def('disconnect', { d:'вернуться на ZENITH-01', u:'disconnect', fn() {
    if (state.node === 'ZENITH-01') return print('Вы на основном узле.', 'dim');
    print(`Соединение с ${state.node} закрыто.`, 'dim'); state.node = 'ZENITH-01'; state.cwd = '/';
}});
def('ping', { d:'проверка связи с узлом', u:'ping <узел>', ex:['ping arion-01'], fn: async args => {
    const n = findNode(args[0]);
    if (!n || (NODE_META[n].hidden && !state.x.nodesFound.includes(n))) return err('Узел не найден. Список: nodes');
    print(`PING ${n} (${NODE_META[n].ip})`, 'dim');
    for (let i = 0; i < 3; i++) { await sleep(280); const t = n === 'LETHE-00' ? '—' : (8 + Math.floor(Math.random() * 40)) + ' мс'; print(n === 'LETHE-00' ? '  ответ получен до отправки запроса' : `  ответ от ${NODE_META[n].ip}: ${t}`, n === 'LETHE-00' ? 'warn' : ''); }
    state.x.pinged = state.x.pinged || []; if (!state.x.pinged.includes(n)) state.x.pinged.push(n);
    setMax('pingNodes', state.x.pinged.length); saveState();
}});
def('scan', { d:'сканирование сети (G2+)', u:'scan', fn: async () => {
    if (state.x.level < 2) { sfx('error'); return print('Сканирование недоступно: нужна ступень G2.', 'error'); }
    print('Сканирование подсети 10.0.0.0/8…', 'dim');
    for (let i = 0; i < 4; i++) { await sleep(300); print('  ' + '▒'.repeat(8 * (i + 1)) + ` ${25 * (i + 1)}%`, 'dim'); }
    print('Найдено:', 'head');
    visibleNodes().forEach(n => print(`  ${pad(n, 12)} ${NODE_META[n].ip}`));
    if (addX('nodesFound', 'ARCHIVE-07')) { await sleep(300); sfx('unlock'); print('  ARCHIVE-07   10.7.0.7   ← НОВЫЙ узел, вне основной сети (нужна ступень G3)', 'warn'); }
    saveState();
}});

def('inbox', { d:'письма', u:'inbox', fn() {
    print('═══ ВХОДЯЩИЕ ═══', 'head');
    const avail = MAILS.filter(m => m.lvl <= state.x.level);
    avail.forEach(m => print(`  ${state.x.mailRead.includes(m.id) ? ' ' : '●'} ${lpad(m.id, 2)}  ${m.date}  ${pad(m.from.slice(0, 26), 26)} ${m.subj}`, state.x.mailRead.includes(m.id) ? 'dim' : ''));
    const hidden = MAILS.length - avail.length;
    if (hidden) print(`  ...ещё ${cnt(hidden, 'письмо')} придут с более высокой ступенью.`, 'dim');
    print('Читать: mail <номер>', 'dim');
}});
def('mail', { d:'прочитать письмо', u:'mail [read] <номер>', ex:['mail 1','mail read 3'], fn(args) {
    const a = args.filter(x => x !== 'read'), id = parseInt(a[0]);
    if (!id) return err('Формат: mail <номер>. Список: inbox');
    const m = MAILS.find(x => x.id === id);
    if (!m || m.lvl > state.x.level) return err('Такого письма нет (или оно придёт позже).');
    print(`От: ${m.from}`); print(`Дата: ${m.date}`); print(`Тема: ${m.subj}`, 'warn'); print('────────────────────────────────────────', 'dim');
    print(m.body); addX('mailRead', id); journalAdd({ t:'mail', ref:'mail' + id, text:`Письмо №${id} «${m.subj}» от ${m.from}` }); saveState();
}});

// ---------- calc ----------
let calcAns = 0;
function calcEval(src) {
    const s = src.replace(/,/g, '.').replace(/×/g, '*').replace(/÷/g, '/').replace(/\s+/g, '').toLowerCase();
    let i = 0;
    const FN = { sqrt:Math.sqrt, sin:Math.sin, cos:Math.cos, tan:Math.tan, log:Math.log10, ln:Math.log, abs:Math.abs, round:Math.round, floor:Math.floor, ceil:Math.ceil };
    const peek = () => s[i];
    function expr() { let v = term(); while (peek() === '+' || peek() === '-') { const o = s[i++]; const r = term(); v = o === '+' ? v + r : v - r; } return v; }
    function term() { let v = pow(); while (peek() === '*' || peek() === '/' || peek() === '%') { const o = s[i++]; const r = pow(); if ((o === '/' || o === '%') && r === 0) throw new Error('деление на ноль'); v = o === '*' ? v * r : o === '/' ? v / r : v % r; } return v; }
    function pow() { const b = unary(); if (peek() === '^') { i++; return Math.pow(b, pow()); } return b; }
    function unary() { if (peek() === '-') { i++; return -unary(); } if (peek() === '+') { i++; return unary(); } return atom(); }
    function atom() {
        if (peek() === '(') { i++; const v = expr(); if (peek() !== ')') throw new Error('не закрыта скобка'); i++; return v; }
        let m = s.slice(i).match(/^\d+(\.\d+)?(e[+-]?\d+)?/);
        if (m) { i += m[0].length; return parseFloat(m[0]); }
        m = s.slice(i).match(/^[a-z]+/);
        if (m) {
            i += m[0].length; const w = m[0];
            if (w === 'pi') return Math.PI; if (w === 'e') return Math.E; if (w === 'ans') return calcAns;
            if (FN[w]) { if (peek() !== '(') throw new Error('после ' + w + ' нужны скобки'); i++; const v = expr(); if (peek() !== ')') throw new Error('не закрыта скобка'); i++; return FN[w](v); }
            throw new Error('неизвестное слово: ' + w);
        }
        throw new Error(i >= s.length ? 'выражение оборвано' : 'неожиданный символ «' + s[i] + '»');
    }
    const v = expr();
    if (i < s.length) throw new Error('лишний символ «' + s[i] + '»');
    if (!isFinite(v)) throw new Error('результат не число');
    return v;
}
def('calc', { d:'калькулятор', u:'calc <выражение>', ex:['calc 2+2*3','calc (5+7)^2/4','calc sqrt(144)+ans','calc 17 % 5'], more:'  Функции: sqrt sin cos tan log ln abs round floor ceil · константы: pi e · ans — прошлый результат.', fn(args) {
    if (!args.length) return err('Формат: calc <выражение>');
    try { const v = calcEval(args.join(' ')); calcAns = v; print('= ' + (Number.isInteger(v) ? v : +v.toFixed(10)), 'success'); bump('calc'); saveState(); } catch (e) { err('Ошибка: ' + e.message); }
}});
def('cal', { d:'календарь (звёздочка — день, когда нашли SCP)', u:'cal [месяц] [год]', ex:['cal','cal 3 2026'], fn(args) {
    const now = nowDate(); let m = args[0] ? parseInt(args[0]) - 1 : now.getMonth(), y = args[1] ? parseInt(args[1]) : now.getFullYear();
    if (!(m >= 0 && m < 12) || !(y >= 1900 && y <= 2200)) return err('Формат: cal [месяц 1–12] [год]');
    const found = {}; SCP_OBJECTS.forEach(s => { const d = parseDate(s.date); if (d && d.getMonth() === m && d.getFullYear() === y) (found[d.getDate()] = found[d.getDate()] || []).push(s.id); });
    print(`${MONTHS[m]} ${y}`.padStart(16 + Math.floor((MONTHS[m].length + 5) / 2)), 'head');
    print(' Пн  Вт  Ср  Чт  Пт  Сб  Вс');
    const first = (new Date(y, m, 1).getDay() + 6) % 7, days = new Date(y, m + 1, 0).getDate();
    let row = '    '.repeat(first);
    for (let d = 1; d <= days; d++) {
        const today = d === now.getDate() && m === now.getMonth() && y === now.getFullYear();
        row += (today ? '[' + String(d).padStart(2) + ']' : String(d).padStart(3) + (found[d] ? '*' : ' '));
        if ((first + d) % 7 === 0 || d === days) { print(row, ''); row = ''; }
    }
    const ks = Object.keys(found); if (ks.length) { print(''); ks.forEach(d => print(`  * ${d} ${MONTHS_GEN[m]}: SCP-${found[d].join(', SCP-')}`, 'dim')); }
    print('[ ] — сегодня', 'dim'); bump('cal');
}});

// ---------- пасхалки ----------
FORTUNES.push('Узел ZENITH-01 запомнил ваш пароль раньше, чем вы его ввели.');
def('fortune', { secret:true, d:'', fn() { print(rand(FORTUNES), 'success'); } });
def('neofetch', { secret:true, d:'', fn() {
    const L = ['  ███████╗', '  ╚══███╔╝', '    ███╔╝ ', '   ███╔╝  ', '  ███████╗', '  ╚══════╝'];
    const info = [`guest@${state.node.toLowerCase()}`, '──────────────', `ОС:      FOUNDATION TERM ${CONFIG.version}`, `Ядро:    ZENITH-NOISE 0.${state.x.level}`, `Допуск:  ${lvlLabel()}`, `Тема:    ${state.theme}`, `Команд:  ${state.commands}`, `Ачивок:  ${Object.keys(state.unlocked).length}/${ACHIEVEMENTS.length}`];
    for (let i = 0; i < Math.max(L.length, info.length); i++) print(`${pad(L[i] || '', 14)}  ${info[i] || ''}`, 'success');
}});
def('coffee', { secret:true, d:'', fn() { print('Автомат с кофе не работает. Он делает вид.', 'dim'); print('   ( (\n    ) )\n  ........\n  |      |]\n  \\      /\n   `----\'', 'warn'); } });
def('sudo', { secret:true, d:'', fn() { err('guest is not in the sudoers file. Этот инцидент будет сообщён. Кому — не скажем.'); } });
def('42', { secret:true, d:'', fn() { print('The answer to life, the universe, and everything.'); } });
def('xyzzy', { secret:true, d:'', fn() { print("A hollow voice says 'fool'."); } });
def('zenith', { secret:true, d:'', fn() { print(' ________  _______  _   _  _____  _    _\n|___  /  ||  _____|| \\ | ||_   _|| |  | |\n    / /   | |__    |  \\| |  | |  | |__| |\n   / /    |  __|   | . ` |  | |  |  __  |\n  / /__   | |____  | |\\  | _| |_ | |  | |\n /_____|  |______| |_| \\_||_____||_|  |_|'); } });
def('coinflip', { secret:true, d:'', fn() { print(Math.random() < .5 ? 'Орёл.' : 'Решка.', 'success'); } });
def('dice', { secret:true, d:'', fn() { print('Выпало: ' + (1 + Math.floor(Math.random() * 6)), 'success'); } });
def('godmode', { secret:true, d:'', fn() { print('God mode is not available. You are mortal.'); } });
def('cats', { secret:true, d:'', fn() { print(' /\\_/\\\n( o.o )\n > ^ <'); } });
def('konami', { secret:true, d:'', fn() { print('Это не команда. Попробуйте нажать ↑↑↓↓←→←→BA...', 'dim'); } });
def('matrix', { secret:true, d:'', fn: async () => { await matrixRain(); } });

function matrixRain() {
    return new Promise(res => {
        const cv = document.createElement('canvas'); cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;z-index:20;background:rgba(0,0,0,.92);cursor:pointer';
        terminal.appendChild(cv);
        cv.width = terminal.clientWidth; cv.height = terminal.clientHeight;
        const ctx = cv.getContext('2d'), fs = 16, cols = Math.floor(cv.width / fs);
        const color = getComputedStyle(document.documentElement).getPropertyValue('--fg').trim() || '#0f0';
        const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789абвгдежзиклмнопрстуфхцчшэюяｱｲｳｴｵｶｷｸｹｺ#$%&@*+=<>'.split('');
        const drops = Array.from({ length: cols }, () => Math.floor(Math.random() * -40));
        const iv = setInterval(() => {
            ctx.fillStyle = 'rgba(0,0,0,.08)'; ctx.fillRect(0, 0, cv.width, cv.height);
            ctx.font = fs + 'px monospace';
            drops.forEach((y, i) => {
                if (y >= 0) { ctx.fillStyle = '#fff'; ctx.fillText(rand(chars), i * fs, y * fs); ctx.fillStyle = color; ctx.fillText(rand(chars), i * fs, (y - 1) * fs); }
                drops[i] = y * fs > cv.height && Math.random() > .975 ? 0 : y + 1;
            });
        }, 45);
        const stop = () => { clearInterval(iv); clearTimeout(to); cv.remove(); document.removeEventListener('keydown', stop, true); res(); };
        const to = setTimeout(stop, 7000);
        cv.addEventListener('click', stop); document.addEventListener('keydown', stop, true);
        print('Следуйте за белым кроликом… (любая клавиша — выйти)', 'dim');
    });
}

// ---------- debug ----------
def('debug', { d:'отладочная сводка: всё о вашем прогрессе', u:'debug', fn() {
    const L = [];
    L.push('═══ DEBUG ═══');
    L.push(`Версия:            ${CONFIG.version} · сессия ${CONFIG.session}`);
    L.push(`Команд всего:      ${state.commands} · уникальных: ${state.uniqueCommands.size} · неверных: ${state.wrongCommands}`);
    const top = Object.entries(state.commandCounts).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, v]) => `${k}×${v}`).join(' ');
    L.push(`Частые команды:    ${top || '—'}`);
    L.push(`SCP просмотрено:   ${state.scpsViewed.size}/${SCP_OBJECTS.length} · классов: ${state.classesViewed.size}/${SCP_CLASSES.length} · организаций: ${state.orgsViewed.size}/${ORGANIZATIONS.length}`);
    L.push(`Файлов прочитано:  ${state.filesRead.size} · страниц открыто: ${state.pagesOpened.size} · смен тем: ${state.themesChanged}`);
    L.push(`Достижения:        Этап I ${ACHIEVEMENTS.filter(a => a.stage === 1 && state.unlocked[a.id]).length}/${ACHIEVEMENTS.filter(a => a.stage === 1).length}` + (stage1Done() ? ` · Этап II ${ACHIEVEMENTS.filter(a => a.stage === 2 && state.unlocked[a.id]).length}/${ACHIEVEMENTS.filter(a => a.stage === 2).length}` : ' · Этап II закрыт'));
    L.push(`Konami: ${state.konamiDone ? 'да' : 'нет'} · попыток секрета: ${state.secretAttempts}`);
    if (stage1Done()) {
        const x = state.x, S = x.stats;
        L.push('─── Этап II ───');
        L.push(`Допуск:            ${lvlLabel()} · плохих паролей: ${st('badPass')}`);
        L.push(`Шифры:             расшифровано ${x.decrypted.length}/${ENC_TOTAL} · методов: ${x.ciphers.length}/6 · неверных ключей: ${st('decryptFail')}`);
        L.push(`Сеть:              узлов посещено ${x.nodesVisited.length}/${Object.keys(NODE_META).length} · найдено скрытых: ${x.nodesFound.length} · писем: ${x.mailRead.length}/${MAILS.length} · ping: ${st('pingNodes')}`);
        L.push(`Домашняя папка:    ${cnt(countHome().nodes, 'объект')}, ${cnt(countHome().chars, 'символ')} · создано ${st('created')} · папок ${st('mkdir')} · удалено ${st('rm')} · cp ${st('cp')} · mv ${st('mv')}`);
        L.push(`SCP-инструменты:   compare ${x.compare.length} пар · sort ${st('sortKeys')} ключей · timeline ${st('timeline')} · by ${st('scpBy')}`);
        L.push(`Проекты:           дашборды ${x.dash.join(', ') || '—'} · deps ${st('deps')}`);
        L.push(`Утилиты:           calc ${st('calc')} · cal ${st('cal')} · алиасов ${st('aliasMade')} · тем ${x.themes.length} · history search ${st('histSearch')}`);
        L.push(`Игры:              hack ${st('hackWin')} (ур.3: ${st('hackWin3')}) · guess ${st('guessWin')} (серия ${st('guessBest')}) · snake ${st('snakeBest')} · maze ${st('mazeWin')} · memory ${st('memoryBest')} · daily ${st('dailyDone')} (серия ${x.daily.streak}, рекорд ${x.daily.best})`);
        L.push(`Прочее:            сбоев связи ${st('glitches')} · monitor ${st('monitorTicks')} · konami ${st('konami')} · сессий ${st('sessions')}`);
    }
    L.push(`Локальное хранилище: ${fmtNum(storeUsage().mine)} символов (заполнение адреса ${fmtPct(storeUsage().fill)}) · версия сохранения ${SAVE_VERSION}`);
    print(L.join('\n'), 'dim');
}});

