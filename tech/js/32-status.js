// ---------- Статус, глюки, ночь ----------
const lvlLabel = () => 'G' + state.x.level;
function setStatus(ok = true) {
    statusbar.textContent = `SESSION ${CONFIG.session} · NODE: ${state.node} · LINK: ${ok ? 'OK' : 'LOST'} · ДОПУСК: ${lvlLabel()}`;
}
function promptText() {
    if (state.game && state.game.prompt) return state.game.prompt;
    const n = state.node === 'ZENITH-01' ? '' : state.node.toLowerCase();
    return n + (state.cwd === '/' ? '' : state.cwd) + '> ';
}
function updatePrompt() { promptEl.textContent = promptText(); setStatus(true); }
function scheduleRandom(fn, min, max) { setTimeout(() => { fn(); scheduleRandom(fn, min, max); }, min + Math.random() * (max - min)); }

const GLITCH_LINES = ['[ПОТЕРЯ СВЯЗИ]','[ПАКЕТ ПОВРЕЖДЁН]','[ОШИБКА СЕКТОРА 0x7F3A]','[СИГНАЛ НЕ ОПОЗНАН]','█▓▒░ ░▒▓█ ░▒▓','[ПЕРЕПОДКЛЮЧЕНИЕ... OK]','[КОНТРОЛЬНАЯ СУММА НЕ СОВПАДАЕТ]','[УЗЕЛ ОТВЕТИЛ ЗА ВАС]'];
const NIGHT_LINES = ['замечено движение в секторе 7','[УДАЛЕНО] покинул камеру содержания','дверь B открылась сама','шёпот на канале связи','субъект не отвечает на вызовы','тиканье в пустом помещении','камера 3: стул переместился','кто-то читает ваши файлы'];
const NIGHT_LOG_EXTRA = ['[00:41] [УДАЛЕНО] вернулся','[02:07] камера 3: никого нет, но запись идёт','[03:33] пластинка проиграна без оператора'];

function glitchEvent() {
    if (state.game && state.game.noGlitch) return;
    sfx('glitch'); setStatus(false); bump('glitches');
    printLine(rand(GLITCH_LINES), 'error');
    if (fxShake()) terminal.style.transform = 'translateX(3px)';
    setTimeout(() => { terminal.style.transform = ''; setStatus(true); }, 400);
    checkAchievements();
}
function nightEvent() {
    if (!isNight() || (state.game && state.game.noGlitch)) return;
    const d = nowDate(), hm = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
    printLine(`[${hm}] ${rand(NIGHT_LINES)}`, 'warn');
}

const FORTUNES = [
    'SCP-004: «М4ГИЧ4СКIЕ Ч4СЫ» тикают, даже когда вы их не слышите.',
    'SCP-019: пол — это просто договорённость.',
    'SCP-009: клинок не изнашивается. В отличие от владельца.',
    'SCP-039: топор говорит на 18 языках. Грубить ему всё равно не стоит.',
    'SCP-000: шум был здесь раньше вас.',
    'SCP-023: что выброшено — будет очищено.',
    'SCP-005: не смотрите прямо. Они это любят.',
    'LCSA: «Отрицать легче, чем принять. Мы принимаем».',
    'К.О.Н.Т.У.Р: «Контроль ради жизни. Стабильность ради будущего».',
    'SCP-043: в январе всегда январь.',
    'SCP-041: копия съедена — оригинал больше не существует. Вкус остался.',
    'SCP-028: если текст стал странным, значит, вам пора выпить миндальной воды.',
    'SCP-021: снеговики с небес безвредны. Пока вы не начали их считать.',
    'Ω-Интеграл: «Аномалии — не ошибки. Это артефакты компиляции».',
    'SCP-042: «Не оставляет пустоты» — значит, вы не заметите, когда оно начнётся.',
    'A-co: «Ищем, изучаем и пользуемся Аномалиями».',
    'Манифест: «Мы не боимся темноты. Темнота — это место, где свет ещё не решил, что делать».',
    'Протокол №9: не бить по могилам. Не бить по могилам. Не бить по могилам.'
];
const GUESS_SKIP = ['024', '031'];
const guessPool = () => SCP_OBJECTS.filter(s => !GUESS_SKIP.includes(s.id));
const ALIASES = Object.create(null);

