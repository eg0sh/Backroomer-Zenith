// ============================================================================
//                          СПРАВКА, ВХОД ПО СТУПЕНЯМ, КТО Я
// ============================================================================
const HELP_SECTIONS = [
    { n:1, id:'basic',   alt:['основное'],                 title:'Основное',          short:'справка, допуск, достижения, темы, настройки',
      cmds:['help','??','whoami','login','logout','ach','theme','settings','history','changelog','tutorial','reset','exit'] },
    { n:2, id:'files',   alt:['файлы'],                    title:'Файлы',             short:'просмотр, поиск и свои файлы в ~',
      cmds:['ls','dir','cd','pwd','cat','tree','find','grep','diff','tail','stat','mkdir','touch','rm','cp','mv','echo','encrypt','profile','journal'] },
    { n:3, id:'ciphers', alt:['шифры','cipher'],           title:'Шифры',             short:'расшифровка файлов и тренажёр шифров',
      cmds:['decrypt','cipher','encrypt'] },
    { n:4, id:'network', alt:['сеть','net'],               title:'Сеть',              short:'узлы, письма, карта сети',
      cmds:['nodes','connect','disconnect','ping','scan','inbox','mail','monitor','map'] },
    { n:5, id:'scp',     alt:['реестр','организации'],     title:'SCP и организации', short:'реестр объектов, классы, организации, страницы',
      cmds:['scp','class','org','open'] },
    { n:6, id:'projects',alt:['проекты'],                  title:'Проекты',           short:'Arion, Sentinel и другие проекты',
      cmds:['arion','sentinel','atlas','solaris','budget','oil'] },
    { n:7, id:'games',   alt:['игры'],                     title:'Игры',              short:'мини-игры и задание дня',
      cmds:['games','scores','hack','guess','snake','maze','chase','memory','mines','sokoban','wiring','duty','daily'] },
    { n:8, id:'utils',   alt:['утилиты','настройки'],      title:'Утилиты',           short:'калькулятор, календарь, хранилище, время',
      cmds:['calc','cal','events','case','alias','unalias','sound','storage','date','time','uptime','debug','clear','settings'] }
];
const BASIC_CMDS = ['help', 'ls', 'cd', 'cat', 'scp', 'login', 'decrypt', 'inbox', 'ach', 'theme'];
const helpVisible = n => COMMANDS[n] && !COMMANDS[n].secret && !(typeof STUBS !== 'undefined' && STUBS[n]);   // закрытые разделы-заглушки в справке не показываем
const sectionOfCmd = n => HELP_SECTIONS.find(s => s.cmds.includes(n));
const sectionByWord = w => { w = ye(w); const i = parseInt(w); return HELP_SECTIONS.find(s => (String(i) === w && s.n === i) || s.id === w || s.alt.some(a => ye(a) === w)); };
// команды, которых нет ни в одном разделе, попадают в «Утилиты» — справка никогда не теряет команду
const cmdsOfSection = s => {
    const base = s.cmds.filter(helpVisible);
    if (s.n !== 8) return base;
    const orphan = Object.keys(COMMANDS).filter(n => helpVisible(n) && !sectionOfCmd(n));
    return base.concat(orphan);
};
function cmdLine(n) {
    const c = COMMANDS[n], r = reqFor(n, []), locked = !!reqMissing(r);
    print(`  ${pad(n, 12)} ${c.d}${reqTag(r)}`, locked ? 'dim' : '');
}
function printCmdHelp(n) {
    const c = COMMANDS[n], r = reqFor(n, []);
    print(`═══ ${n} ═══`, 'head');
    print('  ' + c.d);
    print('  Формат:   ' + (c.u || n), 'warn');
    if (c.ex) { print('  Примеры:'); c.ex.forEach(e => print('    ' + e, 'dim')); }
    if (c.more) print(c.more, 'dim');
    if (r) print(`  Требуется: ${reqText(r)}${reqMissing(r) ? ' — пока закрыто' : ' — выполнено'}`, reqMissing(r) ? 'error' : 'success');
    SUB_REQ_LIST(n).forEach(([k, v]) => print(`  ${k}: требуется ${reqText(v)}`, 'dim'));
    print('  Справка по любой команде: help -c <команда> или <команда> -h', 'dim');
}
const SUB_REQ_LIST = n => Object.entries(SUB_REQ).filter(([k]) => k.startsWith(n + ' '));
def('help', { d:'справка: разделы и команды', u:'help [номер|раздел] | help -c <команда> | help -a | help -s <текст> | help -n',
    ex:['help','help 3','help games','help -c decrypt','help -a','help -s шифр','help -n'],
    more:'  Раздел открывается номером или словом. Справка по команде — только с флагом -c (у каждой команды ещё работает -h).\n  В списках закрытые команды помечены требованием: [Э1] — достижение «Всё под контролем», [G2] — ступень.',
    fn(args) {
        const f = (args[0] || '').toLowerCase();
        if (f === '-c') {
            const n = (args[1] || '').toLowerCase();
            if (!n) return err('Формат: help -c <команда>');
            if (!helpVisible(n)) return err(`Справки по «${n}» нет. Список команд: help -a`);
            return printCmdHelp(n);
        }
        if (f === '-a') {
            print('═══ ВСЕ КОМАНДЫ ═══', 'head');
            Object.keys(COMMANDS).filter(helpVisible).sort().forEach(cmdLine);
            return print('\nhelp -c <команда> — формат и примеры', 'dim');
        }
        if (f === '-s') {
            const q = ye(args.slice(1).join(' '));
            if (!q) return err('Формат: help -s <текст>');
            const res = Object.keys(COMMANDS).filter(n => helpVisible(n) && (ye(n).includes(q) || ye(COMMANDS[n].d).includes(q) || ye(COMMANDS[n].u || '').includes(q)));
            if (!res.length) return print('Ничего не найдено.', 'dim');
            print(`Найдено: ${cnt(res.length, 'команда')}`, 'head'); res.forEach(cmdLine); return;
        }
        if (f === '-n') {
            print('═══ ЧТО НОВОГО В ФАЗЕ 3 ═══', 'head');
            CHANGELOG.p3.forEach(l => print(wrapLines('• ' + l, 78, '  ')));
            return print('\nПолностью: changelog p3', 'dim');
        }
        if (f && !f.startsWith('-')) {
            const s = sectionByWord(f);
            if (s) {
                if (addX('helpSections', s.n)) saveState();
                print(`═══ ${s.n}. ${s.title.toUpperCase()} ═══`, 'head');
                cmdsOfSection(s).forEach(cmdLine);
                return print('\nhelp -c <команда> — формат и примеры · help — главный экран', 'dim');
            }
            if (helpVisible(f)) return print(`«${f}» — это команда. Справка по команде: help -c ${f}`, 'warn');
            return err(`Нет такого раздела: «${f}». Разделы: help`);
        }
        print('═══ СПРАВКА ═══', 'head');
        print('Основные команды:', 'warn');
        BASIC_CMDS.filter(helpVisible).forEach(cmdLine);
        print(''); print('Разделы справки (help <номер> или help <слово>):', 'warn');
        HELP_SECTIONS.forEach(s => print(`  ${s.n}  ${pad(s.title, 18)} ${s.short}`, 'dim'));
        print('');
        print('help -c <команда> — справка по команде · help -a — все команды · help -s <текст> — поиск · help -n — что нового', 'dim');
        print('Tab — автодополнение. ↑/↓ — история. Ctrl+C — прервать игру. Это не всё: ??', 'dim');
    } });
def('??', { d:'краткая справка', u:'??', fn() {
    print('Краткая справка:', 'head');
    print('  help — разделы и команды (help -c <команда> — формат и примеры)');
    print('  scp list — список SCP · scp show 011 — карточка объекта');
    print('  class list — классы объектов · org list — организации');
    print('  open [page] — перейти на страницу');
    print('  theme list — темы · clear — очистить экран · settings — доступность');
    print('  exit — выход в SCP-меню');
    print('');
    print('В разгадке секретов вам поможет подстановка....', 'dim');
} });

// ---------- ступени ----------
const availableLevels = () => Object.keys(GUEST_HASH).map(Number).sort((a, b) => a - b);
const maxLevel = () => Math.max(0, ...availableLevels());
// Чистая проверка (используется и в admin test): что скажет login, не меняя состояние
function loginCheck(cur, n, pw) {
    if (!(n >= 1 && n <= MAX_LEVEL) || !pw) return { kind:'format' };
    if (n <= cur) return { kind:'already' };
    if (n > cur + 1) return { kind:'order', need:cur + 1 };                    // без проверки пароля и без счётчика ошибок
    if (!GUEST_HASH[n]) return { kind:'closed' };
    if (passHash(n, pw) !== GUEST_HASH[n]) return { kind:'bad' };
    return { kind:'ok' };
}
def('login', { d:'повысить гостевую ступень', u:'login <ступень> <пароль>', ex:['login 1 пароль'],
    more:'  Принимается только следующая по порядку ступень. Это ступени гостевой учётной записи, а не служебные уровни Фонда.',
    fn(args) {
        const top = maxLevel(), n = parseInt(args[0]);
        if (!args.length) { print('Текущая ступень: ' + GUEST_TITLES[state.x.level], 'success'); return print(`Формат: login <1–${top}> <пароль>`, 'dim'); }
        const r = loginCheck(state.x.level, n, args[1]);
        if (r.kind === 'format') return err(`Формат: login <ступень 1–${top}> <пароль>`);
        if (r.kind === 'already') return print(`Вы уже на ступени G${state.x.level}.`, 'dim');
        if (r.kind === 'order') return err(`Сначала нужна ступень G${r.need}.`);
        if (r.kind === 'closed') return print(`Ступень G${n} пока закрыта.`, 'dim');
        if (r.kind === 'bad') { bump('badPass'); sfx('error'); print(`Пароль для G${n} не подошёл. Попытка записана в журнал.`, 'error'); return; }
        state.x.level = n; sfx('login');
        print(`Пароль принят. Гостевой допуск повышен: ${GUEST_TITLES[n]}.`, 'success');
        const k = MAILS.filter(m => m.lvl === n).length;
        if (k) print(`Новых писем: ${k} (inbox).`, 'dim');
        print('Вы всё ещё guest: это ступень внутри гостевой записи.', 'dim');
        setStatus(true); saveState();
    } });
def('whoami', { d:'кто вы и какой у вас допуск', u:'whoami', fn() {
    const L = state.x.level, h = countHome();
    print('Пользователь:  guest');
    print('Узел:          ' + state.node + '  (' + NODE_META[state.node].ip + ')');
    print('Гостевой допуск: ' + GUEST_TITLES[L], 'success');
    print('Служебный допуск Фонда: не присвоен (и не будет).', 'warn');
    print(`Домашняя папка: ~  (${cnt(h.nodes, 'объект')}, ${cnt(h.chars, 'символ')})`);
    print(`Расшифровано файлов: ${state.x.decrypted.length} из ${ENC_TOTAL} · писем прочитано: ${state.x.mailRead.length} из ${MAILS.length}`, 'dim');
    if (GUEST_HASH[L + 1]) print(`Следующая ступень: login ${L + 1} <пароль>`, 'dim');
} });
