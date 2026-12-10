// ============================================================================
//                          БЛОК КОНСТАНТ
// ----------------------------------------------------------------------------
//  Всё, что можно менять/дополнять, находится здесь. Чтобы добавить новый SCP,
//  организацию, класс, файл, достижение или страницу для «open» — добавьте
//  объект в соответствующий массив (SCP/классы/организации — в data.js).
// ============================================================================

// ----------------------------------------------------------------------------
//  1. ОБЩИЕ НАСТРОЙКИ ТЕРМИНАЛА
// ----------------------------------------------------------------------------
const CONFIG = {
    version: 'v5.0.0',
    bios: 'v2.1.4',
    dataVersion: '5.0.0-p2',            // должна совпадать с DATA.meta.dataVersion в data-tech.js
    release: '2026-12-21T00:00:00+03:00',
    node: 'ZENITH-01',
    session: '#A7F3',
    defaultTheme: 'green',
    bootSpeed: 120
};

// Гостевые допуски. Это НЕ служебные уровни Фонда (0–5): вы остаётесь guest.
// G0–G4 — лишь ступени внутри гостевой учётной записи.
// Пароли ищите в файлах и письмах. Команда: login <уровень> <пароль>
// Хеш пароля считается из ступени и пароля: passHash(ступень, 'пароль'). Чтобы сменить пароль, выполните в консоли браузера
// (F12) passHash(2, 'новый пароль') и впишите число сюда. Регистр и ё/е не различаются. Сами пароли в коде не хранятся.
const MAX_LEVEL = 8;
const GUEST_HASH = { 1:3311817651, 2:4289526592, 3:3782547966, 4:44072360 };   // G5–G8 добавляются в пакете «мир»
const GUEST_TITLES = { 0:'G0 — гость без допуска', 1:'G1 — гость-наблюдатель I', 2:'G2 — гость-наблюдатель II', 3:'G3 — гость-наблюдатель III', 4:'G4 — гость-наблюдатель IV',
    5:'G5 — гость-наблюдатель V', 6:'G6 — гость-наблюдатель VI', 7:'G7 — гость-наблюдатель VII', 8:'G8 — гость-наблюдатель VIII' };
const passHash = (n, pw) => hashStr('G' + n + '|' + ye(pw));
// Скрытая команда admin: хеш пароля = hashStr('admin|' + пароль). Временный пароль 1234 — замените: в консоли браузера hashStr('admin|ваш пароль').
const ADMIN_HASH = 1194855396;

// ----------------------------------------------------------------------------
//  2. ТЕМЫ ТЕРМИНАЛА (стили — в CSS, [data-theme="..."])
// ----------------------------------------------------------------------------
const THEMES = [
    { id:'green',     label:'Зелёный терминал', color:'#00ff41' },
    { id:'amber',     label:'Янтарный монитор', color:'#ffb000' },
    { id:'white',     label:'Белый фосфор',     color:'#e0e0e0' },
    { id:'cyan',      label:'Ледяной циан',     color:'#4de8ff' },
    { id:'blue',      label:'Глубокая синяя',   color:'#6aa9ff' },
    { id:'purple',    label:'Фиолетовая',       color:'#c58bff' },
    { id:'red',       label:'Красная тревога',  color:'#ff4d4d' },
    { id:'gold',      label:'Золотая',          color:'#f2d27a' },
    { id:'cyberpunk', label:'Киберпанк',        color:'#ff2bd6' },
    { id:'matrix',    label:'Матрица',          color:'#33ff33' },
    { id:'retro',     label:'Ретро (светлая)',  color:'#3b2a14' },
    { id:'paper',     label:'Бумага (светлая)', color:'#1d2b22' }
];

// ----------------------------------------------------------------------------
//  3. ШИФРЫ (используются командами decrypt и cipher)
//  Кириллица — 33 буквы, латиница — 26.
// ----------------------------------------------------------------------------
const LAT = 'abcdefghijklmnopqrstuvwxyz', LATU = LAT.toUpperCase();
const CYR = 'абвгдеёжзийклмнопрстуфхцчшщъыьэюя', CYRU = CYR.toUpperCase();   // 33 буквы
function shiftChar(ch, n) {
    const N = CYR.length;
    let i = LAT.indexOf(ch);  if (i >= 0) return LAT[((i + n) % 26 + 26) % 26];
    i = LATU.indexOf(ch);     if (i >= 0) return LATU[((i + n) % 26 + 26) % 26];
    i = CYR.indexOf(ch);      if (i >= 0) return CYR[((i + n) % N + N) % N];
    i = CYRU.indexOf(ch);     if (i >= 0) return CYRU[((i + n) % N + N) % N];
    return ch;
}
const isLetter = c => LAT.includes(c.toLowerCase()) || CYR.includes(c.toLowerCase());
const mapChars = (t, f) => Array.from(String(t)).map(f).join('');
function atbashChar(c) {
    let i = LAT.indexOf(c);  if (i >= 0) return LAT[25 - i];
    i = LATU.indexOf(c);     if (i >= 0) return LATU[25 - i];
    i = CYR.indexOf(c);      if (i >= 0) return CYR[CYR.length - 1 - i];
    i = CYRU.indexOf(c);     if (i >= 0) return CYRU[CYR.length - 1 - i];
    return c;
}
function vigenere(t, key, dec) {
    const shifts = Array.from(String(key).toLowerCase()).map(c => LAT.indexOf(c) >= 0 ? LAT.indexOf(c) : CYR.indexOf(c)).filter(i => i >= 0);
    if (!shifts.length) throw new Error('ключ должен состоять из букв');
    let k = 0;
    return mapChars(t, c => isLetter(c) ? shiftChar(c, (dec ? -1 : 1) * shifts[k++ % shifts.length]) : c);
}
const b64enc = t => btoa(unescape(encodeURIComponent(t)));
function b64dec(t) {
    const s = String(t).replace(/\s+/g, '');
    if (!/^[A-Za-z0-9+/]*={0,2}$/.test(s) || !s) throw new Error('это не Base64');
    return decodeURIComponent(escape(atob(s)));
}
const hexenc = t => Array.from(new TextEncoder().encode(t)).map(b => b.toString(16).padStart(2, '0')).join('');
function hexdec(t) {
    const s = String(t).replace(/\s+/g, '');
    if (!/^[0-9a-fA-F]+$/.test(s) || s.length % 2) throw new Error('это не HEX');
    const bytes = new Uint8Array(s.match(/../g).map(h => parseInt(h, 16)));
    return new TextDecoder().decode(bytes);
}
const wrap = (s, n = 60) => (s.match(new RegExp('.{1,' + n + '}', 'g')) || []).join('\n');
const CIPHERS = {
    caesar:   { label:'Шифр Цезаря',   key:'number', enc:(t,k)=>mapChars(t,c=>shiftChar(c,+k)), dec:(t,k)=>mapChars(t,c=>shiftChar(c,-k)) },
    rot13: { label:'ROT13 (кириллица — ROT16)', key:null,
        enc: t => mapChars(t, c => LAT.includes(c.toLowerCase()) ? shiftChar(c, 13) : CYR.includes(c.toLowerCase()) ? shiftChar(c, 16) : c),
        dec: t => mapChars(t, c => LAT.includes(c.toLowerCase()) ? shiftChar(c, 13) : CYR.includes(c.toLowerCase()) ? shiftChar(c, -16) : c) },
    atbash:   { label:'Атбаш',         key:null, enc:t=>mapChars(t,atbashChar), dec:t=>mapChars(t,atbashChar) },
    b64:      { label:'Base64',        key:null, enc:t=>wrap(b64enc(t)), dec:b64dec },
    hex:      { label:'HEX',           key:null, enc:t=>wrap(hexenc(t)), dec:hexdec },
    vigenere: { label:'Шифр Виженера', key:'word', noBrute:true, enc:(t,k)=>vigenere(t,k,false), dec:(t,k)=>vigenere(t,k,true) }
};

// ----------------------------------------------------------------------------
//  4. ССЫЛКИ НА ДАННЫЕ (data.js)
// ----------------------------------------------------------------------------
const SCP_OBJECTS = DATA.scp.objects;
const SCP_CLASSES = DATA.scp.classes;
const RISK_CLASSES = DATA.scp.risks;
const ORGANIZATIONS = DATA.orgs;
const TODAY = new Date(DATA.meta.currentDate + 'T00:00:00');

// ----------------------------------------------------------------------------
//  5. СТРАНИЦЫ ДЛЯ КОМАНДЫ `open`
// ----------------------------------------------------------------------------
const PAGE_MAP = {
    'scp-objects':'SCP-objects.html',
    'scp-class':'SCP-class.html',
    'scp-organizations':'SCP-organizations.html',
    'scp-menu':'SCP-menu.html',
    'arion':'arion.html',
    'sentinel':'sentinel.html',
    'analysis':'analysis.html',
    'index':'index.html'
};

// ----------------------------------------------------------------------------
//  6. ФАЙЛОВЫЕ УЗЛЫ: конструкторы
//  F(текст|функция, опции) — файл;  D({...}, опции) — папка;
//  E(текст, метод, ключ, подсказка, опции) — зашифрованный файл (.enc)
//  Опции: lvl — минимальный гостевой допуск; night — виден только ночью
