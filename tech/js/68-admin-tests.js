// ============================================================================
//  Проверки для admin test / admin test_opt (пакет 1: ядро, оболочка, время, хранилище).
//  Следующие пакеты добавляют свои проверки через addTest(...).
// ============================================================================
const walkAllNodes = (node, cb, path = '') => {
    cb(path || '/', node);
    if (node.type === 'dir') for (const [k, c] of Object.entries(node.children)) walkAllNodes(c, cb, path + '/' + k);
};
const allNodeSpecs = () => Object.keys(NODES).map(n => [n, NODES[n].fs]);
const R = (status, value, threshold, details) => ({ status, value, threshold, details: details || [] });
const skip = why => ({ status:'SKIP', details:[why] });

// ===== содержание =====
addTest({ suite:'content', group:'chain', critical:true, name:'Хеши паролей G1–G4 заданы и различны', run() {
    const bad = [], seen = new Set();
    for (let n = 1; n <= 4; n++) {
        const h = GUEST_HASH[n];
        if (typeof h !== 'number') bad.push(`G${n}: нет хеша`); else if (seen.has(h)) bad.push(`G${n}: хеш совпадает с другой ступенью`); else seen.add(h);
        if (!GUEST_TITLES[n]) bad.push(`G${n}: нет звания`);
    }
    for (let n = 5; n <= 8; n++) if (GUEST_HASH[n] !== undefined && typeof GUEST_HASH[n] !== 'number') bad.push(`G${n}: некорректный хеш`);
    return bad.length ? R('FAIL', bad.length + ' проблем', 0, bad) : R('PASS', `${availableLevels().length} ступеней`, '≥ 4');
} });
addTest({ suite:'content', group:'chain', critical:true, name:'Все .enc расшифровываются своим ключом', run() {
    const bad = []; let total = 0;
    allNodeSpecs().forEach(([name, fs]) => walkAllNodes(fs, (p, n) => {
        if (n.type !== 'file' || !n.enc) return;
        total++;
        const c = CIPHERS[n.enc.method];
        if (!c) { bad.push(`${name}:${p} — нет метода ${n.enc.method}`); return; }
        const key = c.key === 'number' ? parseInt(n.enc.key) : c.key ? n.enc.key : null;
        let back; try { back = c.dec(textOf(n), key); } catch (e) { back = null; }
        if (ye(String(back)) !== ye(String(n.plain))) bad.push(`${name}:${p} — результат не совпал с исходным текстом`);
    }));
    const d = bad.slice();
    if (total !== ENC_TOTAL) d.push(`ENC_TOTAL = ${ENC_TOTAL}, найдено ${total} файлов .enc (достижение «Шифр сломан» привязано к 8 исходным)`);
    return bad.length ? R('FAIL', `${bad.length} из ${total}`, 0, d) : total !== ENC_TOTAL ? R('WARN', total, ENC_TOTAL, d) : R('PASS', `${total} из ${total}`, 'все');
} });
addTest({ suite:'content', group:'integrity', name:'Письма: уникальные номера, ступени в пределах', run() {
    const ids = new Set(), bad = [];
    MAILS.forEach(m => { if (ids.has(m.id)) bad.push('повтор номера ' + m.id); ids.add(m.id); if (!(m.lvl >= 0 && m.lvl <= MAX_LEVEL)) bad.push(`письмо ${m.id}: ступень ${m.lvl}`); });
    return bad.length ? R('FAIL', bad.length, 0, bad) : R('PASS', cnt(MAILS.length, 'письмо'));
} });
addTest({ suite:'content', group:'integrity', name:'Идентификаторы достижений уникальны', run() {
    const seen = new Set(), bad = [];
    ACHIEVEMENTS.forEach(a => { if (seen.has(a.id)) bad.push(a.id); seen.add(a.id); });
    return bad.length ? R('FAIL', bad.length, 0, bad) : R('PASS', cnt(ACHIEVEMENTS.length, 'достижение'));
} });
addTest({ suite:'content', group:'integrity', name:'У каждой команды есть описание и формат (справка)', run() {
    const bad = Object.keys(COMMANDS).filter(helpVisible).filter(n => !COMMANDS[n].d || !COMMANDS[n].u);
    return bad.length ? R('WARN', bad.length + ' без справки', 0, bad) : R('PASS', cnt(Object.keys(COMMANDS).filter(helpVisible).length, 'команда'));
} });
addTest({ suite:'content', group:'integrity', name:'Все команды видны в разделах справки', run() {
    const bad = Object.keys(COMMANDS).filter(helpVisible).filter(n => !sectionOfCmd(n));
    return bad.length ? R('WARN', bad.length + ' вне разделов (попадают в «Утилиты»)', 0, bad) : R('PASS', 'все в разделах');
} });
addTest({ suite:'content', group:'integrity', name:'Файловое дерево: все файлы читаются', run() {
    const bad = []; let files = 0;
    allNodeSpecs().forEach(([name, fs]) => walkAllNodes(fs, (p, n) => { if (n.type === 'file') { files++; try { textOf(n); } catch (e) { bad.push(`${name}:${p} — ${e.message}`); } } }));
    return bad.length ? R('FAIL', bad.length, 0, bad) : R('PASS', cnt(files, 'файл'));
} });
addTest({ suite:'content', group:'integrity', name:'Версия данных совпадает с версией терминала', run() {
    const dv = DATA.meta.dataVersion;
    return dv === CONFIG.dataVersion ? R('PASS', dv, CONFIG.dataVersion) : R('FAIL', dv || 'нет', CONFIG.dataVersion, ['Обновите data-tech.js и страницу (Ctrl+F5)']);
} });
addTest({ suite:'content', group:'integrity', critical:true, name:'Сохранение: сжатие и восстановление без потерь', run() {
    const core = JSON.stringify(coreObject()), vol = JSON.stringify(volObject()), d = [];
    const pc = LZ.pack(core), pv = LZ.pack(vol);
    const okC = LZ.unpack(pc) === core, okV = LZ.unpack(pv) === vol;
    const packed = hashStr(pv).toString(16) + ':' + pv, back = parseVol(packed);
    const okP = back && JSON.stringify(back) === vol;
    d.push(`ядро ${core.length} → ${pc.length}, объём ${vol.length} → ${pv.length}`);
    return okC && okV && okP ? R('PASS', 'без потерь', 'совпадение', d) : R('FAIL', 'расхождение', 'совпадение', d.concat(['ядро: ' + okC, 'объём: ' + okV, 'контрольная сумма и разбор: ' + !!okP]));
} });
addTest({ suite:'content', group:'integrity', name:'Миграция: старый формат читается', run() {
    const probe = { unlocked:{ first:1 }, history:['help'], theme:'green', commands:5, x:{ level:2, stats:{ a:1 }, daily:{} } };
    const keep = JSON.parse(JSON.stringify(coreObject())), home = state.x.home;
    applySaved(probe); const ok = state.x.level === 2 && state.commands === 5 && state.unlocked.first === 1 && Array.isArray(state.x.journal) && !!state.settings;
    applySaved(keep); state.x.home = home;
    return ok ? R('PASS', 'поля добавлены без потерь') : R('FAIL', 'миграция не сработала');
} });
addTest({ suite:'content', group:'calendar', name:'МСК: каждая дата от 21.12.2026 до 01.03.2027', run() {
    const bad = []; let days = 0, wd = 0;
    for (let ms = mskToMs(2026, 12, 21, 12); ms <= mskToMs(2027, 3, 1, 12); ms += 86400000) {
        const p = mskParts(ms); days++;
        if (p.wd !== wd) bad.push(`день недели ${p.d}.${p.mo}.${p.y}: ${p.wd}, ожидался ${wd}`);
        wd = (wd + 1) % 7;
        if (mskDayStart(ms) !== mskToMs(p.y, p.mo, p.d)) bad.push('начало дня ' + p.d + '.' + p.mo);
        const w = mskWeekStart(ms), wp = mskParts(w); if (wp.wd !== 0 || wp.h !== 0) bad.push('начало недели ' + p.d + '.' + p.mo);
        if (mskWeekStart(mskWeekStart(ms) + 7 * 86400000 - 1000) !== w) bad.push('конец недели ' + p.d + '.' + p.mo);
    }
    return bad.length ? R('FAIL', bad.length, 0, bad) : R('PASS', cnt(days, 'день'), '21.12.2026–01.03.2027');
} });
addTest({ suite:'content', group:'calendar', name:'Недели дел: 11 понедельников подряд до 01.03.2027', run() {
    const starts = []; for (let i = 0; i < 11; i++) starts.push(mskToMs(2026, 12, 21 + 7 * i, 0, 0));
    const bad = starts.filter(s => mskParts(s).wd !== 0 || mskParts(s).h !== 0);
    const last = mskParts(starts[10]);
    const d = [`первая: ${fmtMsk(starts[0])}`, `последняя: ${fmtMsk(starts[10])}`];
    return bad.length || !(last.y === 2027 && last.mo === 3 && last.d === 1) ? R('FAIL', 'сетка недель нарушена', 0, d) : R('PASS', cnt(11, 'дело'), 'неделя 11 = 01.03.2027', d);
} });
addTest({ suite:'content', group:'calendar', name:'Единое «сейчас»: машина времени сдвигает расчёты', run() {
    const was = { offset:TIME.offset, machine:TIME.machine };
    try {
        setMachineTime(2027, 1, 1, 0, 0);
        const p = mskParts(), ok = p.y === 2027 && p.mo === 1 && p.d === 1 && p.h === 0 && p.mi <= 1;
        const night = isNight === undefined ? null : localParts().h;
        return ok ? R('PASS', fmtMsk()) : R('FAIL', fmtMsk());
    } finally { TIME.offset = was.offset; TIME.machine = was.machine; }
} });
addTest({ suite:'content', group:'calendar', name:'Склонения: числа и слова', run() {
    const cases = [[cnt(1, 'файл'), '1 файл'], [cnt(2, 'файл'), '2 файла'], [cnt(5, 'файл'), '5 файлов'], [cnt(11, 'очко'), '11 очков'], [cnt(21, 'очко'), '21 очко'],
        [cntAcc(1, 'минута'), '1 минуту'], [cntAcc(2, 'минута'), '2 минуты'], [cntAcc(11, 'минута'), '11 минут'], [fmtNum(1234.5), '1\u00A0234,5']];
    const bad = cases.filter(([a, b]) => a !== b).map(([a, b]) => `${a} ≠ ${b}`);
    return bad.length ? R('FAIL', bad.length, 0, bad) : R('PASS', cases.length + ' примеров');
} });
addTest({ suite:'content', group:'locks', name:'login принимает только следующую ступень', run() {
    const d = [], bad = [];
    const t = (c, n, pw, want) => { const k = loginCheck(c, n, pw).kind; if (k !== want) bad.push(`loginCheck(${c},${n}) = ${k}, ожидалось ${want}`); };
    t(0, 3, 'x', 'order'); t(0, 2, 'x', 'order'); t(1, 2, 'неверный', 'bad'); t(2, 2, 'x', 'already'); t(0, 0, 'x', 'format'); t(0, 1, '', 'format'); t(4, 5, 'x', GUEST_HASH[5] ? 'bad' : 'closed');
    const before = st('badPass'); loginCheck(0, 4, 'x'); if (st('badPass') !== before) bad.push('проверка порядка трогает счётчик ошибок');
    return bad.length ? R('FAIL', bad.length, 0, bad) : R('PASS', '7 сценариев');
} });
addTest({ suite:'content', group:'locks', name:'Требования к командам: ступень и достижение', run() {
    const bad = [];
    state.x.level = 1; delete state.unlocked.stage1_complete;
    if (!reqMissing({ lvl:2 })) bad.push('G2 при G1 должно быть закрыто');
    if (!/G2/.test(reqMissing({ lvl:2 }))) bad.push('сообщение о ступени без номера');
    if (!/Всё под контролем/.test(reqMissing({ ach:'stage1_complete' }) || '')) bad.push('сообщение о достижении без названия');
    state.x.level = 3; state.unlocked.stage1_complete = 1;
    if (reqMissing({ lvl:2, ach:'stage1_complete' })) bad.push('выполненные требования считаются невыполненными');
    if (reqTag({ ach:'stage1_complete' }) !== ' [Э1]' || reqTag({ lvl:2 }) !== ' [G2]') bad.push('пометки [Э1]/[G2]');
    return bad.length ? R('FAIL', bad.length, 0, bad) : R('PASS', '5 проверок');
} });
addTest({ suite:'content', group:'locks', critical:true, name:'admin невидима: нет в списках, подсказках и справке', run: async () => {
    const bad = [];
    if (Object.prototype.hasOwnProperty.call(COMMANDS, 'admin')) bad.push('admin есть в COMMANDS');
    const helpAll = await captureOutput(() => COMMANDS.help.fn(['-a']));
    if (/admin/i.test(helpAll)) bad.push('admin виден в help -a');
    for (const s of HELP_SECTIONS) { const o = await captureOutput(() => COMMANDS.help.fn([String(s.n)])); if (/admin/i.test(o)) bad.push('admin виден в help ' + s.n); }
    const dbg = await captureOutput(() => COMMANDS.debug.fn([])), nf = await captureOutput(() => COMMANDS.neofetch.fn([]));
    if (/admin/i.test(dbg)) bad.push('admin виден в debug');
    if (/admin/i.test(nf)) bad.push('admin виден в neofetch');
    const tabOpts = [...Object.keys(COMMANDS), ...Object.keys(ALIASES)];
    if (tabOpts.some(k => k === 'admin')) bad.push('admin в Tab-подсказках');
    return bad.length ? R('FAIL', bad.length, 0, bad) : R('PASS', 'нигде не найдена');
} });
addTest({ suite:'content', group:'locks', critical:true, name:'Неверный admin отвечает как неизвестная команда', run: async () => {
    const a = await captureOutput(() => processCommand('admin test неверныйпароль'));
    const b = await captureOutput(() => processCommand('admin'));
    const c = await captureOutput(() => processCommand('admin time 99.99.2026 0.0 неверныйпароль'));
    const same = a === b && b === c;
    const hist = state.history.some(h => /admin/i.test(h));
    const d = same ? [] : ['ответы различаются:', a.split('\n').pop(), b.split('\n').pop(), c.split('\n').pop()];
    if (hist) d.push('admin попал в историю команд');
    return same && !hist ? R('PASS', 'ответы одинаковы, история чистая') : R('FAIL', 'расхождение', 0, d);
} });
addTest({ suite:'content', group:'leaks', critical:true, name:'Скрытые фазы Atlas и Solaris нигде не просачиваются', run: async () => {
    const bad = [], lvl = state.x.level; state.x.level = 8;
    let total = 0, hiddenGroups = 0;
    for (const key of ['atlas', 'solaris']) {
        const P = PROJ[key], vis = new Set(P.groups), hid = P.full.filter(g => !vis.has(g));
        hiddenGroups += hid.length; if (!hid.length) continue;
        const needles = []; hid.forEach(g => { needles.push(g.label); g.tasks.forEach(t => { needles.push(t.id, t.name); }); });
        const phaseRe = new RegExp('(^|[^A-Za-zА-Яа-я0-9])(' + hid.map(g => g.id).join('|') + ')([^A-Za-zА-Яа-я0-9]|$)');
        const outs = [], run = async a => { total++; const o = await captureOutput(() => COMMANDS[key].fn(a)); outs.push([a.join(' '), o]); return o; };
        await run([]); await run(['list']); await run(['risks']); await run(['overdue']); await run(['timeline']);
        for (const g of P.groups) { await run(['phase', g.num]); await run(['timeline', g.num]); for (const t of g.tasks) { await run(['task', t.id]); await run(['deps', t.id]); await run(['deps', t.id, 'rev']); await run(['eta', t.id]); } }
        for (const g of hid) for (const w of [g.label.split(' ')[0], ...g.tasks.slice(0, 3).map(t => t.name.split(' ')[0])]) if (w.length > 4) await run(['search', w]);
        outs.push(['budget', await captureOutput(() => COMMANDS.budget.fn([key]))]);
        // файлы узла
        const node = NODES[key.toUpperCase() + '-01'];
        if (node) walkAllNodes(node.fs, (p2, n) => { outs.push(['путь ' + p2, p2]); if (n.type === 'file') outs.push(['файл ' + p2, textOf(n)]); });
        outs.forEach(([a, o]) => {
            needles.filter(x => x && x.length >= 4).forEach(nd => { if (o.includes(nd)) bad.push(`${key}: «${nd.slice(0, 40)}» в «${a}»`); });
            if (phaseRe.test(o)) bad.push(`${key}: идентификатор скрытой фазы в «${a}»`);
            hid.forEach(g => g.tasks.forEach(t => { if (new RegExp('(^|[^A-Za-z0-9.])' + t.id.replace('.', '\\.') + '([^A-Za-z0-9.]|$)').test(o)) bad.push(`${key}: ${t.id} в «${a}»`); }));
        });
        // скрытый идентификатор должен вести себя как несуществующий
        const norm = (o, q) => o.split(q).join('X');
        for (const g of hid) {
            const t = g.tasks[0]; if (!t) continue;
            const a = norm(await captureOutput(() => COMMANDS[key].fn(['task', t.id])), t.id), b = norm(await captureOutput(() => COMMANDS[key].fn(['task', 'Z9.9'])), 'Z9.9');
            if (a !== b) bad.push(`${key}: task ${t.id} отвечает иначе, чем несуществующая задача`);
            const c = norm(await captureOutput(() => COMMANDS[key].fn(['phase', g.id])), g.id), d = norm(await captureOutput(() => COMMANDS[key].fn(['phase', 'zz9'])), 'zz9');
            if (c !== d) bad.push(`${key}: phase ${g.id} отвечает иначе, чем несуществующий раздел`);
        }
    }
    state.x.level = lvl;
    const uniq = [...new Set(bad)];
    return uniq.length ? R('FAIL', uniq.length + ' утечек', 0, uniq) : R('PASS', `${total} запросов, скрытых фаз ${hiddenGroups}`, 'утечек нет');
} });
addTest({ suite:'content', group:'integrity', name:'Проекты: видимые фазы по правилу endDate предыдущей', run() {
    const d = [], bad = [];
    ['atlas', 'solaris'].forEach(k => {
        const P = PROJ[k], full = P.full, vis = P.groups; let exp = [], prevVis = true;
        full.forEach((g, i) => { const v = !g.hidden || (i > 0 && prevVis && full[i - 1].end != null); if (v) exp.push(g.id); prevVis = v; });
        if (exp.join() !== vis.map(g => g.id).join()) bad.push(`${k}: ожидалось ${exp.join()}, получено ${vis.map(g => g.id).join()}`);
        d.push(`${k}: видимых ${vis.length} из ${full.length}`);
    });
    return bad.length ? R('FAIL', bad.length, 0, bad) : R('PASS', d.join(' · '));
} });
addTest({ suite:'content', group:'integrity', critical:true, name:'Разметка .md: ни одного опасного элемента', run() {
    const hostile = '# <img src=x onerror=alert(1)>\n<script>alert(2)</script> **<b>x</b>** [a](javascript:alert(3)) [b](http://x.y) `<i>` {{stamp:<u>}} {{bar:9999}}\n> [!ВНИМАНИЕ] <iframe src=x>\n| <a href=x>y</a> |\n|---|\n| <svg onload=x> |\n```\n<script>1</script>\n```\n- <style>*{}</style>';
    const before = output.childElementCount, root = renderMarkdown(hostile, { dir:'/' });
    const forbidden = root.querySelectorAll('img,script,iframe,a,svg,style,b,u,i,object,embed,link,form,input,button,[onerror],[onload],[href],[src]');
    const links = [...root.querySelectorAll('.md-link')].map(e => e.dataset.path);
    root.remove();
    const d = []; if (forbidden.length) d.push('найдено элементов: ' + forbidden.length); if (links.length) d.push('ссылки: ' + links.join(', '));
    return forbidden.length || links.length ? R('FAIL', 'небезопасно', 0, d) : R('PASS', 'только текстовые узлы', 'нет опасных элементов');
} });
addTest({ suite:'content', group:'integrity', name:'Свои .enc: шифрование и расшифровка по каждому методу', run: async () => {
    const bad = [], sample = 'Тест шифра. Hello, World 123.';
    for (const [m, c] of Object.entries(CIPHERS)) {
        const key = c.key === 'number' ? 7 : c.key === 'word' ? 'ключ' : null;
        const cipher = c.enc(sample, key), back = await captureOutput(() => decryptOwn({ enc:{ method:m }, content:cipher + '\n', own:true }, 'x.enc', ['x.enc', m, ...(key !== null ? [String(key)] : [])]));
        if (!back.includes(c.dec(cipher, key))) bad.push(m + ': расшифровка не совпала');
        if (c.dec(cipher, key) !== sample && ye(c.dec(cipher, key)) !== ye(sample)) bad.push(m + ': кольцо шифра не замкнулось');
    }
    return bad.length ? R('FAIL', bad.length, 0, bad) : R('PASS', cnt(Object.keys(CIPHERS).length, 'метод'));
} });
addTest({ suite:'content', group:'integrity', name:'cipher analyze: правильный класс на шифртекстах', run: async () => {
    const text = 'В тот вечер в архиве было тихо, только лампа над столом мигала в такт чьему-то далёкому дыханию, и дежурный записал в журнал, что ничего необычного не произошло, хотя сам он так не думал.';
    const bad = [], tryOne = async (m, key, want) => {
        state.x.home.children.zz_t = F(CIPHERS[m].enc(text, key));
        const o = await captureOutput(() => cipherAnalyze(['~/zz_t'])); delete state.x.home.children.zz_t;
        if (!o.includes(want)) bad.push(`${m}: ожидалось «${want}»`);
    };
    await tryOne('caesar', 5, 'простую замену');
    await tryOne('atbash', null, 'простую замену');
    await tryOne('vigenere', 'озеро', 'ключом-словом');
    await tryOne('b64', null, '64 символов');
    await tryOne('hex', null, '16 символов');
    return bad.length ? R('FAIL', bad.length, 0, bad) : R('PASS', '5 классов');
} });
addTest({ suite:'content', group:'integrity', name:'Живые журналы: детерминированность и порядок', run() {
    const bad = [], ids = Object.keys(LIVE());
    ids.forEach(id => {
        const L = LIVE()[id]; if (!(L.period >= 5 && L.pool.length >= 8)) bad.push(id + ': мало строк или слишком частый период');
        const k0 = Math.floor(mskToMs(2026, 12, 21, 12) / (L.period * 1000));
        for (let k = k0; k < k0 + 600; k++) { if (liveLine(id, k) !== liveLine(id, k)) bad.push(id + ': нестабильна ' + k); if (k > k0 && liveLine(id, k).slice(11) === liveLine(id, k - 1).slice(11)) { bad.push(id + ': две одинаковые строки подряд на ' + k); break; } }
        if (liveText(id).split('\n').length !== 26) bad.push(id + ': неверная длина снимка');
    });
    return bad.length ? R('FAIL', bad.length, 0, bad) : R('PASS', cnt(ids.length, 'журнал'));
} });
addTest({ suite:'content', group:'locks', name:'Запасы ~ и ~/cases считаются раздельно', run() {
    const was = JSON.stringify(state.x.home), bad = [];
    try {
        state.x.home.children.cases = D({});
        for (let i = 0; i < MAX_CASE_NODES; i++) state.x.home.children.cases.children['f' + i] = F('x');
        const sv = window.printLine; window.printLine = () => ({ style:{} }); let q1; try { q1 = quotaOk(1, 0, HOMEP + '/cases/new'); } finally { window.printLine = sv; }
        if (q1) bad.push('квота ~/cases не ограничивает');
        const q2 = quotaOk(1, 0, HOMEP + '/new');
        if (countHome().nodes > 20) bad.push('домашний счётчик учитывает cases');
        if (!q2) bad.push('обычная квота закрыта из-за cases');
    } finally { state.x.home.children = JSON.parse(was).children; }
    return bad.length ? R('FAIL', bad.length, 0, bad) : R('PASS', 'раздельно');
} });
// ===== оптимизация =====
addTest({ suite:'opt', group:'load', name:'Сборка дерева файлов (buildTree)', run() {
    const t = []; for (let i = 0; i < 3; i++) { const s = performance.now(); buildTree(TERM.fs); Object.values(TERM.nodes).forEach(sp => buildTree(sp)); t.push(performance.now() - s); }
    const m = Math.min(...t);
    return m < 40 ? R('PASS', m.toFixed(1) + ' мс', '< 40 мс') : m < 120 ? R('WARN', m.toFixed(1) + ' мс', '< 40 мс') : R('FAIL', m.toFixed(1) + ' мс', '< 120 мс');
} });
addTest({ suite:'opt', group:'load', name:'Чтение всех файлов (генераторы текста)', run() {
    const s = performance.now(); let n = 0;
    allNodeSpecs().forEach(([, fs]) => walkAllNodes(fs, (p, f) => { if (f.type === 'file') { textOf(f); n++; } }));
    const ms = performance.now() - s;
    return ms < 150 ? R('PASS', `${ms.toFixed(1)} мс (${cnt(n, 'файл')})`, '< 150 мс') : ms < 400 ? R('WARN', ms.toFixed(1) + ' мс', '< 150 мс') : R('FAIL', ms.toFixed(1) + ' мс', '< 400 мс');
} });
addTest({ suite:'opt', group:'load', name:'Сжатие объёма сохранения', run() {
    const vol = JSON.stringify(volObject()), s = performance.now(), p = LZ.pack(vol), t1 = performance.now() - s, s2 = performance.now(), ok = LZ.unpack(p) === vol, t2 = performance.now() - s2;
    const ratio = vol.length ? p.length / vol.length : 0;
    const d = [`${vol.length} → ${p.length} символов (${Math.round(ratio * 100)}%), упаковка ${t1.toFixed(1)} мс, распаковка ${t2.toFixed(1)} мс`];
    return !ok ? R('FAIL', 'потеря данных', 0, d) : t1 + t2 < 50 ? R('PASS', `${(t1 + t2).toFixed(1)} мс`, '< 50 мс', d) : R('WARN', `${(t1 + t2).toFixed(1)} мс`, '< 50 мс', d);
} });
addTest({ suite:'opt', group:'memory', name:'Реальный лимит localStorage (пробная запись)', run() {
    const key = 'scp_term_probe_tmp', used = storeUsage().total; let ok = 0, chunk = 1 << 18, written = 0;
    try {
        let s = 'x'.repeat(chunk);
        for (let i = 0; i < 80; i++) { try { lsSet(key, s); ok = s.length; s += 'x'.repeat(chunk); } catch (e) { break; } }
    } finally { lsDel(key); }
    const total = used + ok;
    const d = [`занято сейчас: ${fmtNum(used)}, пробная запись: ${fmtNum(ok)}, итого около ${fmtNum(total)} символов (условный лимит ${fmtNum(STORE_LIMIT)})`];
    return total >= 4500000 ? R('PASS', fmtNum(total), '≥ 4 500 000', d) : total >= 2500000 ? R('WARN', fmtNum(total), '≥ 4 500 000', d.concat(['Лимит меньше обычного: пороги заполнения считаются от 5 млн, возможны сообщения раньше срока'])) : R('FAIL', fmtNum(total), '≥ 2 500 000', d);
} });
addTest({ suite:'opt', group:'memory', name:'Заполнение хранилища адреса', run() {
    const u = storeUsage();
    const d = [`этот терминал ${fmtNum(u.mine)}, остальные проекты ${fmtNum(u.other)}`];
    return u.fill < 70 ? R('PASS', fmtPct(u.fill), '< 70%', d) : u.fill < 90 ? R('WARN', fmtPct(u.fill), '< 70%', d) : R('FAIL', fmtPct(u.fill), '< 90%', d);
} });
addTest({ suite:'opt', group:'memory', name:'Память страницы (если браузер сообщает)', run() {
    const m = performance && performance.memory;
    if (!m) return skip('браузер не сообщает объём памяти (норма для Firefox и Safari)');
    const mb = m.usedJSHeapSize / 1048576;
    return mb < 80 ? R('PASS', mb.toFixed(1) + ' МБ', '< 80 МБ') : mb < 160 ? R('WARN', mb.toFixed(1) + ' МБ', '< 80 МБ') : R('FAIL', mb.toFixed(1) + ' МБ', '< 160 МБ');
} });
addTest({ suite:'opt', group:'timers', name:'Активные интервалы (утечки таймеров)', run() {
    const n = TIMERS.intervals.size;
    return n <= 3 ? R('PASS', n, '≤ 3') : n <= 8 ? R('WARN', n, '≤ 3', ['Закрытые игры и таймеры должны вызывать clearInterval']) : R('FAIL', n, '≤ 8');
} });
addTest({ suite:'opt', group:'dom', name:'Размер DOM страницы', run() {
    const n = document.getElementsByTagName('*').length;
    return n < 2500 ? R('PASS', n + ' элементов', '< 2500') : n < 6000 ? R('WARN', n + ' элементов', '< 2500', ['Предложите игроку clear']) : R('FAIL', n + ' элементов', '< 6000');
} });
addTest({ suite:'opt', group:'dom', name:'Строк в консоли', run() {
    const n = output.childElementCount - CON.exempt, lim = state.settings.consoleLimit;
    return n < lim ? R('PASS', n, '< ' + lim) : R('WARN', n, '< ' + lim, ['Очистка запрашивается после команды, не посреди вывода']);
} });
addTest({ suite:'opt', group:'frames', name:'Кадры в играх (по данным вашей игры в этой сессии)', run() {
    const f = PERF.frames.slice(); if (f.length < 120) return skip('мало данных: сыграйте несколько секунд в любую игру (games) и повторите проверку');
    const sorted = f.slice().sort((a, b) => a - b), avg = f.reduce((a, b) => a + b, 0) / f.length, p95 = sorted[Math.floor(sorted.length * .95)], fps = 1000 / avg;
    const d = [`кадров ${f.length}, среднее ${avg.toFixed(1)} мс (${fps.toFixed(0)} к/с), 95-й перцентиль ${p95.toFixed(1)} мс`];
    return fps >= 50 && p95 < 34 ? R('PASS', fps.toFixed(0) + ' к/с', '≥ 50 к/с, p95 < 34 мс', d) : fps >= 30 ? R('WARN', fps.toFixed(0) + ' к/с', '≥ 50 к/с', d) : R('FAIL', fps.toFixed(0) + ' к/с', '≥ 30 к/с', d);
} });
addTest({ suite:'opt', group:'gen', name:'Генерация лабиринтов: качество и скорость (по 50 на уровень)', run() {
    const d = [], bad = []; let worst = 0;
    for (let lv = 1; lv <= 5; lv++) {
        let rej = 0, ms = 0, dead = 0, dec = 0, river = 0, unsolved = 0; const N = 50;
        for (let i = 0; i < N; i++) { const t0 = performance.now(), m = genMaze(lv, 'adm' + lv + ':' + i); ms += performance.now() - t0; if (m.attempts > 0) rej++; if (!(m.ref > 0)) unsolved++; dead += m.metrics.dead; dec += m.metrics.decisions; river += m.metrics.river; }
        worst = Math.max(worst, ms / N); d.push(`ур.${lv}: пересборок ${rej}/${N}, тупиков ${(dead / N * 100).toFixed(0)}%, развилок на пути ${(dec / N).toFixed(0)}, «река» ${(river / N).toFixed(2)}, ${(ms / N).toFixed(1)} мс`);
        if (unsolved) bad.push(`ур.${lv}: нерешаемых ${unsolved}`); if (rej / N > .4) bad.push(`ур.${lv}: слишком много пересборок`);
    }
    if (bad.length) return R('FAIL', bad.length + ' проблем', 0, d.concat(bad));
    return worst < 60 ? R('PASS', worst.toFixed(1) + ' мс худший средний', '< 60 мс', d) : worst < 150 ? R('WARN', worst.toFixed(1) + ' мс', '< 60 мс', d) : R('FAIL', worst.toFixed(1) + ' мс', '< 150 мс', d);
} });
addTest({ suite:'opt', group:'gen', name:'Карты chase: из любой клетки не меньше двух путей', run() {
    let bad = 0, ms = 0; const N = 40;
    for (let i = 0; i < N; i++) { const t0 = performance.now(), w = genChaseWorld(14, 9, 'adm' + i); ms += performance.now() - t0; if (w.minDeg < 2) bad++; }
    const d = [`${(ms / N).toFixed(1)} мс на карту`];
    return bad ? R('FAIL', `${bad} из ${N} с тупиками`, 0, d) : R('PASS', `${N} из ${N}`, 'нет тупиков', d);
} });
addTest({ suite:'opt', group:'bots', name:'Змейка: турнир ботов без графики (без застрявших, без перекоса)', run: async () => {
    const wins = [0, 0, 0, 0, 0]; let idle = 0, errs = 0, ticks = 0, ms = 0, matches = 0; const N = 80, det = [];
    const t0 = performance.now();
    for (let m = 0; m < N; m++) { try { const t1 = performance.now(), r = simSnakeMatch({ W:40, H:20, bots:[0, 1, 2, 3, 4], seed:'adm' + m }, 2200); ms += performance.now() - t1; ticks += r.ticks; idle += r.idle; matches++; if (r.winner) wins[r.winner.bot]++; } catch (e) { errs++; det.push(String(e.message)); } if (m % 10 === 9) await new Promise(r2 => setTimeout(r2, 0)); }
    const decisive = wins.reduce((a, b) => a + b, 0) || 1, share = wins.map(w => w / decisive), names = SNAKE_BOTS.map(b => b.name);
    det.unshift('победы: ' + wins.map((w, i) => `${names[i]} ${w} (${Math.round(share[i] * 100)}%)`).join(', '), `в среднем ${Math.round(ticks / matches)} ходов за партию, ${(ms / ticks).toFixed(3)} мс на ход, ${Math.round(performance.now() - t0)} мс всего`);
    const skew = share.some((s, i) => s > .5) || share.some((s, i) => i > 0 && s < .03);
    if (errs) return R('FAIL', errs + ' исключений', 0, det); if (idle / (N * 5) > .03) return R('FAIL', idle + ' застрявших', '< 3%', det);
    return skew ? R('WARN', 'перекос побед', 'каждый тип (кроме блуждающего) 3–50%', det) : R('PASS', 'без застрявших, без перекоса', 'доли 3–50%', det);
} });
addTest({ suite:'opt', group:'bots', name:'Змейка: экспериментальное поле 100×70 и 20 ботов — время хода', run() {
    const sim = new SnakeSim({ W:100, H:70, bots:Array.from({ length:20 }, (_, i) => i % 5), seed:'adm-exp', food:40 }); const t = [];
    for (let i = 0; i < 160; i++) { const s = performance.now(); sim.tick(); t.push(performance.now() - s); }
    t.sort((a, b) => a - b); const avg = t.reduce((a, b) => a + b, 0) / t.length, p95 = t[Math.floor(t.length * .95)];
    const d = [`среднее ${avg.toFixed(2)} мс, p95 ${p95.toFixed(2)} мс, живых змей ${sim.snakes.filter(s => s.alive).length}`];
    return avg < 6 ? R('PASS', avg.toFixed(2) + ' мс/ход', '< 6 мс', d) : avg < 14 ? R('WARN', avg.toFixed(2) + ' мс/ход', '< 6 мс', d.concat(['на слабых устройствах включится автоснижение ботов'])) : R('FAIL', avg.toFixed(2) + ' мс/ход', '< 14 мс', d);
} });
addTest({ suite:'opt', group:'bots', name:'Chase: прогон без графики (охотники не застревают, ведут себя по-разному)', run() {
    const bot = sim => { const W = sim.w.W, p = sim.pl, pi = sim.playerTile(), fld = bfsField(W, sim.w.H, sim.pass, [pi]); let best = null, bd = 1e9; const goal = sim.exitOpen ? [sim.exit] : [...sim.coins.keys()]; for (const g of goal) { const d = fld[g]; if (d >= 0 && d < bd) { bd = d; best = g; } } if (best === null) return null; const f2 = bfsField(W, sim.w.H, sim.pass, [best]), c = []; for (const [dx, dy] of DIRS4) { const nx = p.tx + dx, ny = p.ty + dy, j = ny * W + nx; if (sim.pass(j) && f2[j] >= 0) { let dg = 0; for (const h of sim.hunters) { const dd = Math.abs(h.x - nx) + Math.abs(h.y - ny); if (dd < 4) dg += (4 - dd) * 3; } c.push([f2[j] + dg, dx, dy]); } } c.sort((a, b) => a[0] - b[0]); return c.length ? [c[0][1], c[0][2]] : null; };
    let stuck = 0, tgtN = 0, tgtDiff = 0, runs = 0, caught = 0, won = 0; const t0 = performance.now();
    for (const mode of ['escape', 'collect', 'survival']) for (let n = 1; n <= 3; n++) for (let r = 0; r < 4; r++) {
        const sim = new ChaseSim({ mode, n, seed:'adm' + mode + n + r }); let steps = 0; runs++;
        while (!sim.over && steps < 60 * 150) { sim.step(1 / 60, { want:bot(sim) }); steps++;
            if (steps % 30 === 0) { sim.hunters.forEach(h => { const t = h.x + ',' + h.y; if (h._lt === t && h.state !== 'hold' && h.frozen <= 0) h._still = (h._still || 0) + .5; else h._still = 0; h._lt = t; if (h._still > 8) { stuck++; h._still = 0; } }); if (sim.hunters.length === 3 && sim.hunters.every(h => h.state === 'chase')) { tgtN++; if (new Set(sim.hunters.map(h => h.target)).size === 3) tgtDiff++; } } }
        if (sim.caught) caught++; if (sim.won) won++;
    }
    const d = [`${runs} прогонов за ${Math.round(performance.now() - t0)} мс: побед ${won}, поймано ${caught}`, `разные цели у трёх охотников: ${tgtN ? Math.round(100 * tgtDiff / tgtN) : 0}% времени погони`];
    return stuck ? R('FAIL', stuck + ' застреваний', 0, d) : tgtN && tgtDiff / tgtN < .5 ? R('WARN', 'охотники ведут себя слишком одинаково', '≥ 50% разных целей', d) : R('PASS', 'без застреваний', 0, d);
} });
