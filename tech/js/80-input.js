// ============================================================================
//                          ВВОД, АВТОДОПОЛНЕНИЕ, ЗАПУСК
// ============================================================================
function unknownCommand(cmd) {
    state.wrongCommands++; sfx('error');
    const best = Object.keys(COMMANDS).map(k => [k, levenshtein(cmd, k)]).sort((a, b) => a[1] - b[1])[0];
    print(best && best[1] < 3 ? `Команда «${cmd}» не найдена. Возможно, вы имели в виду «${best[0]}»?` : `Команда «${cmd}» не найдена. Введите «help».`, 'error');
    saveState();
}
async function processCommand(raw) {
    raw = raw.trim();
    const isAdmin = /^admin(\s|$)/i.test(raw);
    printLine(promptText() + (isAdmin ? 'admin ••••••••' : raw), 'input');    // пароль admin не повторяется эхом
    if (!raw) return;
    if (state.game) {
        if (state.game.onInput) { try { await state.game.onInput(raw); } catch (e) { print('Ошибка игры: ' + e.message, 'error'); endGame(); } }
        return;
    }
    if (isAdmin) {                                                              // не попадает ни в историю, ни в счётчики
        const t = tokenize(raw); let ok = false;
        const before = output.childElementCount;
        try { ok = await adminTry(t); } catch (e) { ok = false; }
        if (!ok) unknownCommand('admin'); else CON.exempt += output.childElementCount - before;
        return;
    }
    // повтор из истории
    if (raw === '!!' || /^!\d+$/.test(raw)) {
        const idx = raw === '!!' ? state.history.length - 1 : parseInt(raw.slice(1)) - 1, h = state.history[idx];
        if (!h) return err('В истории нет такой команды.');
        print('→ ' + h, 'dim'); raw = h;
    }
    if (state.history[state.history.length - 1] !== raw) state.history.push(raw);
    if (state.history.length > 200) state.history.shift();
    state.historyIndex = state.history.length;

    let tokens = tokenize(raw);
    const first = tokens[0].toLowerCase();
    if (ALIASES[first]) { raw = ALIASES[first] + raw.slice(tokens[0].length); tokens = tokenize(raw); }
    const cmd = tokens[0].toLowerCase(), args = tokens.slice(1), c = Object.hasOwn(COMMANDS, cmd) ? COMMANDS[cmd] : null;
    if (!c) return unknownCommand(cmd);
    if (args.includes('-h') && cmd !== 'help' && !c.secret) { state.commands++; state.uniqueCommands.add(cmd); state.commandCounts[cmd] = (state.commandCounts[cmd] || 0) + 1; printCmdHelp(cmd); saveState(); checkAchievements(); return; }
    const miss = reqMissing(reqFor(cmd, args));
    if (miss) { sfx('error'); print(miss, 'error'); saveState(); return; }
    state.commands++; state.uniqueCommands.add(cmd); state.commandCounts[cmd] = (state.commandCounts[cmd] || 0) + 1;
    busy = true; skipType = false;
    try { await c.fn(args, raw); }
    catch (e) { print('Сбой команды: ' + e.message, 'error'); }
    finally { busy = false; skipType = false; }
    if (!state.game) updatePrompt();
    saveState(); checkAchievements();
    if (!state.game) { checkConsoleLimit(); checkStorageFill(); }
}

// ---------- автодополнение ----------
const SUBS = {
    scp:SCP_SUBS.map(s => s[0]),
    ach:['1','2','hidden'], storage:['free','clean'], settings:SETTING_DEFS.map(d => d.id).concat(['reset']), changelog:['p1','p2','p3'], map:['save'], theme:['list','random',...THEMES.map(t => t.id)], hack:['1','2','3'], maze:['1','2','3'],
    guess:['id','class','risk','mix','streak'], cipher:['list','analyze',...Object.keys(CIPHERS)], class:['list','risk',...SCP_CLASSES.map(c => c.id)],
    org:['list','tree'], history:['search','clear'], reset:['confirm','all'], sound:['on','off'], open:Object.keys(PAGE_MAP),
    budget:['arion','sentinel','atlas','solaris'], mail:['read'], journal:['all','show','add','del','find'], profile:['png','pin','unpin'], encrypt:Object.keys(CIPHERS),
    arion:['list','phase','task','deps','risks','overdue','eta','timeline','search','budget','fleet'],
    sentinel:['list','phase','task','deps','risks','overdue','eta','timeline','search','budget'],
    atlas:['list','phase','task','deps','risks','overdue','eta','timeline','search','budget'],
    solaris:['list','phase','task','deps','risks','overdue','eta','timeline','search','budget']
};
const PATH_CMDS = ['ls','cd','cat','tree','stat','decrypt','mkdir','touch','rm','cp','mv','find','grep','diff','tail','encrypt'];
function completeList(prefix, options) {
    const m = options.filter(o => o.toLowerCase().startsWith(prefix.toLowerCase()));
    if (m.length === 1) return { done:m[0] };
    if (m.length > 1) { let p = m[0]; for (const o of m) while (!o.toLowerCase().startsWith(p.toLowerCase())) p = p.slice(0, -1); return { common:p, list:m }; }
    return null;
}
function tabComplete() {
    const v = input.value, parts = v.split(/\s+/), last = parts[parts.length - 1], head = v.slice(0, v.length - last.length);
    let opts;
    if (parts.length === 1) opts = [...Object.keys(COMMANDS), ...Object.keys(ALIASES)];
    else {
        const c = parts[0].toLowerCase();
        if (c === 'help') opts = parts[1] === '-c' ? Object.keys(COMMANDS).filter(k => !COMMANDS[k].secret) : ['-c', '-a', '-s', '-n', ...HELP_SECTIONS.map(s => String(s.n)), ...HELP_SECTIONS.map(s => s.id)];
        else if (c === 'storage' && parts[1] === 'clean') opts = STORAGE_CATS.map(x => x.id);
        else if (c === 'connect' || c === 'ping') opts = visibleNodes().map(n => n.toLowerCase());
        else if (c === 'decrypt' && parts.length >= 3) opts = Object.keys(CIPHERS);
        else if (PATH_CMDS.includes(c) || (c === 'echo' && /(>|>>)\s*\S*$/.test(v))) {
            const i = last.lastIndexOf('/'), dirPart = i >= 0 ? last.slice(0, i + 1) : '', namePart = last.slice(i + 1);
            const r = resolvePath(abspath(dirPart || '.'));
            if (!r || r.node.type !== 'dir' || r.need > state.x.level) return;
            const all = namePart.startsWith('.');
            opts = entriesOf(r.node).filter(([k]) => all || !k.startsWith('.')).map(([k, n]) => dirPart + k + (n.type === 'dir' ? '/' : ''));
            const res = completeList(last, opts);
            if (!res) return;
            if (res.done) input.value = head + res.done; else { input.value = head + res.common; print(res.list.map(x => x.slice(dirPart.length)).join('  '), 'dim'); }
            return;
        } else if (SUBS[c]) opts = SUBS[c];
        else return;
    }
    if (!opts) return;
    const res = completeList(last, opts);
    if (!res) return;
    if (res.done) input.value = head + res.done + (parts.length === 1 ? ' ' : '');
    else { input.value = head + res.common; print(res.list.join('  '), 'dim'); }
}

