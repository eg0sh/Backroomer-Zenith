// ============================================================================
//  Загрузка сохранения (после utils: нужен hashStr) и подключение домашней папки ~
// ============================================================================
loadAll();
(function fixX() {
    const d = defaultX();
    ['decrypted','mailRead','nodesFound','nodesVisited','ciphers','dash','themes','compare','journal','helpSections'].forEach(k => { if (!Array.isArray(state.x[k])) state.x[k] = d[k]; });
    if (typeof state.x.level !== 'number') state.x.level = 0;
    if (!state.x.home || state.x.home.type !== 'dir' || typeof state.x.home.children !== 'object') state.x.home = defaultHome();
    if (!THEMES.some(t => t.id === state.theme)) state.theme = CONFIG.defaultTheme;
    if (!Array.isArray(state.history)) state.history = [];
    if (!state.x.aliases || typeof state.x.aliases !== 'object') state.x.aliases = {};
    if (!state.x.records || typeof state.x.records !== 'object') state.x.records = {};
    if (!state.x.scores || typeof state.x.scores !== 'object') state.x.scores = {};
})();
// подключаем домашнюю папку к корню ZENITH-01: /home/guest
FILESYSTEM.children.home = D({ guest: state.x.home });

