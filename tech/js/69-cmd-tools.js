// ============================================================================
//                    ИНСТРУМЕНТЫ: grep, diff, tail, encrypt, cipher analyze
//  Конвейеров | в Фазе 3 нет. Все команды уважают ступени допуска и ночные файлы.
// ============================================================================
Object.assign(WORDS, { 'совпадение':['совпадение','совпадения','совпадений'], 'различие':['различие','различия','различий'] });
const shortPath = abs => abs.startsWith(HOMEP) ? '~' + abs.slice(HOMEP.length) : abs;

// Открыть файл на чтение: возвращает { abs, node, text } или null (сообщение об ошибке уже выведено)
function readableFile(arg, quiet) {
    const abs = abspath(arg), r = resolvePath(abs);
    if (!r) { if (!quiet) err('Файл не найден: ' + arg); return null; }
    if (r.node.type === 'dir') { if (!quiet) err(arg + ' — это папка.'); return null; }
    if (r.need > state.x.level) { if (!quiet) denyLock(r); return null; }
    return { abs, node:r.node, text:textOf(r.node), r };
}

// ---------- grep ----------
def('grep', { d:'найти текст в файлах', u:'grep [-i] [-n] [-r] <текст> [файл|папка…]',
    ex:['grep шум docs/guest_guide.txt','grep -in ночь logs','grep -r лампа .','grep -rin "узел" ~'],
    more:'  -i без учёта регистра (и ё=е) · -n номера строк · -r по папкам. Ищется простой текст, не шаблон. Без файла с -r ищет в текущей папке.',
    fn(args) {
        let fl = '', stop = false; const rest0 = [];
        for (const a of args) { if (!stop && a === '--') { stop = true; continue; } if (!stop && /^-[a-z]+$/i.test(a)) fl += a.slice(1).toLowerCase(); else rest0.push(a); }
        args = rest0;
        if (/[^inr]/.test(fl)) return err('Флаги: -i -n -r (например grep -in слово файл).');
        const pat = args.shift(), ci = fl.includes('i'), num = fl.includes('n'), rec = fl.includes('r');
        if (!pat) return err('Формат: grep [-i] [-n] [-r] <текст> [файл|папка…]');
        let paths = args; if (!paths.length) { if (!rec) return err('Укажите файл или добавьте -r, чтобы искать в текущей папке.'); paths = ['.']; }
        const files = []; let denied = 0;
        const walk = (abs, node, need) => {
            if (node.type === 'file') { files.push({ abs, node }); return; }
            for (const [k, c] of entriesOf(node)) { const nd = Math.max(need, c.lvl || 0); if (nd > state.x.level) { denied++; continue; } walk(abs === '/' ? '/' + k : abs + '/' + k, c, nd); }
        };
        for (const p of paths) {
            const abs = abspath(p), r = resolvePath(abs);
            if (!r) { err('Нет такого пути: ' + p); continue; }
            if (r.need > state.x.level) { denyLock(r); continue; }
            if (r.node.type === 'dir' && !rec) { err(p + ' — папка (добавьте -r).'); continue; }
            walk(abs, r.node, r.need);
        }
        const q = ci ? ye(pat) : pat; let hits = 0, inFiles = 0, shown = 0;
        for (const f of files) {
            const L = textOf(f.node).split('\n'); let fh = 0;
            L.forEach((line, i) => {
                if (!(ci ? ye(line) : line).includes(q)) return;
                hits++; fh++;
                if (shown < 200) { shown++; print(`${shortPath(f.abs)}:${num ? (i + 1) + ': ' : ' '}${line.length > 150 ? line.slice(0, 149) + '…' : line}`); }
            });
            if (fh) inFiles++;
        }
        if (hits > shown) print(`…показано ${shown} из ${cnt(hits, 'совпадение')}.`, 'dim');
        print(hits ? `Найдено: ${cnt(hits, 'совпадение')} в ${fmtNum(inFiles)} ${plural(inFiles, ['файле', 'файлах', 'файлах'])}.` : 'Совпадений нет.', hits ? 'success' : 'dim');
        if (denied) print(`Пропущено закрытых ступенью допуска: ${fmtNum(denied)}.`, 'dim');
        bump('grep'); if (hits) bump('grepHit');
    } });

// ---------- diff ----------
function lineDiff(a, b) {
    const n = a.length, m = b.length, W = m + 1, t = new Uint16Array((n + 1) * W);
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) t[i * W + j] = a[i] === b[j] ? t[(i + 1) * W + j + 1] + 1 : Math.max(t[(i + 1) * W + j], t[i * W + j + 1]);
    const ops = []; let i = 0, j = 0;
    while (i < n && j < m) { if (a[i] === b[j]) { ops.push([' ', a[i], i + 1, j + 1]); i++; j++; } else if (t[(i + 1) * W + j] >= t[i * W + j + 1]) { ops.push(['-', a[i], i + 1, 0]); i++; } else { ops.push(['+', b[j], 0, j + 1]); j++; } }
    while (i < n) { ops.push(['-', a[i], i + 1, 0]); i++; }
    while (j < m) { ops.push(['+', b[j], 0, j + 1]); j++; }
    return ops;
}
def('diff', { d:'сравнить два файла построчно', u:'diff <файл1> <файл2>', ex:['diff a.txt b.txt','diff readme.txt ~/readme.txt'],
    more:'  «−» строка только в первом файле, «+» только во втором. Показаны изменения с одной строкой контекста.',
    fn(args) {
        if (args.length !== 2) return err('Формат: diff <файл1> <файл2>');
        const A = readableFile(args[0]); if (!A) return; const B = readableFile(args[1]); if (!B) return;
        const a = A.text.split('\n'), b = B.text.split('\n');
        if (a.length > 1500 || b.length > 1500) return err('Файлы слишком длинные для сравнения (до 1500 строк).');
        const ops = lineDiff(a, b), ch = ops.filter(o => o[0] !== ' ');
        bump('diff');
        if (!ch.length) { print('Файлы совпадают.', 'success'); bump('diffSame'); return; }
        print(`--- ${shortPath(A.abs)} (${cnt(a.length, 'строка')})`, 'dim'); print(`+++ ${shortPath(B.abs)} (${cnt(b.length, 'строка')})`, 'dim');
        const keep = new Array(ops.length).fill(false);
        ops.forEach((o, k) => { if (o[0] !== ' ') for (let d = -1; d <= 1; d++) if (ops[k + d]) keep[k + d] = true; });
        let last = -2, shown = 0;
        ops.forEach((o, k) => {
            if (!keep[k]) return;
            if (k !== last + 1) print(`@@ ${o[2] ? 'строка ' + o[2] : 'после ' + (ops.slice(0, k).filter(x => x[2]).length)} @@`, 'warn');
            last = k;
            if (shown++ > 300) return;
            print(`${o[0] === ' ' ? '  ' : o[0] + ' '}${o[1].length > 150 ? o[1].slice(0, 149) + '…' : o[1]}`, o[0] === '-' ? 'error' : o[0] === '+' ? 'success' : 'dim');
        });
        const rem = ch.filter(o => o[0] === '-').length, add = ch.filter(o => o[0] === '+').length;
        print(`Различий: ${rem} убрано, ${add} добавлено.`, 'dim');
    } });

// ---------- живые журналы ----------
const LIVE = () => (DATA.terminal.liveLogs || {});
const liveTick = (id, ms = nowMs()) => Math.floor(ms / (LIVE()[id].period * 1000));
function liveLine(id, k) {
    // чётные тики берут строку из чётных позиций пула, нечётные из нечётных: две одинаковые строки подряд невозможны
    const L = LIVE()[id], m = Math.floor(L.pool.length / 2), idx = 2 * (hashStr(id + ':' + k) % m) + (((k % 2) + 2) % 2);
    const p = mskParts(k * L.period * 1000);
    return `[${two(p.h)}:${two(p.mi)}:${two(p.s)}] ${L.pool[idx]}`;
}
function liveText(id) {
    const L = LIVE()[id]; if (!L) return '';
    const k = liveTick(id), out = [L.head, ''];
    for (let j = k - 23; j <= k; j++) out.push(liveLine(id, j));
    return out.join('\n');
}
function tailFollow(f, n) {
    const id = f.node.live, L = LIVE()[id], t0 = Date.now();
    const k0 = liveTick(id); const lines = [];
    for (let j = k0 - n + 1; j <= k0; j++) lines.push(liveLine(id, j));
    lines.forEach(l => print(l));
    print('— живой журнал: новые строки появляются сами. Enter или Ctrl+C — остановить.', 'dim');
    let last = k0;
    const g = { name:'tail', prompt:'', onInput() { endGame('Остановлено.'); }, timer:null };
    startGame(g);
    g.timer = setInterval(() => {
        if (state.game !== g) return;
        const k = liveTick(id); for (let j = Math.max(last + 1, k - 9); j <= k; j++) print(liveLine(id, j));
        last = k;
        if (Date.now() - t0 > 600000) endGame('Журнал закрыт по времени (10 минут).');
    }, 1000);
    bump('tailf'); setMax('tailfBest', 0);
}
def('tail', { d:'последние строки файла; -f — следить за живым журналом', u:'tail [-n N] [-f] <файл>',
    ex:['tail docs/guest_guide.txt','tail -n 5 logs/pipeline.log','tail -f logs/pumps.log'],
    more:'  По умолчанию 10 строк. -f работает на «живых» журналах (в папках logs): новые строки приходят по часам. Остановка — Enter или Ctrl+C.',
    fn(args) {
        let n = 10, follow = false; const rest = [];
        for (let i = 0; i < args.length; i++) {
            const a = args[i];
            if (a === '-f') follow = true;
            else if (a === '-n') { n = parseInt(args[++i]); }
            else if (/^-n\d+$/.test(a)) n = parseInt(a.slice(2));
            else if (/^-\d+$/.test(a)) n = parseInt(a.slice(1));
            else rest.push(a);
        }
        if (!(n >= 1 && n <= 200)) return err('-n: число строк от 1 до 200.');
        if (rest.length !== 1) return err('Формат: tail [-n N] [-f] <файл>');
        const f = readableFile(rest[0]); if (!f) return;
        bump('tail');
        if (follow) {
            if (f.node.live && LIVE()[f.node.live]) return tailFollow(f, n);
            textOf(f.node).split('\n').slice(-n).forEach(l => print(l));
            return print('Этот файл не обновляется: следить не за чем.', 'dim');
        }
        textOf(f.node).split('\n').filter((l, i, a) => !(i === a.length - 1 && l === '')).slice(-n).forEach(l => print(l));
    } });

// ---------- encrypt (свои .enc: хранится только шифртекст и метод) ----------
def('encrypt', { d:'зашифровать файл в свой .enc (в ~)', u:'encrypt <файл> <метод> [ключ] [-o имя]',
    ex:['encrypt заметка.txt rot13','encrypt заметка.txt caesar 5','encrypt заметка.txt vigenere слово -o тайна.enc'],
    more:'  Результат лежит в ~ и хранит только шифртекст и название метода: ни ключа, ни исходного текста терминал не помнит. Ключ запомните сами.\n  Расшифровать свой файл: decrypt <файл> <метод> [ключ]. Корректность не проверяется, а на достижения такие файлы не влияют.',
    fn(args) {
        let out = null; const a = [];
        for (let i = 0; i < args.length; i++) { if (args[i] === '-o') { out = args[++i]; if (!out) return err('После -o нужно имя файла.'); } else a.push(args[i]); }
        if (a.length < 2) return err('Формат: encrypt <файл> <метод> [ключ] [-o имя]. Методы: cipher list');
        const src = readableFile(a[0]); if (!src) return;
        if (src.node.enc) return err('Файл уже зашифрован. Сначала расшифруйте его.');
        const m = a[1].toLowerCase(), c = CIPHERS[m]; if (!c) return err('Неизвестный метод. Список: cipher list');
        let key = null; if (c.key) { try { key = pickKey(c, a[2]); } catch (e) { return err(e.message); } } else if (a[2] !== undefined) return err(`${c.label} работает без ключа.`);
        let name = out || (src.abs.split('/').pop().replace(/\.[^.]*$/, '') + '.enc'); if (!/\.enc$/i.test(name)) name += '.enc';
        if (!validName(name)) return err('Недопустимое имя результата.');
        const dest = abspath('~/' + name);
        if (resolvePath(dest)) return err('Файл уже существует: ~/' + name + '. Выберите другое имя (-o).');
        let cipher; try { cipher = c.enc(src.text, key); } catch (e) { return err('Ошибка шифрования: ' + e.message); }
        if (cipher.length > MAX_FILE) return err(`Результат слишком большой (максимум ${fmtNum(MAX_FILE)} символов).`);
        if (!quotaOk(1, cipher.length, dest)) { sfx('error'); return; }
        const f = F(cipher + '\n'); f.enc = { method:m }; f.own = true;
        state.x.home.children[name] = f; bump('encrypt'); sfx('unlock'); saveState();
        print(`Создан: ~/${name} · ${c.label}${key !== null ? ' · ключ ' + key : ''}`, 'success');
        print('Ключ не сохраняется. Запомните его: без него файл не вернуть.', 'warn');
    } });
function decryptOwn(n, base, args) {
    const m = args[1].toLowerCase(), c = CIPHERS[m];
    if (c.key && args[2] === undefined) return err('Для своего файла ключ нужно указать: подбор ключа не предлагается.');
    let key; try { key = pickKey(c, args[2]); } catch (e) { return err(e.message); }
    const out = rawDecrypt(m, textOf(n).replace(/\n$/, ''), key);
    bump('ownDecrypt'); sfx('tick');
    print(`Результат: ${base} · ${c.label}${key !== null ? ' · ключ ' + key : ''}  (корректность не проверяется)`, 'warn');
    print('────────────────────────────────────────', 'dim'); print(out); print('────────────────────────────────────────', 'dim');
    saveState();
}

// ---------- cipher analyze ----------
function icOf(letters) { const f = {}; letters.forEach(c => { f[c] = (f[c] || 0) + 1; }); const N = letters.length; if (N < 2) return 0; return Object.values(f).reduce((s, v) => s + v * (v - 1), 0) / (N * (N - 1)); }
function cipherAnalyze(args) {
    if (args.length !== 1) return err('Формат: cipher analyze <файл>');
    const f = readableFile(args[0]); if (!f) return;
    const t = f.text.replace(/\n$/, ''), chars = [...t];
    const sp = chars.filter(c => c === ' ').length, words = t.split(/\s+/).filter(Boolean).length;
    const cyr = (t.match(/[а-яё]/gi) || []).length, lat = (t.match(/[a-z]/gi) || []).length;
    const letters = chars.filter(c => /[a-zа-яё]/i.test(c)).map(c => c.toLowerCase()), N = letters.length;
    const punct = (t.match(/[.,;:!?—\-«»"()]/g) || []).length;
    const L = [`═══ АНАЛИЗ: ${f.abs.split('/').pop()} ═══`];
    L.push(`Длина: ${cnt(chars.length, 'символ')} · букв ${fmtNum(N)} · слов ${fmtNum(words)} · пробелов ${fmtNum(sp)} · знаков препинания ${fmtNum(punct)}`);
    const compact = t.replace(/\s+/g, ''), noSpace = sp === 0;
    let verdict = '';
    if (!compact) verdict = 'файл пуст.';
    else if (noSpace && /^[0-9a-fA-F]+$/.test(compact) && compact.length % 2 === 0) { L.push('Алфавит: только шестнадцатеричные цифры 0–9 и A–F.'); verdict = 'похоже на кодирование с алфавитом из 16 символов. Это не шифр: ключа нет.'; }
    else if (noSpace && /^[A-Za-z0-9+/]+={0,2}$/.test(compact) && compact.length % 4 === 0) { L.push('Алфавит: латиница, цифры, «+», «/» и возможные «=» в конце.'); verdict = 'похоже на кодирование с алфавитом из 64 символов. Это не шифр: ключа нет.'; }
    else if (N < 25) verdict = 'букв слишком мало для надёжного вывода.';
    else {
        const script = cyr >= lat ? 'cyr' : 'lat', plain = script === 'cyr' ? .0553 : .0667, rnd = script === 'cyr' ? 1 / 33 : 1 / 26, mid = (plain + rnd) / 2;
        const ic = icOf(letters);
        L.push(`Письмо: ${script === 'cyr' ? 'кириллица' : 'латиница'} · индекс совпадений ${ic.toFixed(4).replace('.', ',')} (обычный текст ≈ ${plain.toFixed(3).replace('.', ',')}, случайный ≈ ${rnd.toFixed(3).replace('.', ',')})`);
        if (sp > 0 || punct > 0) L.push('Пробелы и знаки препинания на месте: меняются только буквы, длины слов сохранены.'); else L.push('Пробелов нет: границы слов потеряны.');
        if (ic >= mid) verdict = 'похоже на простую замену: один и тот же алфавит на весь текст (подойдёт сдвиг или зеркало алфавита). Распределение букв сохранилось, меняется только их облик.';
        else {
            const base = ic, kmax = Math.min(16, Math.floor(N / 8)), vals = {};
            for (let k = 2; k <= kmax; k++) {
                let sum = 0, c2 = 0; for (let o = 0; o < k; o++) { const col = letters.filter((_, i) => i % k === o); if (col.length >= 8) { sum += icOf(col); c2++; } }
                if (c2 === k) vals[k] = sum / c2;
            }
            const ks = Object.keys(vals).map(Number), best = ks.length ? Math.max(...ks.map(k => vals[k])) : 0;
            const bk = ks.find(k => vals[k] >= best * .9) || 0;
            if (bk && best >= mid * .93 && best > base + .008) verdict = `похоже на шифр с ключом-словом, длина ключа около ${bk}.`;
            else verdict = 'не похоже на простую замену: распределение букв выровнено, как у шифра с ключом-словом. Длину ключа оценить не удалось: материала мало или ключ длинный.';
        }
    }
    L.forEach((l, i) => print(l, i === 0 ? 'head' : 'dim'));
    print('Вывод: ' + verdict, 'warn');
    print('Анализ говорит только о классе шифра. Метод и ключ он не называет.', 'dim');
    bump('analyze');
}
