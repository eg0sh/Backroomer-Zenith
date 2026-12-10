// ============================================================================
//                          КОМАНДЫ — ЧАСТЬ 1: система, файлы, шифры
// ============================================================================
const COMMANDS = {};
const def = (name, o) => { COMMANDS[name] = o; };
const err = msg => { sfx('error'); print(msg, 'error'); };
const tokenize = raw => { const out = []; String(raw).replace(/"([^"]*)"|'([^']*)'|(\S+)/g, (m, a, b, c) => { out.push(a !== undefined ? a : b !== undefined ? b : c); return m; }); return out; };

def('clear', { d:'очистить экран', u:'clear', fn() { output.innerHTML = ''; } });
def('exit', { d:'выход в SCP-меню', u:'exit', fn() { print('Отключение от узла...', 'dim'); setTimeout(() => { location.href = 'SCP-menu.html'; }, 400); } });
COMMANDS.quit = { ...COMMANDS.exit, secret:true };

def('history', { d:'история команд, поиск и очистка', u:'history [N] | history search <текст> | history clear', ex:['history','history 10','history search scp','!!  (повторить последнюю)','!5  (команда номер 5)'], fn(args) {
    const h = state.history;
    if (args[0] === 'clear') { state.history = []; state.historyIndex = -1; print('История очищена.', 'dim'); return; }
    if (args[0] === 'search') {
        const q = args.slice(1).join(' ').toLowerCase();
        if (!q) return err('Формат: history search <текст>');
        const found = h.map((c, i) => [i + 1, c]).filter(([, c]) => c.toLowerCase().includes(q));
        bump('histSearch');
        if (!found.length) return print('Ничего не найдено.', 'dim');
        found.slice(-30).forEach(([i, c]) => print(`  ${lpad(i, 4)}  ${c}`));
        print(`Найдено: ${found.length}. Повторить: !<номер>`, 'dim');
        return;
    }
    const n = parseInt(args[0]) || 25;
    h.map((c, i) => [i + 1, c]).slice(-n).forEach(([i, c]) => print(`  ${lpad(i, 4)}  ${c}`, 'dim'));
}});

def('logout', { d:'сбросить гостевую ступень до G0', u:'logout', fn() {
    if (state.x.level === 0) return print('Вы и так на G0.', 'dim');
    state.x.level = 0;
    if (state.node !== 'ZENITH-01' && NODE_META[state.node].lvl > 0) { state.node = 'ZENITH-01'; state.cwd = '/'; print('Соединение с узлом разорвано.', 'warn'); }
    const r = resolvePath(state.cwd); if (!r || r.need > 0) state.cwd = '/';
    print('Ступень сброшена до G0. Пароли придётся вводить заново.', 'warn'); sfx('login'); saveState();
}});
def('date', { d:'дата', u:'date', fn() { const d = nowDate(); print(`${d.getDate()} ${MONTHS_GEN[d.getMonth()]} ${d.getFullYear()}, ${['воскресенье','понедельник','вторник','среда','четверг','пятница','суббота'][d.getDay()]}`); print('Дата последнего обновления ресурсов Фонда: ' + dstr(TODAY), 'dim'); } });
def('time', { d:'время', u:'time', fn() { print(nowDate().toLocaleTimeString('ru-RU')); print('По МСК: ' + two(mskParts().h) + ':' + two(mskParts().mi) + ':' + two(mskParts().s), 'dim'); } });
def('uptime', { d:'время работы сессии', u:'uptime', fn() { const s = Math.floor((Date.now() - SESSION_START) / 1000); print(`Сессия: ${Math.floor(s / 3600)} ч ${Math.floor(s % 3600 / 60)} мин ${s % 60} с`); print(`Команд за всё время: ${state.commands}`, 'dim'); } });

// ---------- echo: echo текст  |  echo текст > файл  |  echo текст >> файл ----------
def('echo', { d:'вывести текст или записать его в файл', u:'echo <текст> [> файл | >> файл]', ex:['echo привет','echo привет > заметки/a.txt','echo ещё строка >> заметки/a.txt','echo "строка 1\\nстрока 2" > b.txt'], fn(args, raw) {
    let rest = raw.replace(/^\s*echo\s?/i, '');
    let q = null, idx = -1, app = false;
    for (let i = 0; i < rest.length; i++) {
        const c = rest[i];
        if (q) { if (c === q) q = null; continue; }
        if (c === '"' || c === "'") { q = c; continue; }
        if (c === '>') { idx = i; app = rest[i + 1] === '>'; break; }
    }
    const strip = s => { s = s.trim(); if (/^(".*"|'.*')$/.test(s) && s.length > 1) s = s.slice(1, -1); return s.replace(/\\n/g, '\n').replace(/\\t/g, '\t'); };
    if (idx < 0) { print(strip(rest)); return; }
    const text = strip(rest.slice(0, idx)), file = rest.slice(idx + (app ? 2 : 1)).trim().replace(/^["']|["']$/g, '');
    if (!file) return err('После > нужно имя файла.');
    writeFile(file, text, app);
}});
function parentOf(abs) { const { dir, name } = splitPath(abs); return { name, r: resolvePath(dir) }; }
function writeFile(file, text, append) {
    const abs = abspath(file);
    if (!needWritable(abs)) return false;
    const { name, r: pr } = parentOf(abs);
    if (!validName(name)) return err('Недопустимое имя файла.') || false;
    if (!pr || pr.node.type !== 'dir') return err('Папка не существует: ' + splitPath(abs).dir) || false;
    const ex = pr.node.children[name];
    if (ex && ex.type === 'dir') return err(`${name} — это папка.`) || false;
    const old = ex ? textOf(ex) : '';
    const body = append && old ? (old.endsWith('\n') ? old : old + '\n') + text + '\n' : text + '\n';
    if (body.length > MAX_FILE) return err(`Файл слишком большой (максимум ${MAX_FILE} символов).`) || false;
    if (!quotaOk(ex ? 0 : 1, body.length - old.length, abs)) { sfx('error'); return false; }
    pr.node.children[name] = F(body);
    if (!ex) bump('created');
    bump(append ? 'echoAppend' : 'echoWrite');
    sfx('tick'); saveState();
    print(`${append ? 'Дописано в' : 'Записано в'} ${abs.replace(HOMEP, '~')} (${body.length} симв.)`, 'dim');
    return true;
}

def('alias', { d:'свои сокращения команд', u:'alias [имя=команда]', ex:['alias','alias ll=ls -l','alias s=scp list'], fn(args, raw) {
    const body = raw.replace(/^\s*alias\s*/i, '').trim();
    if (!body) {
        const k = Object.keys(ALIASES);
        if (!k.length) return print('Алиасов нет. Пример: alias ll=ls -l', 'dim');
        k.forEach(a => print(`  ${pad(a, 10)} = ${ALIASES[a]}`)); return;
    }
    const m = body.match(/^(\S+?)\s*=\s*(.+)$/) || body.match(/^(\S+)\s+(.+)$/);
    if (!m) return err('Формат: alias имя=команда');
    const name = m[1].toLowerCase(), val = m[2].replace(/^["']|["']$/g, '');
    if (COMMANDS[name]) return err(`«${name}» — встроенная команда, её нельзя переопределить.`);
    if (!/^[a-zа-я0-9_.-]{1,16}$/i.test(name)) return err('Имя алиаса: до 16 символов, буквы, цифры, _ . -');
    if (Object.keys(ALIASES).length >= 20 && !ALIASES[name]) return err('Не больше 20 алиасов.');
    const isNew = !ALIASES[name];
    ALIASES[name] = val; state.x.aliases = { ...ALIASES };
    if (isNew) bump('aliasMade');
    print(`Алиас: ${name} → ${val}`, 'success'); saveState();
}});
def('unalias', { d:'удалить алиас', u:'unalias <имя>', fn(args) {
    if (!args[0] || !ALIASES[args[0]]) return err('Такого алиаса нет.');
    delete ALIASES[args[0]]; state.x.aliases = { ...ALIASES }; print('Алиас удалён.', 'dim'); saveState();
}});

def('theme', { d:'цветовая тема терминала', u:'theme [list | random | <id>]', ex:['theme list','theme amber','theme random'], fn(args) {
    const a = (args[0] || 'list').toLowerCase();
    if (a === 'list') {
        print('═══ ТЕМЫ ═══', 'head');
        THEMES.forEach(t => print(`  ${state.theme === t.id ? '▶' : ' '} ${pad(t.id, 11)} ${t.label}`, state.theme === t.id ? 'success' : 'dim'));
        print('Сменить: theme <id> · случайная: theme random', 'dim'); return;
    }
    let t = a === 'random' ? rand(THEMES.filter(x => x.id !== state.theme)) : THEMES.find(x => x.id === a);
    if (!t) return err('Нет такой темы. Список: theme list');
    applyTheme(t.id); state.themesChanged++; addX('themes', t.id);
    print(`Тема: ${t.label}`, 'success'); sfx('tick'); saveState();
}});
function applyTheme(id) { state.theme = id; document.documentElement.setAttribute('data-theme', id); document.body.setAttribute('data-theme', id); }
def('sound', { d:'звук включить/выключить', u:'sound [on|off]', fn(args) {
    if (args[0] === 'on') state.sound = true; else if (args[0] === 'off') state.sound = false; else state.sound = !state.sound;
    print('Звук: ' + (state.sound ? 'включён' : 'выключен'), 'success'); sfx('tick'); saveState();
}});

// ---------- ach ----------
def('ach', { d:'достижения: ach, ach 1, ach 2, ach hidden', u:'ach [1 | 2 | hidden]', ex:['ach','ach 1','ach 2','ach hidden'], fn(args) {
    const a = (args[0] || '').toLowerCase();
    const s1 = ACHIEVEMENTS.filter(x => x.stage === 1), s2 = ACHIEVEMENTS.filter(x => x.stage === 2);
    const done2 = stage1Done();
    const when = x => { const t = state.unlocked[x.id]; return t && t > 1e12 ? '  (' + new Date(t).toLocaleDateString('ru-RU') + ')' : ''; };
    const line = x => {
        const t = state.unlocked[x.id];
        if (x.stageEnd) return print(`  ${t ? '♛' : '♕'} ${pad(x.name, 22)} ${x.desc}${when(x)}`, t ? 'ach' : 'dim');
        if (!t && x.hidden) return print(`  ☆ ${pad('???', 22)} Скрытое достижение`, 'dim');
        print(`  ${t ? '★' : '☆'} ${pad(x.name, 22)} ${x.desc}${when(x)}`, t ? 'success' : 'dim');
    };
    const head = (n, list) => { const c = list.filter(x => state.unlocked[x.id]).length; print(`══════════ ЭТАП ${ROMAN[n]} — ${c}/${list.length} ══════════`, 'warn'); };
    const locked2 = () => { print('══════════ ЭТАП II ══════════', 'warn'); print('  Закрыто. Получите «Всё под контролем», чтобы открыть.', 'dim'); };
    if (a === 'hidden') {
        if (!done2) return locked2();
        const h = s2.filter(x => x.hidden); const c = h.filter(x => state.unlocked[x.id]).length;
        print(`══════════ СКРЫТЫЕ — ${c}/${h.length} ══════════`, 'warn'); h.forEach(line); return;
    }
    if (a === '1') { head(1, s1); s1.forEach(line); return; }
    if (a === '2') { if (!done2) return locked2(); head(2, s2); s2.forEach(line); return; }
    const all = ACHIEVEMENTS.filter(x => !x.stageEnd && (x.stage === 1 || done2));
    print(`ДОСТИЖЕНИЯ: ${all.filter(x => state.unlocked[x.id]).length}/${all.length}`, 'head');
    head(1, s1); s1.forEach(line);
    print(''); if (done2) { head(2, s2); s2.forEach(line); } else locked2();
    print(''); print('ach 1 · ach 2 · ach hidden', 'dim');
}});

// ---------- закрытые разделы (заглушки) ----------
// Секретные разделы: всегда «доступ запрещён» (служебный допуск гостю не выдаётся), но попытки считаются
const STUBS = { containment:'Реестр камер содержания', alert:'Тревожные уведомления', breach:'Журнал нарушений содержания', logs:'Системные журналы', anomalies:'Активные аномалии', access:'Матрица доступа', signal:'Сигнальный канал' };
async function classified() {
    state.secretAttempts++; saveState(); sfx('error');
    await typeText('ДОСТУП ЗАПРЕЩЁН.', 'error', 30);
    await typeText(`Требуемый уровень допуска: 5. Ваш уровень: 0/5 (гостевая ступень ${lvlLabel()} не в счёт).`, 'warn', 15);
    print('Попытка доступа зафиксирована.', 'dim');
}
Object.keys(STUBS).forEach(k => def(k, { d:'Засекречено', u:k, fn: classified }));
def('code', { secret:true, d:'', fn: async args => { if ((args[0] || '').toLowerCase() === 'red') await classified(); else err('Команда не найдена: code'); } });

