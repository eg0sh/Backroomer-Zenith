// ============================================================================
//  ШИФРЫ: decrypt, cipher
// ============================================================================
function pickKey(c, rawKey) {
    if (c.key === 'number') { if (rawKey === undefined || !/^-?\d+$/.test(rawKey)) throw new Error('Для этого метода нужен числовой ключ (сдвиг).'); return parseInt(rawKey); }
    if (c.key === 'word') { if (!rawKey || !/^[a-zа-я]+$/i.test(rawKey)) throw new Error('Для этого метода нужен ключ-слово (только буквы).'); return rawKey; }
    return null;
}

// что реально получилось бы, если пропустить текст через выбранный шифр
function noise(seed, n) { const r = mulberry32(hashStr(seed)), s = '▒░▓█#%&@?§¤'; return Array.from({ length:n }, () => s[Math.floor(r() * s.length)]).join(''); }
function rawDecrypt(m, text, key) {
    try { return CIPHERS[m].dec(text, key); } catch (e) {}
    let out = '';
    if (m === 'b64') {
        const s = String(text).replace(/[^A-Za-z0-9+/]/g, '');
        try { out = atob(s.slice(0, s.length - s.length % 4)); } catch (e) {}
    } else if (m === 'hex') {
        out = (String(text).replace(/[^0-9a-fA-F]/g, '').match(/../g) || []).map(h => String.fromCharCode(parseInt(h, 16))).join('');
    }
    out = out.replace(/[^\x20-\x7e\n]/g, '�');
    return out.trim() ? out : noise(text, 60);
}
const GATE = { caesar: 3 }

function finishDecrypt({ n, base, abs, m, c }, key) {
    const out = rawDecrypt(m, textOf(n), key);
    if (!(m === n.enc.method && out === n.plain)) {
        bump('decryptFail'); sfx('error');
        print(`Результат: ${c.label}${key !== null ? ', ключ ' + key : ''}`, 'warn');
        const lines = out.split('\n'), shown = lines.slice(0, 6);
        shown.forEach(l => print('  ' + (l.length > 70 ? l.slice(0, 70) + '…' : l), 'error'));
        if (lines.length > shown.length) print('  …', 'error');
        saveState(); return;
    }
    addX('ciphers', m); sfx('unlock');
    journalAdd({ t:'key', ref:fileKey(abs) + '|' + m, text:`Расшифрован ${base}: ${c.label}${key !== null ? ', ключ ' + key : ''}` });
    print(`Расшифровано: ${base} · ${c.label}${key !== null ? ' · ключ ' + key : ''}`, 'success');
    print('────────────────────────────────────────', 'dim');
    print(out);
    print('────────────────────────────────────────', 'dim');
    const first = addX('decrypted', base);
    if (first) dailyHook('decrypt', 1);
    if (!inHome(abs)) state.filesRead.add(fileKey(abs));
    const home = state.x.home;
    if (!home.children.decrypted || home.children.decrypted.type !== 'dir') home.children.decrypted = D({});
    const outName = base.replace(/\.enc$/, '') + '.txt';
    if (countHome().nodes < MAX_NODES && countHome().chars + out.length < MAX_CHARS) { home.children.decrypted.children[outName] = F(out + '\n'); print(`Сохранено: ~/decrypted/${outName}`, 'dim'); }
    else print('Домашняя папка переполнена — результат не сохранён.', 'warn');
    (n.enc.reveals || []).forEach(nm => { if (addX('nodesFound', nm)) print(`В тексте найден адрес узла: ${nm} (${NODE_META[nm].ip}). Он появился в списке nodes.`, 'warn'); });
    if (first) print(`Расшифровано файлов: ${state.x.decrypted.length} из ${ENC_TOTAL}.`, 'dim');
    saveState();
}

def('decrypt', { d:'расшифровать файл выбранным методом', u:'decrypt <файл> <метод> [ключ]',
  ex:['decrypt a.enc rot13','decrypt a.enc caesar 7','decrypt a.enc vigenere слово','decrypt a.enc caesar   (без ключа — взлом)'],
  more:'  Метод определяйте сами (cipher list). Если метод требует ключ, а ключа нет, запустится взлом.', fn(args) {
    if (args.length < 2) return err('Формат: decrypt <файл> <метод> [ключ]. Методы: cipher list');
    const abs = abspath(args[0]), r = resolvePath(abs);
    if (!r) return err('Файл не найден: ' + args[0]);
    if (r.node.type === 'dir') return err('Это папка.');
    if (denyLock(r)) return;
    const n = r.node, base = abs.split('/').pop();
    if (!n.enc) return err('Файл не зашифрован.');
    const m = args[1].toLowerCase(), c = CIPHERS[m];
    if (!c) return err('Неизвестный метод. Список: cipher list');
    if (n.own) return decryptOwn(n, base, args);
    const ctx = { n, base, abs, m, c };
    if (c.key && args[2] === undefined) {
        if (c.noBrute) return err(`${c.label}: без ключа не расшифровать, подобрать его нельзя. Ключ нужно найти.`);
        print(`Ключ не указан. Запущен подбор ключа (${c.label})…`, 'warn');
        return runHack(GATE[m] || 2, () => {
            const real = m === n.enc.method;
            const key = c.key === 'number' ? (real ? parseInt(n.enc.key) : 1 + hashStr(base) % 25) : (real ? n.enc.key : 'qzx');
            print('Ключ подобран.', 'success');
            finishDecrypt(ctx, key);
        }, () => { bump('decryptFail'); print('Подбор не удался. Файл остался зашифрованным.', 'error'); }, true);
    }
    let key;
    try { key = pickKey(c, args[2]); } catch (e) { return err(e.message); }
    finishDecrypt(ctx, key);
}});
  
def('cipher', { d:'тренажёр шифров', u:'cipher list | cipher <метод> enc|dec [ключ] <текст> | cipher analyze <файл>', ex:['cipher list','cipher analyze docs/file.enc','cipher caesar enc 3 привет','cipher atbash dec яоэ','cipher vigenere enc ключ hello'], fn(args) {
    if (String(args[0]).toLowerCase() === 'analyze') return cipherAnalyze(args.slice(1));
    if (!args[0] || args[0] === 'list') {
        print('═══ МЕТОДЫ ШИФРОВАНИЯ ═══', 'head');
        Object.entries(CIPHERS).forEach(([k, c]) => print(`  ${pad(k, 9)} ${pad(c.label, 28)} ключ: ${c.key === 'number' ? 'число' : c.key === 'word' ? 'слово' : '—'}`));
        print('Формат: cipher <метод> enc|dec [ключ] <текст>', 'dim'); return;
    }
    const m = args[0].toLowerCase(), c = CIPHERS[m];
    if (!c) return err('Неизвестный метод. Список: cipher list');
    const mode = (args[1] || '').toLowerCase();
    if (mode !== 'enc' && mode !== 'dec') return err('Укажите enc или dec.');
    let rest = args.slice(2), key = null;
    if (c.key) { try { key = pickKey(c, rest[0]); } catch (e) { return err(e.message); } rest = rest.slice(1); }
    const text = rest.join(' ');
    if (!text) return err('Нужен текст.');
    try { print(c[mode](text, key), 'success'); } catch (e) { return err('Ошибка: ' + e.message); }
    addX('ciphers', m); bump('cipherUse'); saveState();
}});

