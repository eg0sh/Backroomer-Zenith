// ============================================================================
//  ГЕНЕРАТОРЫ СПРАВОЧНЫХ ФАЙЛОВ (из data.js)
// ============================================================================
function genRegistry() {
    const lines = ['ПОЛНЫЙ РЕЕСТР SCP-ОБЪЕКТОВ', 'Записей: ' + SCP_OBJECTS.length, ''];
    SCP_OBJECTS.forEach(s => {
        const c = getClass(s.class), r = getRisk(s.risk);
        lines.push(`SCP-${s.id}  ${s.name}`);
        lines.push(`         класс: ${c ? c.name : s.class} · риск: ${r ? r.name : s.risk} · дата: ${s.date}`);
    });
    return lines.join('\n');
}
function genClassesRef() {
    const lines = ['СПРАВОЧНИК КЛАССОВ ОБЪЕКТОВ', ''];
    SCP_CLASSES.forEach(c => { lines.push(`${c.name.toUpperCase()} (${c.latin})`); lines.push(wrapLines(c.description, 76, '  ')); lines.push('  Примеры: ' + c.example); lines.push(''); });
    return lines.join('\n');
}
function genRiskRef() {
    const lines = ['СПРАВОЧНИК КЛАССОВ РИСКА', ''];
    RISK_CLASSES.forEach(r => { lines.push(`${r.name.toUpperCase()} (${r.latin})`); lines.push(wrapLines(r.description, 76, '  ')); lines.push(''); });
    return lines.join('\n');
}
function genOrgsRef() {
    const lines = ['СВЯЗАННЫЕ ОРГАНИЗАЦИИ', ''];
    ORGANIZATIONS.forEach(o => {
        lines.push(o.name.toUpperCase() + (o.subtitle ? ' — ' + o.subtitle : ''));
        lines.push('  Основана: ' + o.founded);
        lines.push('  Ключевые участники: ' + o.keyMembers);
        lines.push(wrapLines(o.description, 76, '  '));
        lines.push(wrapLines('Ранги: ' + o.ranks, 76, '  '));
        lines.push('');
    });
    return lines.join('\n');
}
function sortedByDate() {
    const withD = SCP_OBJECTS.map(s => ({ s, d: parseDate(s.date) }));
    return { known: withD.filter(x => x.d).sort((a, b) => a.d - b.d || a.s.id.localeCompare(b.s.id)), unknown: withD.filter(x => !x.d).map(x => x.s) };
}
function genChronology() {
    const { known, unknown } = sortedByDate();
    const lines = ['ХРОНОЛОГИЯ ОБНАРУЖЕНИЙ', ''];
    let last = '';
    known.forEach(({ s, d }) => { const k = dstr(d); lines.push(`${k === last ? '          ' : pad(k, 10)}  SCP-${s.id}  ${s.name}`); last = k; });
    lines.push('', 'Дата неизвестна: ' + unknown.map(s => 'SCP-' + s.id).join(', '));
    return lines.join('\n');
}
function discKey(raw) {
    const k = String(raw).split(',')[0].trim();
    if (!k || /данные/i.test(k)) return null;
    if (/зануд/i.test(k)) return 'Зануда';
    if (/серост/i.test(k)) return 'Серость';
    if (/безлик/i.test(k)) return 'Безликий';
    if (/тусовщик/i.test(k)) return 'Тусовщик';
    return k;
}
function discovererMap() {
    const m = {};
    SCP_OBJECTS.forEach(s => { const k = discKey(s.discoverer); if (!k) return; (m[k] = m[k] || []).push(s); });
    return m;
}
function genDiscoverers() {
    const m = discovererMap(), lines = ['КТО И СКОЛЬКО ОБНАРУЖИЛ', ''];
    Object.entries(m).sort((a, b) => b[1].length - a[1].length).forEach(([k, v]) => lines.push(`${pad(k, 28)} ${'█'.repeat(v.length)} ${v.length}`));
    return lines.join('\n');
}

