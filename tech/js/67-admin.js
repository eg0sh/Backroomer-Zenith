// ============================================================================
//                          СКРЫТАЯ КОМАНДА admin
//  Не входит в COMMANDS: перехватывается в processCommand до поиска команды.
//  Любая ошибка (синтаксис, пароль, аргументы) = точно такой же ответ, как у неизвестной команды.
//  Пароль хранится только хешем (ADMIN_HASH в 10-config.js). Не попадает в историю и не повторяется эхом.
//  admin time 'дд.мм.гггг ч.м' <пароль>   — машина времени (время по МСК)
//  admin time off <пароль>                 — вернуть реальное время
//  admin test <пароль>                     — проверка содержания
//  admin test_opt <пароль>                 — проверка оптимизации
// ============================================================================
const adminHash = pw => hashStr('admin|' + pw);
const ADMIN = { running:false };

// Возвращает true, если команда выполнена. false — вызывающий отвечает как на неизвестную команду.
async function adminTry(tokens) {
    if (ADMIN.running) return false;
    const sub = String(tokens[1] || '').toLowerCase();
    if (sub === 'time') {
        let t = tokens.slice(2), pw;
        if (t[0] && /^off$/i.test(t[0])) { pw = t[1]; if (adminHash(String(pw)) !== ADMIN_HASH) return false; return adminTimeOff(); }
        let dt = t[0] || '', tm = '';
        if (/^\d{1,2}\.\d{1,2}\.\d{4}$/.test(dt) && /^\d{1,2}\.\d{1,2}$/.test(t[1] || '')) { tm = t[1]; pw = t[2]; }   // без кавычек
        else { const m = dt.match(/^(\d{1,2}\.\d{1,2}\.\d{4})\s+(\d{1,2}\.\d{1,2})$/); if (!m) return false; dt = m[1]; tm = m[2]; pw = t[1]; }
        if (pw === undefined || adminHash(String(pw)) !== ADMIN_HASH) return false;
        const a = dt.split('.').map(Number), b = tm.split('.').map(Number);
        const [d, mo, y] = a, [h, mi] = b;
        if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59 || y < 2000 || y > 2100) return false;
        const chk = new Date(Date.UTC(y, mo - 1, d)); if (chk.getUTCMonth() !== mo - 1 || chk.getUTCDate() !== d) return false;
        return adminTimeSet(y, mo, d, h, mi);
    }
    if (sub === 'test' || sub === 'test_opt') {
        if (tokens.length !== 3 || adminHash(String(tokens[2])) !== ADMIN_HASH) return false;
        await adminSuite(sub === 'test' ? 'content' : 'opt');
        return true;
    }
    return false;
}
function adminTimeSet(y, mo, d, h, mi) {
    if (!TIME.machine) saveNow();                           // настоящие данные уходят под настоящие ключи
    setMachineTime(y, mo, d, h, mi);
    saveNow();                                              // дальше — только под ключи scp_term_tm_*
    applyTheme(state.theme);
    print('Машина времени включена. Сохранения пишутся в отдельный ключ; после перезагрузки страницы время вернётся к реальному.', 'warn');
    print('  ' + fmtMsk(), 'success'); print('  ' + fmtLocal(), 'dim');
    return true;
}
function adminTimeOff() {
    if (!TIME.machine) { print('Машина времени не включена.', 'dim'); return true; }
    print('Машина времени выключается. Перезагрузка...', 'warn');
    saveNow(); clearMachineTime(); setTimeout(() => location.reload(), 500);
    return true;
}

// ---------- набор проверок ----------
const TESTS = [];
// addTest({ suite:'content'|'opt', group, name, weight?, critical?, run: async ctx => ({ status, value, threshold, details }) })
const addTest = t => { TESTS.push(t); };
const GROUP_WEIGHTS = {
    content:{ chain:25, leaks:20, integrity:20, calendar:20, locks:15 },
    opt:{ frames:25, load:15, memory:15, timers:15, gen:10, dom:10, bots:10 }
};
const GROUP_TITLES = { chain:'Цепочка паролей и ключей', leaks:'Утечки скрытого и закрытого', integrity:'Целостность данных', calendar:'Календарь и время', locks:'Блокировки и порядок паролей',
    frames:'Кадры в играх', load:'Загрузка и сборка', memory:'Память и localStorage', timers:'Утечки таймеров', gen:'Генерация', dom:'Размер DOM и вывода', bots:'Симуляция ботов' };

// Перехват вывода: команды печатаются в буфер, настоящий экран не трогаем.
async function captureOutput(fn) {
    const saved = window.printLine, buf = [];
    window.printLine = (text = '', cls = '') => { buf.push(String(text)); return { style:{}, className:'' }; };
    try { await fn(); } finally { window.printLine = saved; }
    return buf.join('\n');
}
// Песочница: состояние восстанавливается, запись в хранилище отключена.
async function sandbox(fn) {
    const homeRef = state.x.home, homeCopy = JSON.stringify(homeRef), snap = JSON.parse(JSON.stringify(coreObject()));
    const journalCopy = JSON.stringify(state.x.journal), hist = state.history.slice(), game = state.game, cwd = state.cwd, node = state.node;
    const s = { cm:state.commands, un:new Set(state.uniqueCommands), cc:Object.assign({}, state.commandCounts), wc:state.wrongCommands };
    STORE.frozen = true;
    try { return await fn(); }
    finally {
        applySaved(snap); state.x.home = homeRef; homeRef.children = JSON.parse(homeCopy).children;
        state.x.journal = JSON.parse(journalCopy); state.history = hist; state.game = game; state.cwd = cwd; state.node = node; state.historyIndex = hist.length;
        state.commands = s.cm; state.uniqueCommands = s.un; state.commandCounts = s.cc; state.wrongCommands = s.wc;
        STORE.frozen = false;
    }
}
const PERF = { frames:[], tests:{} };
async function adminSuite(kind) {
    ADMIN.running = true;
    const wasBusy = busy; busy = true;
    const p = (t, c = '') => { const el = printLine(t, c); return el; };
    const exemptFrom = output.childElementCount;
    const tests = TESTS.filter(t => t.suite === kind), res = [], t0 = performance.now();
    const title = kind === 'content' ? 'ПРОВЕРКА СОДЕРЖАНИЯ' : 'ПРОВЕРКА ОПТИМИЗАЦИИ';
    try {
        p(`════════ ADMIN ${title} ════════`, 'head');
        p(`Терминал ${CONFIG.version} · BIOS ${CONFIG.bios} · данные ${DATA.meta.dataVersion || '—'} (ожидается ${CONFIG.dataVersion}) · версия сохранения ${SAVE_VERSION}`);
        p(`Браузер: ${navigator.userAgent}`, 'dim');
        p(`Окно: ${innerWidth}×${innerHeight} · пиксельное соотношение ${devicePixelRatio} · касание: ${('ontouchstart' in window) ? 'да' : 'нет'}`, 'dim');
        p(`Время: ${fmtMsk()} · ${fmtLocal()}${TIME.machine ? ' · МАШИНА ВРЕМЕНИ ВКЛЮЧЕНА' : ''}`, 'dim');
        p(`Проверок в этом выпуске: ${tests.length}. Работа идёт на копии состояния, настоящее сохранение не затрагивается.`, 'dim');
        p('');
        const ctx = { kind };
        for (const t of tests) {
            const t1 = performance.now(); let r;
            try { r = await sandbox(() => t.run(ctx)); } catch (e) { r = { status:'FAIL', value:'исключение', details:[String(e && e.stack || e).split('\n').slice(0, 3).join(' | ')] }; }
            const ms = performance.now() - t1;
            res.push(Object.assign({ t, ms }, r));
            const tag = r.status === 'PASS' ? '[PASS]' : r.status === 'WARN' ? '[WARN]' : r.status === 'SKIP' ? '[SKIP]' : '[FAIL]';
            p(`${tag} ${GROUP_TITLES[t.group]} · ${t.name}${t.critical ? ' (критичная)' : ''}`, r.status === 'PASS' ? 'success' : r.status === 'WARN' ? 'warn' : r.status === 'SKIP' ? 'dim' : 'error');
            if (r.value !== undefined) p(`        измерено: ${r.value}${r.threshold !== undefined ? ' · порог: ' + r.threshold : ''} · ${ms.toFixed(1)} мс`, 'dim');
            (r.details || []).slice(0, 12).forEach(l => p('        ' + l, 'dim'));
            if ((r.details || []).length > 12) p(`        …ещё ${(r.details.length - 12)}`, 'dim');
            await new Promise(r2 => setTimeout(r2, 0));
        }
        // оценка: PASS = 1, WARN = 0,5, FAIL = 0; вес группы делится между выполненными проверками группы
        const done = res.filter(r => r.status !== 'SKIP'), W = GROUP_WEIGHTS[kind], byG = {};
        done.forEach(r => { (byG[r.t.group] = byG[r.t.group] || []).push(r); });
        let num = 0, den = 0; const loss = [];
        Object.keys(byG).forEach(g => {
            const w = (W[g] || 10) / byG[g].length;
            byG[g].forEach(r => { const k = r.status === 'PASS' ? 1 : r.status === 'WARN' ? .5 : 0; num += w * k; den += w; if (k < 1) loss.push({ r, lost: w * (1 - k) }); });
        });
        let score = den ? 100 * num / den : 0;
        const crit = done.filter(r => r.t.critical && r.status === 'FAIL');
        if (crit.length && score > 60) score = 60;
        const sc = Math.round(score * 10) / 10;
        p('');
        p('──────── ИТОГ ────────', 'head');
        const cnt3 = s => done.filter(r => r.status === s).length;
        p(`Выполнено: ${done.length} · PASS ${cnt3('PASS')} · WARN ${cnt3('WARN')} · FAIL ${cnt3('FAIL')} · пропущено ${res.length - done.length}`);
        if (crit.length) p(`Критичные провалы (оценка ограничена 60): ${crit.map(r => r.t.name).join('; ')}`, 'error');
        p(`Самые медленные: ${res.slice().sort((a, b) => b.ms - a.ms).slice(0, 3).map(r => r.t.name + ' ' + r.ms.toFixed(0) + ' мс').join(' · ') || '—'}`, 'dim');
        const rec = loss.sort((a, b) => b.lost - a.lost).slice(0, 5);
        if (rec.length) { p('Потери оценки:', 'warn'); rec.forEach(x => p(`  −${x.lost.toFixed(1)}  ${GROUP_TITLES[x.r.t.group]} · ${x.r.t.name} (${x.r.status})${x.r.details && x.r.details[0] ? ' — ' + x.r.details[0] : ''}`, 'dim')); }
        else p('Потерь нет.', 'success');
        const json = JSON.stringify({ kind, score:sc, terminal:CONFIG.version, data:DATA.meta.dataVersion || null, msk:fmtMsk(), results:res.map(r => ({ group:r.t.group, name:r.t.name, status:r.status, value:r.value === undefined ? null : String(r.value), ms:Math.round(r.ms) })) });
        p('JSON (для копирования):', 'dim'); p(json, 'dim');
        p(`ОЦЕНКА: ${String(sc).replace('.', ',')}/100  ${sc >= 90 ? '(зелёная)' : sc >= 70 ? '(жёлтая)' : '(красная)'}`, sc >= 90 ? 'success' : sc >= 70 ? 'warn' : 'error');
        p(`Время прогона: ${((performance.now() - t0) / 1000).toFixed(2)} с`, 'dim');
    } finally {
        CON.exempt += output.childElementCount - exemptFrom;   // отчёты admin не подпадают под лимит вывода
        busy = wasBusy; ADMIN.running = false;
    }
}
