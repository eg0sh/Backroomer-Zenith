// ============================================================================
//  ЖУРНАЛ УЛИК (journal): записывает ТОЛЬКО то, что игрок сам видел или сделал.
//  Файлы, письма, ключи после успешной расшифровки, загадки дословно, свои заметки.
//  Никаких выводов, связей между уликами и готовых ответов.
// ============================================================================
const J_MAX = 300, J_TYPES = { file:'файл', mail:'письмо', key:'ключ', riddle:'загадка', note:'заметка' };
function journalAdd(e) {
    const J = state.x.journal;
    if (e.ref && J.some(x => x.t === e.t && x.ref === e.ref)) return false;
    const id = J.length ? Math.max(...J.map(x => x.id)) + 1 : 1;
    J.push({ id, t:e.t, ref:e.ref || '', at:Date.now(), text:String(e.text).slice(0, e.t === 'riddle' ? 700 : 400) });
    while (J.length > J_MAX) J.shift();
    return true;
}
const jDate = ms => { const d = new Date(ms); return `${two(d.getDate())}.${two(d.getMonth() + 1)} ${two(d.getHours())}:${two(d.getMinutes())}`; };
const jLine = e => `  ${lpad(e.id, 3)}  ${jDate(e.at)}  ${pad(J_TYPES[e.t] || e.t, 8)} ${e.text.replace(/\n/g, ' ').length > 70 ? e.text.replace(/\n/g, ' ').slice(0, 69) + '…' : e.text.replace(/\n/g, ' ')}`;
def('journal', { d:'журнал улик: что вы видели и делали', u:'journal [all [тип]] | show <№> | add <текст> | del <№> | find <текст>',
    ex:['journal','journal all riddle','journal show 4','journal add ключ может быть словом из письма','journal find шум'],
    more:'  Журнал сам пополняется: прочитанные файлы и письма, ключи после успешной расшифровки, загадки дословно. Свои заметки: journal add.\n  Он ничего не выводит и не связывает: выводы делаете вы. Типы: ' + Object.keys(J_TYPES).join(', ') + '.',
    fn(args) {
        const J = state.x.journal, sub = (args[0] || '').toLowerCase();
        const byN = a => { const n = parseInt(a); const e = J.find(x => x.id === n); if (!e) err('Нет записи №' + a + '.'); return e; };
        if (!sub) {
            print(`═══ ЖУРНАЛ УЛИК · записей ${fmtNum(J.length)} ═══`, 'head');
            if (!J.length) return print('Пока пусто. Читайте файлы и письма, расшифровывайте, записывайте мысли: journal add <текст>.', 'dim');
            J.slice(-15).forEach(e => print(jLine(e), e.t === 'note' ? 'warn' : e.t === 'key' ? 'success' : ''));
            if (J.length > 15) print(`…показаны последние 15. Все: journal all`, 'dim');
            return;
        }
        if (sub === 'all') {
            const t = (args[1] || '').toLowerCase(); if (t && !J_TYPES[t]) return err('Типы: ' + Object.keys(J_TYPES).join(', '));
            const L = J.filter(e => !t || e.t === t); print(`═══ ЖУРНАЛ${t ? ' · ' + J_TYPES[t] : ''} · ${fmtNum(L.length)} ═══`, 'head'); L.forEach(e => print(jLine(e))); return;
        }
        if (sub === 'show') { const e = byN(args[1]); if (!e) return; print(`№${e.id} · ${J_TYPES[e.t] || e.t} · ${jDate(e.at)}${e.ref ? ' · ' + e.ref : ''}`, 'head'); print(e.text); return; }
        if (sub === 'add') {
            const text = args.slice(1).join(' ').trim(); if (!text) return err('Формат: journal add <текст>');
            if (text.length > 300) return err('Заметка длиннее 300 символов.');
            journalAdd({ t:'note', text }); bump('journalNote'); saveState(); return print('Записано.', 'success');
        }
        if (sub === 'del') { const e = byN(args[1]); if (!e) return; state.x.journal = J.filter(x => x !== e); saveState(); return print(`Запись №${e.id} удалена.`, 'dim'); }
        if (sub === 'find') {
            const q = ye(args.slice(1).join(' ')); if (!q) return err('Формат: journal find <текст>');
            const L = J.filter(e => ye(e.text).includes(q)); print(`═══ ПОИСК «${q}»: ${fmtNum(L.length)} ═══`, 'head'); L.forEach(e => print(jLine(e))); return;
        }
        err('Формат: journal [all [тип]] | show <№> | add <текст> | del <№> | find <текст>');
    } });
