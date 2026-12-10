// ============================================================================
//                          ДОСТИЖЕНИЯ
// ----------------------------------------------------------------------------
//  stage:1 — Этап I (видны сразу). stage:2 — Этап II: не показываются и не
//  засчитываются, пока не получено «Всё под контролем» (stage1_complete).
//  hidden:true — в списке показываются как ???, пока не получены.
//  stageEnd — достижение, завершающее этап (корона, рамка, заставка).
// ============================================================================

// обход всех файловых систем узлов (кроме ~ и ночных файлов)
function walkFS(node, cb, path = '') {
    if (node.type === 'file') { cb(path || '/', node); return; }
    for (const [k, c] of Object.entries(node.children)) {
        const p = path + '/' + k;
        if (p === HOMEP || c.night) continue;
        if (c.type === 'dir') walkFS(c, cb, p); else cb(p, c);
    }
}
function secretKeys() {
    const out = [];
    Object.keys(NODES).forEach(n => walkFS(NODES[n].fs, (p, f) => { if (p.endsWith('.secret')) out.push((n === 'ZENITH-01' ? '' : n + ':') + p); }));
    return out;
}
function allFiles(nodeName) {
    const out = [];
    walkFS(NODES[nodeName].fs, (p, f) => out.push([p, f]));
    return out;
}
const ENC_TOTAL = 8;
// Этап I и II заморожены: «все» означает ровно то, что было в Фазе 2 (новое содержание Фазы 3 их не меняет).
const FROZEN = { scp:44, classes:19, orgs:7, ciphers:['caesar','rot13','atbash','b64','hex','vigenere'], nodes:['ZENITH-01','ARION-01','SENTINEL-01','ARCHIVE-07','LETHE-00'], mails:[1,2,3,4,5,6,7,8,9,10,11] };
const cmdN = k => state.commandCounts[k] || 0;

const ACHIEVEMENTS = [
    // ---------------------------- ЭТАП I (как в первой версии терминала) ----------------------------
    { id:'first', stage:1, name:'Первый контакт', desc:'Ввести первую команду', check:() => state.commands >= 1 },
    { id:'novice', stage:1, name:'Новичок', desc:'Ввести 10 команд', check:() => state.commands >= 10 },
    { id:'operator', stage:1, name:'Оператор', desc:'Ввести 50 команд', check:() => state.commands >= 50 },
    { id:'veteran', stage:1, name:'Ветеран', desc:'Ввести 200 команд', check:() => state.commands >= 200 },
    { id:'legend', stage:1, name:'Легенда', desc:'Ввести 1000 команд', check:() => state.commands >= 1000 },
    { id:'scp_curious', stage:1, name:'Любопытный', desc:'Просмотреть 5 SCP', check:() => state.scpsViewed.size >= 5 },
    { id:'scp_hunter', stage:1, name:'Охотник', desc:'Просмотреть 15 SCP', check:() => state.scpsViewed.size >= 15 },
    { id:'scp_master', stage:1, name:'Мастер', desc:'Просмотреть 30 SCP', check:() => state.scpsViewed.size >= 30 },
    { id:'scp_legend', stage:1, name:'Хранитель', desc:'Просмотреть все SCP', check:() => state.scpsViewed.size >= FROZEN.scp },
    { id:'class_student', stage:1, name:'Ученик', desc:'Изучить 5 классов', check:() => state.classesViewed.size >= 5 },
    { id:'class_scholar', stage:1, name:'Классификатор', desc:'Изучить все классы', check:() => state.classesViewed.size >= FROZEN.classes },
    { id:'org_contact', stage:1, name:'Контакт', desc:'Изучить 3 организации', check:() => state.orgsViewed.size >= 3 },
    { id:'org_network', stage:1, name:'Связной', desc:'Изучить все организации', check:() => state.orgsViewed.size >= FROZEN.orgs },
    { id:'night_owl', stage:1, name:'Ночная смена', desc:'Войти с 23:00 до 4:00', check:() => { const h = hourNow(); return h >= 23 || h < 4; } },
    { id:'theme_master', stage:1, name:'Эстет', desc:'Сменить тему 5 раз', check:() => state.themesChanged >= 5 },
    { id:'mathematician', stage:1, name:'Математик', desc:'Ввести 42', check:() => state.uniqueCommands.has('42') },
    { id:'traveller', stage:1, name:'Путешественник', desc:'Открыть 3 страницы', check:() => state.pagesOpened.size >= 3 },
    { id:'librarian', stage:1, name:'Библиотекарь', desc:'Прочитать 5 файлов', check:() => state.filesRead.size >= 5 },
    { id:'archivist', stage:1, name:'Архивариус', desc:'Прочитать 15 файлов', check:() => state.filesRead.size >= 15 },
    { id:'persistent', stage:1, name:'Настойчивый', desc:'20 неизвестных команд', check:() => state.wrongCommands >= 20 },
    { id:'amnesiac', stage:1, name:'Забывчивый', desc:'Ввести clear 10 раз', check:() => cmdN('clear') >= 10 },
    { id:'helper', stage:1, name:'Помощник', desc:'Ввести help 5 раз', check:() => cmdN('help') >= 5 },
    { id:'arion_expert', stage:1, name:'Арионовед', desc:'Ввести arion 3 раза', check:() => cmdN('arion') >= 3 },
    { id:'neo', stage:1, name:'Нео', desc:'Ввести matrix', check:() => state.uniqueCommands.has('matrix') },
    { id:'debugger', stage:1, name:'Отладчик', desc:'Ввести debug', check:() => state.uniqueCommands.has('debug') },
    { id:'seeker', stage:1, name:'Искатель', desc:'5 попыток доступа к секретным командам', check:() => state.secretAttempts >= 5 },
    { id:'zenith_fan', stage:1, name:'Адепт', desc:'Ввести zenith', check:() => state.uniqueCommands.has('zenith') },
    { id:'konami_master', stage:1, name:'Konami-мастер', desc:'Ввести ↑↑↓↓←→←→BA', check:() => state.konamiDone },
    { id:'completionist', stage:1, name:'Перфекционист', desc:'Получить 20 достижений', check:() => Object.keys(state.unlocked).length >= 20 },
    { id:'secret_reader', stage:1, name:'Тайный читатель', desc:'Прочитать .secret файл', check:() => [...state.filesRead].some(p => p.endsWith('.secret')) },
    { id:'hacker', stage:1, name:'Хакер', desc:'Выиграть в hack', check:() => st('hackWin') >= 1 },
    { id:'guesser', stage:1, name:'Знаток', desc:'Набрать 4+ в guess', check:() => st('guessWin') >= 1 },
    { id:'early_bird', stage:1, hidden: true, name:'Ранняя пташка', desc:'Войти с 4:00 до 8:00', check:() => { const h = hourNow(); return h >= 4 && h < 8; } },
    { id:'stage1_complete', stage:1, stageEnd:1, name:'Всё под контролем', desc:'Получить все открытые достижения I этапа',
      check:() => ACHIEVEMENTS.filter(a => a.stage === 1 && !a.hidden && a.id !== 'stage1_complete').every(a => state.unlocked[a.id]) },

    // ---------------------------- ЭТАП II ----------------------------
    // допуск
    { id:'g1',  stage:2, name:'Первая ступень',     desc:'Получить гостевой допуск G1', check:() => state.x.level >= 1 },
    { id:'g2',  stage:2, name:'Вторая ступень',     desc:'Получить гостевой допуск G2', check:() => state.x.level >= 2 },
    { id:'g3',  stage:2, name:'Третья ступень',     desc:'Получить гостевой допуск G3', check:() => state.x.level >= 3 },
    { id:'g4',  stage:2, name:'Четвёртая ступень',       desc:'Получить гостевой допуск G4', check:() => state.x.level >= 4 },
    { id:'bad_pass', stage:2, name:'Мимо кассы',    desc:'Трижды ввести неверный пароль в login', check:() => st('badPass') >= 3 },
    // шифры
    { id:'dec_first', stage:2, name:'Первая расшифровка', desc:'Расшифровать первый .enc-файл', check:() => state.x.decrypted.length >= 1 },
    { id:'dec_five',  stage:2, name:'Криптограф',   desc:'Расшифровать 5 файлов', check:() => state.x.decrypted.length >= 5 },
    { id:'dec_all',   stage:2, name:'Шифр сломан',  desc:'Расшифровать все .enc-файлы', check:() => state.x.decrypted.length >= ENC_TOTAL },
    { id:'cipher_all',stage:2, name:'Полный набор', desc:'Использовать все 6 методов шифрования', check:() => FROZEN.ciphers.every(c => state.x.ciphers.includes(c)) },
    { id:'dec_fail',  stage:2, name:'Не тот ключ',  desc:'Пять раз расшифровать файл неверным ключом', check:() => st('decryptFail') >= 5 },
    // сеть
    { id:'net_four',  stage:2, name:'Сетевик',      desc:'Побывать на 4 узлах сети', check:() => state.x.nodesVisited.length >= 4 },
    { id:'net_all',   stage:2, name:'Старая добрая сеть',     desc:'Побывать на 5 узлах сети', check:() => FROZEN.nodes.every(n => state.x.nodesVisited.includes(n)) },
    { id:'scan_found',stage:2, name:'Эхолот',       desc:'Найти скрытый узел командой scan', check:() => state.x.nodesFound.includes('ARCHIVE-07') },
    { id:'mail_five', stage:2, name:'Почтальон',    desc:'Прочитать 5 писем', check:() => state.x.mailRead.length >= 5 },
    { id:'mail_all',  stage:2, name:'Пока входящих нет!', desc:'Прочитать все письма', check:() => FROZEN.mails.every(i => state.x.mailRead.includes(i)) },
    { id:'monitor10', stage:2, name:'Дежурный',     desc:'Увидеть 10 обновлений monitor', check:() => st('monitorTicks') >= 10 },
    { id:'ping_all',  stage:2, name:'Эхо',          desc:'Выполнить ping для 4 разных узлов', check:() => st('pingNodes') >= 4 },
    // файлы
    { id:'read40',    stage:2, name:'Читатель',     desc:'Прочитать 40 разных файлов', check:() => state.filesRead.size >= 40 },
    { id:'all_secret',stage:2, name:'Все тайны',    desc:'Прочитать все файлы .secret на всех узлах', check:() => secretKeys().every(k => state.filesRead.has(k)) },
    { id:'ls_long',   stage:2, name:'Подробности',  desc:'Использовать ls -l', check:() => st('lsl') >= 1 },
    // scp
    { id:'timeline',  stage:2, name:'Хронолог',     desc:'Построить scp timeline', check:() => st('timeline') >= 1 },
    { id:'compare5',  stage:2, name:'Сравнительный анализ', desc:'Сравнить 5 разных пар SCP', check:() => state.x.compare.length >= 5 },
    { id:'sorter',    stage:2, name:'Сортировщик',  desc:'Использовать scp sort с тремя разными ключами', check:() => st('sortKeys') >= 3 },
    { id:'by_who',    stage:2, name:'Кто нашёл',    desc:'Использовать scp by', check:() => st('scpBy') >= 1 },
    { id:'filter_cls',stage:2, name:'Фильтр',       desc:'Использовать scp list --class', check:() => st('listClass') >= 1 },
    { id:'org_tree',  stage:2, name:'Древо',        desc:'Посмотреть org tree', check:() => st('orgTree') >= 1 },
    // дашборды
    { id:'dash_all',  stage:2, name:'Два проекта',  desc:'Открыть данные Arion и Sentinel', check:() => ['arion','sentinel'].every(k => state.x.dash.includes(k)) },
    { id:'deps_graph',stage:2, name:'Зависимости',  desc:'Посмотреть зависимости задач 5 раз', check:() => st('deps') >= 5 },
    { id:'risk_reader',stage:2, name:'Оценка рисков',desc:'Посмотреть риски обоих проектов', check:() => ['arion','sentinel'].every(k => state.x['risk_' + k] || st('risk_' + k)) },
    // домашняя папка
    { id:'h_touch',   stage:2, name:'Первый файл',  desc:'Создать файл в домашней папке', check:() => st('created') >= 1 },
    { id:'h_five',    stage:2, name:'Автор',        desc:'Создать 5 файлов', check:() => st('created') >= 5 },
    { id:'h_mkdir',   stage:2, name:'Архитектор',   desc:'Создать 3 папки', check:() => st('mkdir') >= 3 },
    { id:'h_write',   stage:2, name:'Запись',       desc:'Записать текст в файл через echo >', check:() => st('echoWrite') >= 1 },
    { id:'h_append',  stage:2, name:'Дописать',     desc:'Дописать в файл через echo >>', check:() => st('echoAppend') >= 1 },
    { id:'h_cpmv',    stage:2, name:'Переезд',      desc:'Использовать cp и mv', check:() => st('cp') >= 1 && st('mv') >= 1 },
    { id:'h_rm',      stage:2, name:'Уборка',       desc:'Удалить файл или папку', check:() => st('rm') >= 1 },
    // утилиты
    { id:'alias3',    stage:2, name:'Сокращения',   desc:'Создать 3 алиаса', check:() => st('aliasMade') >= 3 },
    { id:'calc5',     stage:2, name:'Калькулятор',  desc:'Выполнить 5 вычислений в calc', check:() => st('calc') >= 5 },
    { id:'cal_use',   stage:2, name:'Календарь',    desc:'Открыть cal', check:() => st('cal') >= 1 },
    { id:'theme8',    stage:2, name:'Колорист',     desc:'Попробовать 8 разных тем', check:() => state.x.themes.length >= 8 },
    { id:'hist_search',stage:2, name:'Память команд',desc:'Найти команду через history search', check:() => st('histSearch') >= 1 },
    // игры
    { id:'hack3',     stage:2, name:'Взломщик',     desc:'Выиграть hack на сложности 3', check:() => st('hackWin3') >= 1 },
    { id:'hack_fast', stage:2, name:'Быстрые руки', desc:'Выиграть hack, использовав не больше 2 попыток', check:() => st('hackFast') >= 1 },
    { id:'guess_perfect', stage:2, name:'Безупречно', desc:'Угадать 5 из 5 в guess', check:() => st('guessPerfect') >= 1 },
    { id:'guess_streak', stage:2, name:'Серия',     desc:'Серия из 8 верных ответов в guess streak', check:() => st('guessBest') >= 8 },
    { id:'snake15',   stage:2, name:'Змей',         desc:'Набрать 15 очков в snake', check:() => st('snakeBest') >= 15 },
    { id:'maze_win',  stage:2, name:'Выход найден', desc:'Пройти лабиринт', check:() => st('mazeWin') >= 1 },
    { id:'maze3',     stage:2, name:'Без света',    desc:'Пройти лабиринт уровня 3 (туман)', check:() => st('mazeWin3') >= 1 },
    { id:'mem8',      stage:2, name:'Память',       desc:'Повторить последовательность из 8 в memory', check:() => st('memoryBest') >= 8 },
    { id:'daily_done',stage:2, name:'По расписанию',desc:'Выполнить ежедневное задание', check:() => st('dailyDone') >= 1 },
    { id:'daily3',    stage:2, name:'Три дня подряд',desc:'Серия ежедневных заданий: 3 дня', check:() => (state.x.daily.best || 0) >= 3 },
    // скрытые
    { id:'midnight',  stage:2, hidden:true, name:'Полночь',        desc:'Выполнить команду между 00:00 и 00:05', check:() => { const d = nowDate(); return d.getHours() === 0 && d.getMinutes() < 5; } },
    { id:'owl3',      stage:2, hidden:true, name:'Час волка',      desc:'Выполнить команду между 03:00 и 04:00', check:() => hourNow() === 3 },
    { id:'konami3',   stage:2, hidden:true, name:'Упрямый',        desc:'Ввести код Konami трижды.', check:() => st('konami') >= 3 },
    { id:'glitch5',   stage:2, hidden:true, name:'Помехи',         desc:'Пережить 5 сбоев связи', check:() => st('glitches') >= 5 },
    { id:'dawn',      stage:2, hidden:true, name:'Рассвет',        desc:'Прочитать ночной файл .dawn.secret', check:() => st('dawn') >= 1 },
    { id:'lethe',     stage:2, hidden:true, name:'Последнее письмо',desc:'Прочитать письмо на узле LETHE-00', check:() => st('lethe') >= 1 },
    { id:'recluse',   stage:2, hidden:true, name:'Затворник',      desc:'Провести в одной сессии больше 30 минут', check:() => Date.now() - SESSION_START > 30 * 60000 },
    { id:'stage2_complete', stage:2, stageEnd:2, name:'Берег Леты', desc:'Получить все открытые достижения II этапа',
      check:() => ACHIEVEMENTS.filter(a => a.stage === 2 && !a.hidden && a.id !== 'stage2_complete').every(a => state.unlocked[a.id]) }
];

const stage1Done = () => !!state.unlocked.stage1_complete;
const pendingAchLines = [];
let checking = false, again = false;

let catchUp = null;
async function checkAchievements() {
    if (checking) { again = true; return; }
    checking = true;
    try {
        do {
            again = false;
            for (const a of ACHIEVEMENTS) {
                if (state.unlocked[a.id]) continue;
                if (a.stage === 2 && !stage1Done()) continue;
                let ok = false;
                try { ok = a.check(); } catch (e) { ok = false; }
                if (ok) await unlockAchievement(a);
            }
        } while (again);
    } finally {
        checking = false;
        if (catchUp) {
            const n = catchUp.length; catchUp = null;
            if (n) { sfx('ach'); print(`Этап II: засчитано достижений — ${n} (всё, что вы уже сделали). Смотрите: ach 2`, 'ach'); }
        }
    }
}

async function unlockAchievement(a) {
    state.unlocked[a.id] = Date.now();
    saveState();
    if (a.id === 'stage1_complete') catchUp = [];
    if (catchUp && a.stage === 2 && !a.stageEnd) { catchUp.push(a); return; }
    showPopup(a);
    if (state.game) { pendingAchLines.push(a); sfx('ach'); return; }
    if (a.stageEnd) {
        sfx('stageA'); await new Promise(r => setTimeout(r, 250)); sfx('stageB'); await new Promise(r => setTimeout(r, 250)); sfx('stageC');
        const was = busy; busy = true;
        const title = `♛ ЭТАП ${ROMAN[a.stageEnd]} ЗАВЕРШЁН ♛`;
        const w = Math.max(title.length, a.name.length, a.desc.length) + 6;
        print('');
        print('╔' + '═'.repeat(w) + '╗', 'ach');
        await typeLine('║' + (' '.repeat(Math.floor((w - title.length) / 2)) + title).padEnd(w) + '║', 'ach', 25);
        await typeLine('║' + (' '.repeat(Math.floor((w - a.name.length) / 2)) + a.name).padEnd(w) + '║', 'ach', 25);
        await typeLine('║' + (' '.repeat(Math.floor((w - a.desc.length) / 2)) + a.desc).padEnd(w) + '║', 'ach', 12);
        print('╚' + '═'.repeat(w) + '╝', 'ach');
        if (a.stageEnd === 1) { print(`Открыт ЭТАП ${ROMAN[2]}: новые достижения, команды и узлы сети. Смотрите: ach 2`, 'ach'); }
        else print('Дальше только тишина. Или нет?', 'dim');
        print('');
        busy = was;
    } else {
        sfx('ach');
        print(`  ★ ДОСТИЖЕНИЕ: ${a.name} — ${a.desc}`, 'ach');
    }
}
function flushAchLines() {
    while (pendingAchLines.length) { const a = pendingAchLines.shift(); print(`  ★ ДОСТИЖЕНИЕ: ${a.name} — ${a.desc}`, 'ach'); }
}

