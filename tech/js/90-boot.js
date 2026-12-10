// ---------- клавиши ----------
const KONAMI = ['arrowup','arrowup','arrowdown','arrowdown','arrowleft','arrowright','arrowleft','arrowright','b','a'];
let kpos = 0;
function keySound(e) {
    if (e.metaKey) return false;
    if ((e.ctrlKey || e.altKey) && !e.getModifierState('AltGraph')) return false;  // сочетания: Ctrl+V, Alt+Tab…
    if (e.key.length === 1 || e.key === 'Enter') return true;                    // символы, пробел, Enter
    if (e.key === 'Backspace' || e.key === 'Delete') {
        const s = input.selectionStart, t = input.selectionEnd;
        if (s !== t) return true;                                                 // есть выделение
        return e.key === 'Backspace' ? s > 0 : s < input.value.length;            // иначе стирать нечего
    }
    return false;                                                                 // Shift, Alt, Caps, стрелки, Tab, F1–F12…
}
input.addEventListener('keydown', async e => {
    const g = state.game;
    if (e.ctrlKey && e.key.toLowerCase() === 'c') { if (g) { e.preventDefault(); cancelGame(); } else { input.value = ''; } return; }
    if (g && g.onKey) { e.preventDefault(); g.onKey(e); return; }
    if (keySound(e)) sfx('key');
    // Konami (вне игр)
    if (!g) {
        const k = e.key.toLowerCase();
        if (k === KONAMI[kpos]) { kpos++; if (kpos === KONAMI.length) { kpos = 0; konamiFire(); } } else kpos = k === KONAMI[0] ? 1 : 0;
    }
    if (e.key === 'Enter') {
        const v = input.value; input.value = '';
        if (busy) { skipType = true; return; }
        await processCommand(v);
    } else if (e.key === 'ArrowUp' && !g) {
        e.preventDefault(); if (state.historyIndex > 0) { state.historyIndex--; input.value = state.history[state.historyIndex] || ''; }
    } else if (e.key === 'ArrowDown' && !g) {
        e.preventDefault(); if (state.historyIndex < state.history.length - 1) { state.historyIndex++; input.value = state.history[state.historyIndex]; } else { state.historyIndex = state.history.length; input.value = ''; }
    } else if (e.key === 'Tab') {
        e.preventDefault(); if (!g && !busy) tabComplete();
    }
});
async function konamiFire() {
    state.konamiDone = true; bump('konami'); sfx('unlock');
    print('↑↑↓↓←→←→BA — код принят. Ничего не изменилось. Или изменилось всё.', 'success');
    saveState(); checkAchievements();
}
terminal.addEventListener('click', () => { if (!window.getSelection().toString()) input.focus(); });
document.addEventListener('keydown', e => { if (document.activeElement !== input && !e.ctrlKey && !e.metaKey && !e.altKey) input.focus(); });

// ---------- загрузка ----------
async function boot() {
    busy = true;
    const lines = [
        `FOUNDATION BIOS ${CONFIG.bios}`,
        'Memory check .......... OK',
        'Boot device: /dev/zenith-01',
        'Loading kernel ZENITH-NOISE ...... done',
        'Mounting /secure .......... OK',
        'Verifying signature ....... OK',
        'Connecting to Foundation network ...... OK',
        'Handshake with NODE: ZENITH-01 ............ ACCEPTED',
        `Authentication: guest (read-only) · clearance G${state.x.level}`,
        `Terminal ${CONFIG.version} ready.`
    ];
    const dataOk = DATA.meta.dataVersion === CONFIG.dataVersion;
    for (const l of lines) await typeLine(l, 'dim', 6);
    if (!dataOk) { await typeLine('[!] Версия данных не совпадает с версией терминала. Обновите страницу (Ctrl+F5). Если не помогло — загрузите свежий data-tech.js.', 'error', 6); }
    STORE.info.notes.forEach(n => print('[хранилище] ' + n, 'warn'));
    await typeLine('');
    await typeLine('FOUNDATION SECURE TERMINAL', 'head');
    await typeLine("Type 'help' to list available commands. '??' for hint. First file to read: readme.txt", 'dim');
    if (isNight()) print('[night mode] The logs are more talkative tonight.', 'warn');
    print('');
    busy = false;
    input.focus();
}
function init() {
    applyTheme(state.theme); applySettings();
    try { window.matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', applySettings); } catch (e) {}
    try { Object.assign(ALIASES, state.x.aliases || {}); } catch (e) {}
    buildNodes();
    document.getElementById('header-text').textContent = `FOUNDATION SECURE TERMINAL — ${CONFIG.version}`;
    bump('sessions');
    updatePrompt(); setStatus(true);
    setInterval(() => {
        const s = Math.floor((Date.now() - SESSION_START) / 1000), cpu = 8 + Math.floor(Math.random() * 20);
        const n = Math.round(cpu / 20);
        footer.textContent = `[${'▮'.repeat(n)}${'▯'.repeat(5 - n)}] CPU ${cpu}% · MEM 3.4 GB · UPTIME ${Math.floor(s / 3600)}h ${Math.floor(s % 3600 / 60)}m · ${state.node} · ${lvlLabel()}${TIME.machine ? ' · ' + fmtMsk() : ''}`;
    }, 2000);
    scheduleRandom(glitchEvent, 90000, 240000);
    scheduleRandom(nightEvent, 120000, 300000);
    saveState();
    boot().then(() => { checkAchievements(); checkStorageFill(); });
}
init();
