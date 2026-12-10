// ============================================================================
//  profile — карточка игрока: ~/profile.md и (по желанию) картинка PNG.
//  Делится результатами, но не передаёт прогресс: импорта сохранений нет.
// ============================================================================
const REC_LABELS = { snakeBest:'Змейка (очков)', memoryBest:'Память (цифр)', guessBest:'Угадайка (попыток)', hackWin:'Побед в hack', mazeWin:'Лабиринтов пройдено' };
const profilePins = () => { const p = (state.x.profile = state.x.profile || { pins:[] }); if (!Array.isArray(p.pins)) p.pins = []; return p; };
function profileData() {
    const x = state.x, vis = ACHIEVEMENTS.filter(a => !a.hidden), got = vis.filter(a => state.unlocked[a.id]).length;
    const stage = state.unlocked.stage2_complete ? 'III' : state.unlocked.stage1_complete ? 'II' : 'I';
    const pins = profilePins().pins.filter(id => state.unlocked[id]);
    const recent = Object.keys(state.unlocked).filter(id => ACHIEVEMENTS.some(a => a.id === id && !a.hidden)).sort((a, b) => state.unlocked[b] - state.unlocked[a]);
    const fav = (pins.length ? pins : recent).slice(0, 3).map(id => ACHIEVEMENTS.find(a => a.id === id));
    const pct = (n, d) => d ? Math.round(100 * Math.min(n, d) / d) : 0;
    const bars = [
        ['Достижения', pct(got, vis.length), `${got} из ${vis.length}`],
        ['Файлы расшифрованы', pct(x.decrypted.length, ENC_TOTAL), `${x.decrypted.length} из ${ENC_TOTAL}`],
        ['Письма прочитаны', pct(x.mailRead.length, MAILS.length), `${x.mailRead.length} из ${MAILS.length}`],
        ['Объекты SCP', pct(state.scpsViewed.size, FROZEN.scp), `${state.scpsViewed.size} из ${FROZEN.scp}`],
        ['Узлы посещены', pct(x.nodesVisited.length, Object.keys(NODE_META).length), `${x.nodesVisited.length} из ${Object.keys(NODE_META).length}`]
    ];
    const recs = [];
    Object.entries(REC_LABELS).forEach(([k, l]) => { if (st(k)) recs.push([l, st(k)]); });
    Object.entries(x.records || {}).forEach(([k, v]) => { if (v && typeof v === 'object' && v.label && Number.isFinite(v.value)) recs.push([v.label, v.value]); });
    return { title:GUEST_TITLES[x.level], stage, bars, recs, fav };
}
function profileMd() {
    const p = profileData(), L = ['# Карточка гостя', '', `**Титул:** ${p.title}`, `**Этап:** ${p.stage}`, '', '## Прогресс', ''];
    p.bars.forEach(b => L.push(`{{bar:${b[1]}|${b[0]}}}`, ''));
    L.push('## Рекорды', ''); if (p.recs.length) p.recs.forEach(r => L.push(`- ${r[0]}: **${fmtNum(r[1])}**`)); else L.push('Пока нет. Сыграйте: games.');
    L.push('', '## Избранные достижения', ''); if (p.fav.length) p.fav.forEach(a => L.push(`- ★ **${a.name}** — ${a.desc}`)); else L.push('Пока нет.');
    L.push('', '---', '', 'Закрепить достижение: profile pin <id> · открепить: profile unpin <id> · картинка: profile png');
    return L.join('\n');
}
function profilePng() {
    const p = profileData(), W = 960, H = 560, c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d'), css = getComputedStyle(terminal), fg = css.getPropertyValue('--fg').trim() || '#33ff66', bg = css.getPropertyValue('--bg').trim() || '#06130a';
    g.fillStyle = '#05080a'; g.fillRect(0, 0, W, H); g.strokeStyle = fg; g.lineWidth = 3; g.strokeRect(14, 14, W - 28, H - 28);
    g.fillStyle = fg; g.font = 'bold 34px monospace'; g.fillText('SCP FOUNDATION · КАРТОЧКА ГОСТЯ', 44, 78);
    g.font = '24px monospace'; g.fillText(`${p.title} · этап ${p.stage}`, 44, 118);
    p.bars.forEach((b, i) => {
        const y = 170 + i * 54; g.font = '20px monospace'; g.fillStyle = fg; g.fillText(`${b[0]} · ${b[2]}`, 44, y);
        g.strokeRect(44, y + 10, 520, 18); g.globalAlpha = .85; g.fillRect(46, y + 12, Math.round(516 * b[1] / 100), 14); g.globalAlpha = 1;
        g.fillText(b[1] + '%', 580, y + 26);
    });
    g.font = 'bold 22px monospace'; g.fillText('Рекорды', 660, 170); g.font = '18px monospace';
    (p.recs.length ? p.recs : [['пока нет', '']]).slice(0, 7).forEach((r, i) => g.fillText(`${r[0]}${r[1] !== '' ? ': ' + r[1] : ''}`.slice(0, 34), 660, 202 + i * 28));
    g.font = 'bold 22px monospace'; g.fillText('Избранное', 44, 468); g.font = '18px monospace';
    (p.fav.length ? p.fav : [{ name:'пока нет' }]).forEach((a, i) => g.fillText('★ ' + a.name.slice(0, 44), 44 + (i % 2) * 460, 498 + Math.floor(i / 2) * 26));
    c.toBlob(blob => {
        if (!blob) return print('Не удалось создать картинку.', 'error');
        const url = URL.createObjectURL(blob), a = document.createElement('a'); a.href = url; a.download = 'profile-guest.png'; document.body.appendChild(a); a.click();
        setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 1500);
    }, 'image/png');
    return c;
}
def('profile', { d:'карточка игрока: ~/profile.md и картинка', u:'profile | profile png | profile pin <id> | profile unpin <id>',
    ex:['profile','profile png','profile pin <id>'],
    more:'  Карточка показывает титул, ступень, этап, полоски прогресса, рекорды и до трёх избранных достижений. Картинка делится результатами; прогресс ею не передать.',
    fn(args) {
        const sub = (args[0] || '').toLowerCase();
        if (sub === 'png') { profilePng(); bump('profilePng'); return print('Картинка profile-guest.png отправлена в загрузки браузера. На ней только результаты, прогресс из неё не восстановить.', 'success'); }
        if (sub === 'pin' || sub === 'unpin') {
            const id = args[1], a = ACHIEVEMENTS.find(x => x.id === id && !x.hidden); if (!a) return err('Нет такого достижения. Список: ach');
            const pins = profilePins().pins;
            if (sub === 'pin') { if (!state.unlocked[id]) return err('Закрепить можно только полученное достижение.'); if (pins.includes(id)) return print('Уже закреплено.', 'dim'); if (pins.length >= 3) return err('Закреплено уже три. Открепите: profile unpin <id>'); pins.push(id); }
            else { const i = pins.indexOf(id); if (i < 0) return print('Оно не закреплено.', 'dim'); pins.splice(i, 1); }
            saveState(); return print(sub === 'pin' ? 'Закреплено: ' + a.name : 'Откреплено: ' + a.name, 'success');
        }
        if (sub) return err('Формат: profile | profile png | profile pin <id> | profile unpin <id>');
        if (!writeFile('~/profile.md', profileMd(), false)) return;
        bump('profile'); print('Откройте: cat ~/profile.md', 'dim');
    } });
