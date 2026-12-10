// ============================================================================
//                          ИГРЫ И ЖИВЫЕ РЕЖИМЫ
//  state.game = { name, prompt?, onInput?(line), onKey?(e), cancel?(), timer?, noGlitch }
//  Ctrl+C или q — выход. Достижения за время игры выводятся после неё.
// ============================================================================
function startGame(g) { g.noGlitch = true; state.game = g; updatePrompt(); input.focus(); }
function endGame(msg) {
    const g = state.game; if (!g) return;
    if (g.timer) clearInterval(g.timer);
    (g.timeouts || []).forEach(clearTimeout);
    state.game = null;
    if (msg) print(msg, 'dim');
    updatePrompt(); flushAchLines(); saveState(); checkAchievements(); input.focus();
}
function cancelGame() { const g = state.game; if (!g) return; if (g.cancel) try { g.cancel(); } catch (e) {} endGame('Прервано.'); }
function makeBox(text = '') { const el = document.createElement('pre'); el.className = 'gamebox'; el.textContent = text; output.appendChild(el); output.scrollTop = output.scrollHeight; return el; }
const setBox = (el, text) => { el.textContent = text; output.scrollTop = output.scrollHeight; };

// ---------- hack ----------
const HACK_WORDS = {
    5: ['LIGHT','NIGHT','SHADE','GHOST','CLOCK','VAULT','NOISE','ALARM','CABLE','LASER','BEACH','FIELD','STEEL','FLAME','STONE','ROBOT','PIXEL','ORBIT','RADAR','POWER','LOCKS','TRACE','DRONE','SHELL','ARRAY','BLOCK','GUARD','PHASE','CYCLE','DELTA','SIGMA','OMEGA','EPOCH'],
    7: ['ANOMALY','ARCHIVE','BARRIER','CAPTURE','CONTROL','DESTROY','EXPLORE','FREEZER','GATEWAY','HAZARDS','INTRUDE','JOURNAL','KEEPERS','LANTERN','LOCKOUT','MONITOR','NETWORK','OBSERVE','PACKAGE','PHANTOM','PRISONS','RUNAWAY','SANCTUM','TUNNELS','UNKNOWN','VESSELS','WARDENS','SPECTER','CIPHERS','BUNKERS'],
    9: ['CONTAINED','DANGEROUS','EMERGENCY','GUARDIANS','HAZARDOUS','INCIDENTS','MAINFRAME','OBSERVERS','PARAMETER','TERMINALS','VIGILANCE','WATCHDOGS','ANOMALIES','ARCHIVIST','BREAKDOWN','DATABASES','ENCRYPTED','FIREWALLS','NIGHTMARE','OVERRIDES','PROTOCOLS','SCRAMBLED','SENTINELS','TRANSPORT','UNLOCKING','VANISHING','WHITELIST']
};
const HACK_CFG = { 1:{ len:5, pool:8, tries:4 }, 2:{ len:7, pool:10, tries:4 }, 3:{ len:9, pool:12, tries:3 } };

function runHack(lv, onWin, onLose, noCount) {
    const cfg = HACK_CFG[lv];
    const words = HACK_WORDS[cfg.len].filter(w => w.length === cfg.len).slice().sort(() => Math.random() - .5).slice(0, cfg.pool);
    const target = rand(words); let tries = cfg.tries, used = 0;
    print(`═══ ВЗЛОМ · сложность ${lv} · слов ${words.length} · попыток ${tries} ═══`, 'head');
    words.forEach(w => print(`  0x${(Math.floor(Math.random() * 0xFFFF)).toString(16).toUpperCase().padStart(4, '0')}  ${w}`, 'warn'));
    print('Введите слово из списка (q — выход).', 'dim');
    startGame({ name:'hack', prompt:'hack> ', onInput(line) {
        const w = line.trim().toUpperCase();
        if (!w) return;
        if (w === 'Q' || w === 'EXIT') return endGame('Взлом прерван.');
        if (!words.includes(w)) return err('Этого слова нет в списке.');
        tries--; used++;
        if (w === target) {
            sfx('win'); print(`ДОСТУП РАЗРЕШЁН. Пароль: ${target}. Попыток использовано: ${used}.`, 'success');
            if (!noCount) { bump('hackWin'); if (lv === 3) bump('hackWin3'); if (used <= 2) bump('hackFast'); dailyHook('hack', lv); }
            endGame(); if (onWin) onWin(); return;
        }
        const m = [...w].filter((c, i) => c === target[i]).length;
        print(`  ${w}: совпало ${m} из ${cfg.len}. Осталось попыток: ${tries}`, 'warn'); sfx('tick');
        if (tries <= 0) { sfx('lose'); print(`ТЕРМИНАЛ ЗАБЛОКИРОВАН. Пароль был: ${target}.`, 'error'); endGame(); if (onLose) onLose(); }
    }});
}
def('hack', { d:'взлом терминала: угадайте пароль по совпадениям (сложность 1–3)', u:'hack [1|2|3]', ex:['hack','hack 2','hack 3'], more:'  Ввод — слово из списка. Ответ показывает, сколько букв стоит на своих местах. q — выход.', fn(args) {
    runHack([1, 2, 3].includes(parseInt(args[0])) ? parseInt(args[0]) : 1);
}});

// ---------- guess ----------
function maskedDesc(s, n = 230) {
    let t = s.description.replace(new RegExp('SCP-?' + s.id, 'gi'), 'SCP-███');
    if (s.name && s.name.length > 3) t = t.split(s.name).join('███');
    return t.length > n ? t.slice(0, n) + '…' : t;
}
function guessQuestion(type) {
    const s = rand(guessPool());
    if (type === 'id') return { head:'Какой это SCP? (номер)', body:`Класс: ${(getClass(s.class) || {}).name || s.class} · риск: ${(getRisk(s.risk) || {}).name || s.risk}\n${maskedDesc(s)}`, check:a => normalizeId(a.replace(/\D/g, '') || '-') === s.id, answer:'SCP-' + s.id };
    if (type === 'class') return { head:`Какого класса SCP-${s.id} «${s.name}»?`, body:maskedDesc(s, 160) + '\nКлассы: ' + SCP_CLASSES.slice(0, 8).map(c => c.name).join(', ') + '…', check:a => { const c = findClass(a); return !!c && c.id === s.class; }, answer:(getClass(s.class) || {}).name || s.class };
    return { head:`Какой класс риска у SCP-${s.id} «${s.name}»?`, body:'Варианты: ' + RISK_CLASSES.map(r => r.name).join(', '), check:a => { const r = findRisk(a); return !!r && r.id === s.risk; }, answer:(getRisk(s.risk) || {}).name || s.risk };
}
def('guess', { d:'угадайка по реестру: режимы id, class, risk, mix, streak', u:'guess [id|class|risk|mix|streak]', ex:['guess','guess id','guess class','guess risk','guess streak'], more:'  mix — 5 вопросов разных типов; id/class/risk — 5 вопросов одного типа; streak — до первой ошибки, считается серия. skip — пропустить, q — выход.', fn(args) {
    const mode = (args[0] || 'mix').toLowerCase();
    if (!['id', 'class', 'risk', 'mix', 'streak'].includes(mode)) return err('Режимы: id, class, risk, mix, streak');
    let n = 0, ok = 0, streak = 0, cur = null; const total = mode === 'streak' ? Infinity : 5;
    const next = () => {
        n++; const type = mode === 'mix' || mode === 'streak' ? rand(['id', 'class', 'risk']) : mode;
        cur = guessQuestion(type);
        print(''); print(`Вопрос ${n}${total === Infinity ? '' : '/' + total}${mode === 'streak' ? ' · серия ' + streak : ''}: ${cur.head}`, 'warn'); print(cur.body, 'dim');
    };
    const finish = () => {
        print(''); print(`Итог: ${ok} из ${n - (mode === 'streak' ? 0 : 0)}${mode === 'streak' ? ' · серия ' + streak : ''}.`, 'success');
        if (mode === 'streak') { setMax('guessBest', streak); if (streak >= 4) bump('guessWin'); print(`Рекорд серии: ${st('guessBest')}`, 'dim'); }
        else { if (ok >= 4) bump('guessWin'); if (ok === 5) bump('guessPerfect'); }
        dailyHook('guess', mode === 'streak' ? streak : ok);
        endGame();
    };
    print(`═══ УГАДАЙКА · режим ${mode} ═══`, 'head'); print('Ответ — в строке ввода. skip — пропустить, q — выход.', 'dim');
    startGame({ name:'guess', prompt:'guess> ', onInput(line) {
        const a = line.trim(); if (!a) return;
        if (a.toLowerCase() === 'q' || a.toLowerCase() === 'exit') { if (mode === 'streak') return finish(); return endGame('Игра прервана.'); }
        let good = false;
        if (a.toLowerCase() === 'skip') print('Пропущено. Ответ: ' + cur.answer, 'dim');
        else if (cur.check(a)) { good = true; ok++; streak++; sfx('win'); print('Верно!', 'success'); }
        else { sfx('lose'); print('Неверно. Ответ: ' + cur.answer, 'error'); if (mode === 'streak') { setMax('guessBest', streak); return finish(); } }
        if (!good && mode === 'streak') { setMax('guessBest', streak); return finish(); }
        setMax('guessBest', streak);
        if (n >= total) return finish();
        next();
    }, cancel() { setMax('guessBest', streak); } });
    next();
}});

// ---------- daily ----------
const DAILY_QA = 4;
const DAILY_PHRASES = ['шум был здесь раньше нас', 'не отвечайте ему', 'свет горит в другую сторону', 'дверь открывается сама', 'контроль ради жизни', 'темнота ещё не решила', 'архив помнит всё', 'надир ближе чем кажется', 'январь всегда январь', 'миндальная вода спасёт', 'тишина тоже говорит', 'нулевая точка'];
const DAILY_WORDS = ['lamp', 'noise', 'archive', 'nadir', 'umbra', 'door', 'zenith', 'vault', 'signal', 'echo'];
const todayISO = () => { const d = nowDate(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const yesterdayISO = () => { const d = new Date(nowMs() - 86400000); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const shuffle = (arr, rng) => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const mkR = seed => { const rng = mulberry32(hashStr(seed)); return { rng, pick: a => a[Math.floor(rng() * a.length)], ri: (a, b) => a + Math.floor(rng() * (b - a + 1)) }; };

const DAILY_GENS = [
    R => { const s = R.pick(guessPool()); return { t:`SCP-${s.id} «${s.name}»: назовите класс объекта.`, ok:x => { const c = findClass(x); return !!c && c.id === s.class; } }; },
    R => { const s = R.pick(guessPool()); return { t:`SCP-${s.id} «${s.name}»: назовите класс риска.`, ok:x => { const r = findRisk(x); return !!r && r.id === s.risk; } }; },
    R => { const L = SCP_OBJECTS.filter(s => parseDate(s.date)); let a, b; do { a = R.pick(L); b = R.pick(L); } while (+parseDate(a.date) === +parseDate(b.date));
        const w = parseDate(a.date) > parseDate(b.date) ? a : b;
        return { t:`Какой объект обнаружен позже: SCP-${a.id} или SCP-${b.id}? Ответ — номер.`, ok:x => normalizeId(x.replace(/\D/g, '') || '-') === w.id }; },
    R => { const c = R.pick(SCP_CLASSES.filter(c => SCP_OBJECTS.some(s => s.class === c.id))), n = SCP_OBJECTS.filter(s => s.class === c.id).length;
        return { t:`Сколько объектов класса «${c.name}» в реестре? (scp list --class)`, ok:x => parseInt(x) === n }; },
    R => { const m = discovererMap(), k = R.pick(Object.keys(m).filter(k => m[k].length >= 2));
        return { t:`Сколько объектов в реестре обнаружил(а) «${k}»? (scp by)`, ok:x => parseInt(x) === m[k].length }; },
    R => { const L = SCP_OBJECTS.filter(s => parseDate(s.date)); let a, b; do { a = R.pick(L); b = R.pick(L); } while (a.id === b.id);
        const d = Math.abs(Math.round((parseDate(a.date) - parseDate(b.date)) / 86400000));
        return { t:`Сколько дней между обнаружением SCP-${a.id} и SCP-${b.id}? (scp compare)`, ok:x => parseInt(x) === d }; },
    R => { const s = R.pick(guessPool()), c = getClass(s.class), r = getRisk(s.risk);
        return { t:`Какой это SCP? Класс: ${c ? c.name : s.class}, риск: ${r ? r.name : s.risk}.\n  ${maskedDesc(s, 170)}\nОтвет — номер.`, ok:x => normalizeId(x.replace(/\D/g, '') || '-') === s.id }; },
    R => { const p = R.pick(DAILY_PHRASES), k = R.ri(2, 20);
        return { t:`Шифр Цезаря, сдвиг ${k} вперёд. Расшифруйте:\n  ${CIPHERS.caesar.enc(p, k)}`, ok:x => ye(x) === ye(p) }; },
    R => { const p = R.pick(DAILY_PHRASES);
        return { t:`Атбаш. Расшифруйте:\n  ${CIPHERS.atbash.enc(p)}`, ok:x => ye(x) === ye(p) }; },
    R => { const p = R.pick(DAILY_PHRASES), key = R.pick(['lamp', 'noise', 'door', 'night', 'zenith']);
        return { t:`Шифр Виженера, ключ «${key}». Расшифруйте:\n  ${CIPHERS.vigenere.enc(p, key)}`, ok:x => ye(x) === ye(p) }; },
    R => { const w = R.pick(DAILY_WORDS);
        return { t:`Base64 (латиница). Расшифруйте слово:\n  ${b64enc(w)}`, ok:x => x.trim().toLowerCase() === w }; },
    R => { const w = R.pick(DAILY_WORDS);
        return { t:`HEX. Расшифруйте слово:\n  ${hexenc(w)}`, ok:x => x.trim().toLowerCase() === w }; },
    R => { const a = R.ri(3, 19), b = R.ri(3, 19), c = R.ri(2, 9), d = R.ri(5, 40);
        return { t:`Посчитайте: (${a} + ${b}) × ${c} − ${d}`, ok:x => parseInt(x) === (a + b) * c - d }; },
    R => { const n = R.ri(20, 250);
        return { t:`Переведите ${n} в двоичную систему.`, ok:x => x.trim().replace(/^0b/i, '') === n.toString(2) }; },
    R => { const n = R.ri(100, 4000);
        return { t:`Переведите ${n} в шестнадцатеричную систему (строчными буквами).`, ok:x => x.trim().toLowerCase().replace(/^0x/, '') === n.toString(16) }; },
    R => { const a = R.ri(2, 9), d = R.ri(2, 9);
        return { t:`Продолжите ряд: ${a}, ${a + d}, ${a + 2 * d}, ${a + 3 * d}, …`, ok:x => parseInt(x) === a + 4 * d }; },
    R => { const w = R.pick(Object.keys(COMMANDS).filter(k => !COMMANDS[k].secret && /^[a-z]{5,9}$/.test(k))), sh = shuffle(w.split(''), R.rng).join('');
        return { t:`Составьте название команды терминала из букв: ${sh}`, ok:x => x.trim().toLowerCase() === w }; }
];
function buildDaily(today) { const R = mkR(today); return shuffle(DAILY_GENS, R.rng).slice(0, DAILY_QA).map(g => g(R)); }

// задания-действия: mode 'max' — лучшее значение, 'sum' — накопление
const ACTIONS = {
    snake:   { mode:'max', mk:R => R.ri(5, 12), text:a => `Наберите ${cnt(a.goal, 'очко')} в змейке за одну игру.`,                 start:() => COMMANDS.snake.fn([]) },
    maze:    { mode:'max', mk:R => R.ri(1, 2),  text:a => `Пройдите лабиринт уровня ${a.goal} или выше.`,                      start:a => COMMANDS.maze.fn([String(a.goal)]) },
    hack:    { mode:'max', mk:R => R.ri(1, 3),  text:a => `Выиграйте взлом (hack) сложности ${a.goal} или выше.`,              start:a => COMMANDS.hack.fn([String(a.goal)]) },
    memory:  { mode:'max', mk:R => R.ri(5, 7),  text:a => `Повторите в memory последовательность из ${cnt(a.goal, 'цифра')}.`,          start:() => COMMANDS.memory.fn([]) },
    guess:   { mode:'max', mk:R => R.ri(3, 4),  text:a => `Ответьте верно минимум на ${a.goal} вопроса в guess (из 5).`,       start:() => COMMANDS.guess.fn(['mix']) },
    read:    { mode:'sum', mk:R => R.ri(2, 4),  text:a => `Прочитайте файлы, которых вы ещё не открывали: ${a.goal} шт.` },
    decrypt: { mode:'sum', mk:R => R.ri(1, 2),  text:a => `Расшифруйте .enc-файлы: ${a.goal} шт.`, need:() => state.x.level >= 1 }
};
function makeAction(today) {
    const R = mkR(today + ':act'), kind = R.pick(Object.keys(ACTIONS).filter(k => !ACTIONS[k].need || ACTIONS[k].need()));
    return { kind, goal:ACTIONS[kind].mk(R), mode:ACTIONS[kind].mode, n:0, done:false };
}
function dailyFinish() {
    const D0 = state.x.daily, today = todayISO();
    if (D0.done === today) return;
    D0.streak = D0.last === yesterdayISO() ? D0.streak + 1 : 1; D0.best = Math.max(D0.best || 0, D0.streak); D0.last = today; D0.done = today; bump('dailyDone');
    sfx('win'); print(`Задание дня выполнено! Серия: ${cnt(D0.streak, 'день')} (рекорд ${D0.best}).`, 'success'); saveState();
}
// игры и команды сообщают сюда о своих результатах
function dailyHook(kind, val) {
    const D0 = state.x.daily, a = D0.act, today = todayISO();
    if (!a || a.done || D0.day !== today || D0.done === today || a.kind !== kind) return;
    a.n = a.mode === 'max' ? Math.max(a.n, val) : a.n + val;
    if (a.n >= a.goal) {
        a.done = true; print('★ Задание дня: условие выполнено.', 'ach');
        if (D0.step >= DAILY_QA) dailyFinish();
    }
    saveState();
}

def('daily', { d:'задание дня: вопросы и одно дело (серия по дням)', u:'daily', ex:['daily'], fn() {
    const D0 = state.x.daily, today = todayISO();
    if (D0.done === today) { print(`Сегодняшнее задание уже выполнено. Серия: ${cnt(D0.streak, 'день')}, рекорд: ${D0.best}.`, 'success'); return print('Приходите завтра.', 'dim'); }
    if (D0.day !== today) { D0.day = today; D0.step = 0; D0.act = makeAction(today); saveState(); }
    const qs = buildDaily(today), a = D0.act, A = ACTIONS[a.kind], total = qs.length + 1;
    print(`═══ ЗАДАНИЕ НА ${dstr(nowDate())} · пунктов: ${total} ═══`, 'head');
    const doAction = () => {
        print(''); print(`Пункт ${total}/${total}: ${A.text(a)}`, 'warn');
        if (a.done) { print('Условие уже выполнено сегодня.', 'success'); return dailyFinish(); }
        if (a.n) print(`Прогресс: ${a.n}/${a.goal}`, 'dim');
        if (A.start) { print('Запускаю…', 'dim'); A.start(a); }
        else print('Сделайте это в любой момент сегодня. Условие засчитается само, и задание закроется.', 'dim');
    };
    if (D0.step >= qs.length) return doAction();
    const ask = () => { print(''); print(`Пункт ${D0.step + 1}/${total}: ${qs[D0.step].t}`, 'warn'); };
    print('q — выход (прогресс сохраняется).', 'dim');
    startGame({ name:'daily', prompt:'daily> ', onInput(line) {
        const x = line.trim(); if (!x) return;
        if (x.toLowerCase() === 'q' || x.toLowerCase() === 'exit') return endGame('Прогресс сохранён. Вернуться: daily');
        if (!qs[D0.step].ok(x)) { sfx('lose'); return print('Неверно. Попробуйте ещё раз.', 'error'); }
        sfx('win'); print('Верно.', 'success'); D0.step++; saveState();
        if (D0.step < qs.length) return ask();
        endGame(); doAction();
    }});
    ask();
}});

// ---------- memory ----------
def('memory', { d:'запомните последовательность цифр и повторите', u:'memory', ex:['memory'], more:'  Каждый раунд на одну цифру длиннее. q — выход.', fn() {
    let r = 3, seq = '', ok = false;
    const box = makeBox('');
    const round = () => {
        ok = false; seq = Array.from({ length:r }, () => Math.floor(Math.random() * 10)).join('');
        setBox(box, `Раунд ${r - 2} · запоминайте:\n\n   ${seq.split('').join(' ')}\n`);
        const g = state.game; g.accept = false;
        g.timeouts.push(setTimeout(() => { setBox(box, `Раунд ${r - 2} · введите последовательность из ${r} цифр:\n\n   ${'* '.repeat(r)}\n`); g.accept = true; }, 900 + r * 350));
    };
    print('═══ ПАМЯТЬ ═══', 'head');
    startGame({ name:'memory', prompt:'memory> ', timeouts:[], accept:false, onInput(line) {
        const g = state.game, x = line.trim().replace(/\s+/g, '');
        if (x.toLowerCase() === 'q' || x.toLowerCase() === 'exit') { endGame(`Лучший результат: ${st('memoryBest')}.`); return; }
        if (!g.accept) return;
        if (x === seq) { sfx('win'); setMax('memoryBest', r); print(`Верно! (${cnt(r, 'цифра')})`, 'success'); dailyHook('memory', r); r++; round(); }
        else { sfx('lose'); print(`Ошибка. Было: ${seq}. Вы дошли до ${cnt(r - 1, 'цифра')}.`, 'error'); endGame(); }
    }});
    round();
}});

// ---------- snake ----------
// ---------- monitor ----------
def('monitor', { d:'живой монитор сети (любая клавиша — выход)', u:'monitor', fn() {
    const names = visibleNodes(), load = {}; names.forEach(n => load[n] = 20 + Math.random() * 50);
    let tick = 0; const box = makeBox('');
    const draw = () => {
        tick++; bump('monitorTicks');
        let t = `МОНИТОР СЕТИ · такт ${tick} · ${nowDate().toLocaleTimeString('ru-RU')}\n\n`;
        names.forEach(n => { load[n] = Math.max(2, Math.min(98, load[n] + (Math.random() - .5) * 18)); const ok = NODE_META[n].lvl <= state.x.level; t += `${pad(n, 12)} ${bar(load[n], 24)} ${lpad(Math.round(load[n]), 3)}%  ${n === 'LETHE-00' ? 'тишина' : ok ? 'OK' : 'закрыт'}\n`; });
        setBox(box, t + '\nлюбая клавиша — выход');
        if (tick % 5 === 0) checkAchievements();
    };
    startGame({ name:'monitor', prompt:'', onKey() { endGame('Мониторинг остановлен.'); return true; }, timer:setInterval(draw, 1000) });
    draw();
}});

