// ============================================================================
//  ФАЙЛОВЫЕ КОМАНДЫ
// ============================================================================
def('pwd', { d:'текущий путь', u:'pwd', fn() { print(state.node + ':' + (state.cwd === '/' ? '/' : state.cwd)); } });
def('cd', { d:'перейти в папку (без аргумента — в корень /)', u:'cd [путь]', ex:['cd docs','cd ..','cd ~','cd /classified'], fn(args) {
    const abs = abspath(args[0] || '/');
    const r = resolvePath(abs);
    if (!r) return err('Нет такой папки: ' + (args[0] || '~'));
    if (r.node.type !== 'dir') return err('Это не папка.');
    if (denyLock(r)) return;
    state.cwd = abs === HOMEP ? HOMEP : abs;
}});
def('ls', { d:'список файлов', u:'ls [-a] [-l] [путь]', ex:['ls','ls -a','ls -l classified','ls -al ~'], fn(args) {
    let all = false, long = false; const pos = [];
    args.forEach(a => { if (/^-[a-z]+$/i.test(a)) { if (a.includes('a')) all = true; if (a.includes('l')) long = true; } else pos.push(a); });
    const abs = abspath(pos[0] || '.');
    const r = resolvePath(abs);
    if (!r) return err('Нет такого пути: ' + (pos[0] || '.'));
    if (denyLock(r)) return;
    if (r.node.type === 'file') { print(abs.split('/').pop(), fsClass('x', r.node)); return; }
    let list = entriesOf(r.node).filter(([n]) => all || !n.startsWith('.'));
    list.sort((a, b) => (a[1].type === b[1].type ? a[0].localeCompare(b[0]) : a[1].type === 'dir' ? -1 : 1));
    if (long) {
        if (!list.length) return print('(пусто)', 'dim');
        list.forEach(([n, c]) => {
            const need = Math.max(r.need, c.lvl || 0);
            const kind = c.type === 'dir' ? 'd' : c.enc ? 'e' : n.endsWith('.secret') ? 's' : '-';
            const sz = c.type === 'dir' ? Object.keys(c.children).length + ' эл.' : fmtSize(sizeOf(c));
            print(`${kind}  G${need}  ${lpad(sz, 9)}  ${n}${c.type === 'dir' ? '/' : ''}${need > state.x.level ? '  [закрыто]' : ''}`, fsClass(n, c));
        });
        print('d папка · e шифр (.enc) · s секрет (.secret) · G — требуемая ступень', 'dim');
        bump('lsl');
    } else {
        if (!list.length) return print('(пусто)', 'dim');
        list.forEach(([n, c]) => print(n + (c.type === 'dir' ? '/' : '') + lockTag(c, r.need), fsClass(n, c)));
    }
}});
COMMANDS.dir = { d:'синоним ls', u:'dir [путь]', get fn() { return COMMANDS.ls.fn; } };
const KNOWN_EXT = /\.(txt|secret|log|md|enc)$/i;
def('cat', { d:'показать файл', u:'cat [-r] <файл> [файл…]', ex:['cat readme.txt','cat docs/guest_guide.txt','cat classified/file_226.enc','cat -r ~/profile.md  (исходный текст .md)'],
  more:'  Файлы .md показываются оформленными: заголовки, таблицы, врезки, полоски. -r — исходный текст без оформления.', fn(args) {
    const raw = args.includes('-r'); args = args.filter(x => x !== '-r');
    if (!args.length) return err('Формат: cat [-r] <файл>');
    const queue = args.slice();
    const next = () => {
        while (queue.length) {
            const a = queue.shift();
            if (needAsk(a)) return askOpen(a, next);
            catOne(a, raw);
        }
    };
    next();
}});
function needAsk(a) {
    const abs = abspath(a), r = resolvePath(abs);
    return !!r && r.node.type === 'file' && !r.node.enc && r.need <= state.x.level && inHome(abs) && !KNOWN_EXT.test(abs.split('/').pop());
}
function askOpen(a, done) {
    const abs = abspath(a), base = abs.split('/').pop();
    print(`«${base}»: неизвестный формат (или его нет).`, 'warn');
    print(`  Y — открыть как есть · R — переименовать в ${base}.txt и открыть · N — отмена`, 'dim');
    startGame({ name:'cat-ask', prompt:'[Y/R/N]> ', onInput(t) {
        const k = t.trim().toLowerCase();   // русская раскладка: н / к / т
        if (['y', 'н'].includes(k)) { endGame(); catOne(a); done(); }
        else if (['r', 'к'].includes(k)) {
            const { dir, name } = splitPath(abs), nn = name + '.txt', pr = resolvePath(dir);
            if (!validName(nn) || pr.node.children[nn]) { endGame(); err('Нельзя переименовать: имя занято или слишком длинное.'); return done(); }
            pr.node.children[nn] = pr.node.children[name]; delete pr.node.children[name]; saveState();
            endGame(`Переименовано: ${name} → ${nn}`);
            catOne(dir + '/' + nn); done();
        }
        else if (['n', 'т'].includes(k)) { endGame('Отменено.'); done(); }
        else print('Введите Y, R или N.', 'dim');
    }});
}
function catOne(a, raw) {
    const abs = abspath(a), r = resolvePath(abs);
    if (!r) return err('Файл не найден: ' + a);
    if (r.node.type === 'dir') return err(a + ' — это папка. Используйте ls.');
    if (denyLock(r)) return;
    const n = r.node;
    let text = textOf(n);
    const base = abs.split('/').pop();
    if (n.enc) {
       print('[ЗАШИФРОВАНО]', 'warn');
       print('────────────────────────────────────────', 'dim');
       print(text, 'error');
       print('────────────────────────────────────────', 'dim');
       print(`Расшифровать: decrypt ${base} <метод> [ключ]`, 'dim');
    } else {
        if (base === 'night_watch.log' && isNight()) text += '\n' + NIGHT_LOG_EXTRA.join('\n');
        if (/\.md$/i.test(base) && !raw) renderMarkdown(text, { dir:splitPath(abs).dir });
        else print(text, base.endsWith('.secret') ? 'success' : '');
    }
    if (!inHome(abs) && !state.filesRead.has(fileKey(abs))) dailyHook('read', 1);
    if (!inHome(abs)) state.filesRead.add(fileKey(abs));
    if (!inHome(abs)) journalAdd({ t:'file', ref:fileKey(abs), text:'Прочитан файл ' + state.node + ':' + abs });
    if (n.riddle) journalAdd({ t:'riddle', ref:fileKey(abs), text:n.riddle });
    if (base === '.dawn.secret') bump('dawn');
    if (state.node === 'LETHE-00' && base === 'last_letter.txt') bump('lethe');
    saveState();
}
def('tree', { d:'дерево папок', u:'tree [-a] [путь]', ex:['tree','tree -a classified'], fn(args) {
    const all = args.includes('-a'), pos = args.filter(a => a !== '-a');
    const abs = abspath(pos[0] || '.'), r = resolvePath(abs);
    if (!r || r.node.type !== 'dir') return err('Нет такой папки.');
    if (denyLock(r)) return;
    let n = 0; print(abs === '/' ? '/' : abs.replace(HOMEP, '~'), 'warn');
    (function walk(d, pre, need) {
        const list = entriesOf(d).filter(([k]) => all || !k.startsWith('.')).sort((a, b) => (a[1].type === b[1].type ? a[0].localeCompare(b[0]) : a[1].type === 'dir' ? -1 : 1));
        list.forEach(([k, c], i) => {
            if (n++ > 220) return;
            const last = i === list.length - 1, nd = Math.max(need, c.lvl || 0), locked = nd > state.x.level;
            print(`${pre}${last ? '└── ' : '├── '}${k}${c.type === 'dir' ? '/' : ''}${locked ? ` [G${nd}]` : ''}`, fsClass(k, c));
            if (c.type === 'dir' && !locked) walk(c, pre + (last ? '    ' : '│   '), nd);
        });
    })(r.node, '', r.need);
    if (n > 220) print('… (вывод обрезан)', 'dim');
}});
def('find', { d:'поиск файлов по имени (и по тексту: -c)', u:'find <текст> [-c]', ex:['find report','find шум -c'], fn(args) {
    const content = args.includes('-c'), q = args.filter(a => a !== '-c').join(' ').toLowerCase();
    if (!q) return err('Формат: find <текст> [-c]');
    const res = []; let seen = 0;
    (function walk(d, path, need) {
        for (const [k, c] of entriesOf(d)) {
            const p = path === '/' ? '/' + k : path + '/' + k, nd = Math.max(need, c.lvl || 0);
            if (nd > state.x.level) { if (k.toLowerCase().includes(q)) res.push(`${p}  [G${nd}]`); continue; }
            if (c.type === 'dir') { walk(c, p, nd); if (k.toLowerCase().includes(q)) res.push(p + '/'); }
            else if (k.toLowerCase().includes(q)) res.push(p);
            else if (content && !c.enc && textOf(c).toLowerCase().includes(q)) res.push(p + '  (в тексте)');
        }
    })(fsRoot(), '/', 0);
    if (!res.length) return print('Ничего не найдено.', 'dim');
    res.slice(0, 60).forEach(x => print('  ' + x.replace(HOMEP, '~')));
    print(`Найдено: ${res.length}`, 'dim');
}});
def('stat', { d:'сведения о файле', u:'stat <путь>', fn(args) {
    if (!args[0]) return err('Формат: stat <путь>');
    const abs = abspath(args[0]), r = resolvePath(abs);
    if (!r) return err('Не найдено.');
    const n = r.node;
    print(`Путь:      ${state.node}:${abs.replace(HOMEP, '~')}`);
    print(`Тип:       ${n.type === 'dir' ? 'папка' : n.enc ? 'зашифрованный файл' : abs.endsWith('.secret') ? 'секретный файл' : 'файл'}`);
    print(`Размер:    ${n.type === 'dir' ? Object.keys(n.children).length + ' элементов' : fmtSize(sizeOf(n))}`);
    print(`Ступень:   G${Math.max(r.need, 0)}`);
    if (n.enc) { print(`Расшифрован: ${state.x.decrypted.includes(abs.split('/').pop()) ? 'да' : 'нет'}`); }
    print(`Запись:    ${inHome(abs) ? 'разрешена' : 'только чтение'}`, 'dim');
}});

def('mkdir', { d:'создать папку (только в ~)', u:'mkdir [-p] <папка>…', ex:['mkdir заметки','mkdir -p проект/черновики'], fn(args) {
    const p = args.includes('-p'), list = args.filter(a => a !== '-p');
    if (!list.length) return err('Формат: mkdir <папка>');
    for (const a of list) {
        const abs = abspath(a);
        if (!needWritable(abs)) return;
        if (resolvePath(abs)) { if (!p) err('Уже существует: ' + a); continue; }
        const parts = abs.slice(HOMEP.length).split('/').filter(Boolean);
        let cur = state.x.home, made = 0;
        for (let i = 0; i < parts.length; i++) {
            const nm = parts[i];
            if (!validName(nm)) return err('Недопустимое имя: ' + nm);
            if (!cur.children[nm]) {
                if (i < parts.length - 1 && !p) return err('Родительской папки нет (используйте -p): ' + a);
                if (!quotaOk(1, 0, abs)) return;
                cur.children[nm] = D({}); made++; bump('mkdir');
            } else if (cur.children[nm].type !== 'dir') return err(nm + ' — файл, а не папка.');
            cur = cur.children[nm];
        }
        if (made) print('Создана папка: ' + abs.replace(HOMEP, '~'), 'dim');
    }
    sfx('tick'); saveState();
}});
def('touch', { d:'создать пустой файл (только в ~)', u:'touch <файл>…', ex:['touch заметка.txt'], fn(args) {
    if (!args.length) return err('Формат: touch <файл>');
    for (const a of args) {
        const abs = abspath(a);
        if (!needWritable(abs)) return;
        const { name, r: pr } = parentOf(abs);
        if (!validName(name)) return err('Недопустимое имя.');
        if (!pr || pr.node.type !== 'dir') return err('Папка не существует.');
        if (pr.node.children[name]) continue;
        if (!quotaOk(1, 0, abs)) return;
        pr.node.children[name] = F(''); bump('created'); print('Создан: ' + abs.replace(HOMEP, '~'), 'dim');
    }
    sfx('tick'); saveState();
}});
def('rm', { d:'удалить файл или папку (только в ~)', u:'rm [-r] <путь>…', ex:['rm старое.txt','rm -r заметки'], fn(args) {
    const rec = args.some(a => a === '-r' || a === '-rf'), list = args.filter(a => !a.startsWith('-'));
    if (!list.length) return err('Формат: rm [-r] <путь>');
    for (const a of list) {
        const abs = abspath(a);
        if (!needWritable(abs)) return;
        if (abs === HOMEP) return err('Домашнюю папку удалить нельзя.');
        const r = resolvePath(abs);
        if (!r) { err('Не найдено: ' + a); continue; }
        if (r.node.type === 'dir' && !rec && Object.keys(r.node.children).length) { err(a + ' — непустая папка. Нужен rm -r.'); continue; }
        const { name, r: pr } = parentOf(abs);
        delete pr.node.children[name]; bump('rm'); print('Удалено: ' + abs.replace(HOMEP, '~'), 'dim');
        if (state.cwd === abs || state.cwd.startsWith(abs + '/')) state.cwd = HOMEP;
    }
    sfx('tick'); saveState();
}});
def('cp', { d:'копировать (источник — где угодно, назначение — в ~)', u:'cp [-r] <откуда> <куда>', ex:['cp readme.txt ~/копия.txt','cp -r docs ~/docs_копия'], fn(args) {
    const rec = args.includes('-r'), list = args.filter(a => a !== '-r');
    if (list.length !== 2) return err('Формат: cp [-r] <откуда> <куда>');
    const sa = abspath(list[0]), sr = resolvePath(sa);
    if (!sr) return err('Источник не найден: ' + list[0]);
    if (denyLock(sr)) return;
    if (sr.node.type === 'dir' && !rec) return err('Это папка. Нужен cp -r.');
    let da = abspath(list[1]);
    if (!needWritable(da)) return;
    const dr = resolvePath(da);
    if (dr && dr.node.type === 'dir') da = da + '/' + sa.split('/').pop();
    if (resolvePath(da)) return err('Назначение уже существует.');
    const { name, r: pr } = parentOf(da);
    if (!validName(name) || !pr || pr.node.type !== 'dir') return err('Папка назначения не существует.');
    if (da === sa || da.startsWith(sa + '/')) return err('Нельзя копировать папку в саму себя.');
    const copy = cloneNode(sr.node);
    const chars = (function c(n) { return n.type === 'dir' ? Object.values(n.children).reduce((s, x) => s + c(x), 0) : textOf(n).length; })(copy);
    if (!quotaOk(countTree(copy), chars, da)) return;
    pr.node.children[name] = copy; bump('cp'); sfx('tick');
    print(`Скопировано: ${sa.replace(HOMEP, '~')} → ${da.replace(HOMEP, '~')}`, 'dim'); saveState();
}});
def('mv', { d:'переместить/переименовать (внутри ~)', u:'mv <откуда> <куда>', ex:['mv a.txt b.txt','mv a.txt заметки/'], fn(args) {
    if (args.length !== 2) return err('Формат: mv <откуда> <куда>');
    const sa = abspath(args[0]), da0 = abspath(args[1]);
    if (!inHome(sa)) return err('Перемещать можно только файлы из ~. Для чужих файлов используйте cp.');
    if (!needWritable(da0)) return;
    if (sa === HOMEP) return err('Домашнюю папку переместить нельзя.');
    const sr = resolvePath(sa);
    if (!sr) return err('Источник не найден.');
    let da = da0; const dr = resolvePath(da);
    if (dr && dr.node.type === 'dir') da = da + '/' + sa.split('/').pop();
    if (resolvePath(da) && da !== sa) return err('Назначение уже существует.');
    if (da === sa) return;
    if (da.startsWith(sa + '/')) return err('Нельзя переместить папку в саму себя.');
    const { name, r: pr } = parentOf(da);
    if (!validName(name) || !pr || pr.node.type !== 'dir') return err('Папка назначения не существует.');
    const { name: on, r: opr } = parentOf(sa);
    pr.node.children[name] = sr.node; delete opr.node.children[on];
    if (state.cwd === sa || state.cwd.startsWith(sa + '/')) state.cwd = HOMEP;
    bump('mv'); sfx('tick'); print(`Перемещено: ${sa.replace(HOMEP, '~')} → ${da.replace(HOMEP, '~')}`, 'dim'); saveState();
}});

