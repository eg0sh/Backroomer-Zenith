// ============================================================================
//                          МЕНЮ ИГР, РЕКОРДЫ, ЗАДАНИЕ ДНЯ
//  GAMES — реестр: новые игры добавляют сюда запись (команда, название, режимы).
// ============================================================================
const GAMES = [
    { cmd:'hack',   title:'Взлом терминала',            desc:'угадать пароль по совпадениям',                    modes:[['сложность 1', ['1']], ['сложность 2', ['2']], ['сложность 3', ['3']]], rec:() => st('hackWin') ? `побед ${st('hackWin')}` : '' },
    { cmd:'guess',  title:'Угадайка по реестру',         desc:'вопросы по описаниям SCP',                         modes:[['по номеру', ['id']], ['по классу', ['class']], ['по риску', ['risk']], ['вперемешку', ['mix']], ['серия', ['streak']]], rec:() => st('guessBest') ? `лучшее ${st('guessBest')}` : '' },
    { cmd:'memory', title:'Память',                      desc:'повторить последовательность цифр',                 modes:null, rec:() => st('memoryBest') ? `до ${cnt(st('memoryBest'), 'цифра')}` : '' },
    { cmd:'maze',   title:'Лабиринт 2.0',                desc:'уровни 1–5, туман, ключи, бесконечный и ежедневный', modes:[['уровень 1', ['1']], ['уровень 2', ['2']], ['уровень 3 (туман)', ['3']], ['уровень 4', ['4']], ['уровень 5', ['5']], ['бесконечный', ['endless']], ['ежедневный', ['daily']]], rec:() => '' },
    { cmd:'chase',  title:'Chase',                       desc:'побег от трёх охотников в реальном времени',        modes:[['побег', ['escape']], ['сбор всех монет', ['collect']], ['выживание 90 с', ['survival']], ['бесконечный', ['endless']], ['ежедневный', ['daily']], ['побег с туманом', ['escape', 'fog']]], rec:() => '' },
    { cmd:'snake',  title:'Змейка',                      desc:'классика, арены с ботами, экспериментальное поле',  modes:[['классика', ['classic']], ['увеличенная классика', ['big']], ['классическая арена (3 бота)', ['last', '3']], ['арена на 5 минут (3 бота)', ['arena', '3', '5']], ['агрессивная арена', ['aggro', '3']], ['ЭКСПЕРИМЕНТАЛЬНЫЙ режим', ['exp']]], rec:() => st('snakeBest') ? `классика ${st('snakeBest')}` : '' }
];
const gameLocked = g => reqMissing(reqFor(g.cmd, []));
function recFor(g) {
    const parts = []; const r = g.rec(); if (r) parts.push(r);
    const mine = Object.entries(state.x.scores || {}).filter(([k]) => k.startsWith(g.cmd + ':')).map(([, v]) => v);
    if (mine.length) parts.push(`${cnt(mine.length, 'режим')} с рекордами`);
    return parts.join(' · ');
}
def('games', { d:'меню игр: список, запуск по номеру', u:'games | games <№|название>',
    ex:['games','games 5','games snake'],
    more:'  Список всех игр с рекордами. Запуск: games <номер или команда> — если у игры есть режимы, терминал предложит выбрать.',
    fn(args) {
        const f = (args[0] || '').toLowerCase();
        if (!f) {
            print('═══ ИГРЫ ═══', 'head');
            GAMES.forEach((g, i) => { const lock = gameLocked(g), r = reqFor(g.cmd, []); print(`  ${lpad(i + 1, 2)}. ${pad(g.cmd, 8)} ${pad(g.title, 26)} ${g.desc}${lock ? reqTag(r) : ''}${!lock && recFor(g) ? '  · ' + recFor(g) : ''}`, lock ? 'dim' : ''); });
            print(''); print('games <№|название> — запустить · scores [игра] — рекорды · help -c <игра> — подробности', 'dim'); return;
        }
        const n = parseInt(f), g = String(n) === f ? GAMES[n - 1] : GAMES.find(x => x.cmd === f);
        if (!g) return err('Нет такой игры. Список: games');
        const miss = gameLocked(g); if (miss) { sfx('error'); return print(miss, 'error'); }
        if (!g.modes) { return COMMANDS[g.cmd].fn([]); }
        print(`═══ ${g.title.toUpperCase()} ═══`, 'head');
        g.modes.forEach((m, i) => print(`  ${i + 1}. ${m[0]}`));
        print('Введите номер режима (Enter — отмена).', 'dim');
        ask('режим> ', t => {
            const x = t.trim(); if (!x) return endGame('Отменено.');
            const m = g.modes[parseInt(x) - 1]; if (!m) return print('Введите номер из списка.', 'dim');
            endGame(); COMMANDS[g.cmd].fn(m[1].slice());
        });
    } });
def('scores', { d:'личные рекорды в играх (топ-5 по каждому режиму)', u:'scores [игра]', ex:['scores','scores snake'], fn(args) {
    const q = (args[0] || '').toLowerCase(), S = state.x.scores || {}, keys = Object.keys(S).filter(k => !q || k.startsWith(q + ':'));
    print('═══ РЕКОРДЫ ═══', 'head');
    const old = [['hack', 'Взлом: побед', st('hackWin')], ['guess', 'Угадайка: лучший результат', st('guessBest')], ['memory', 'Память: цифр', st('memoryBest')], ['snake', 'Змейка, классика: очков', st('snakeBest')]].filter(r => r[2] && (!q || r[0] === q));
    old.forEach(r => print(`  ${pad(r[1], 38)} ${r[2]}`));
    if (!keys.length && !old.length) return print(q ? 'По этой игре рекордов пока нет.' : 'Рекордов пока нет. Сыграйте: games', 'dim');
    keys.sort().forEach(k => { const e = S[k]; print(''); print(`${e.label}${e.low ? ' (меньше — лучше)' : ''}`, 'warn'); e.list.forEach((r, i) => print(`  ${i + 1}. ${pad(fmtNum(r.v), 10)} ${jDate(r.at)}`, i ? 'dim' : '')); });
} });
// новые виды задания дня
ACTIONS.chase = { mode:'max', mk:R => R.ri(8, 14), text:a => `Соберите ${cnt(a.goal, 'монета')} за один забег в chase.`, start:() => COMMANDS.chase.fn(['escape', '2']), need:() => !!state.unlocked.stage1_complete };
ACTIONS.arena = { mode:'max', mk:R => R.ri(40, 70), text:a => `Продержитесь ${cnt(a.goal, 'секунда')} в агрессивной арене (snake aggro).`, start:() => COMMANDS.snake.fn(['aggro', '3']) };
