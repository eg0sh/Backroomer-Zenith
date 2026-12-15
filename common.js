/* ============================================================
   common.js — общие функции Zenith
   Подключать ПОСЛЕ data.js:
     <script src="data.js"></script>
     <script src="common.js"></script>
   ============================================================ */

// ===== ТЕМЫ =====
const FALLBACK_THEMES = [
    { id: 'dark', label: 'Тёмная', color: '#141c28' },
    { id: 'light', label: 'Светлая', color: '#f0f4f8' },
    { id: 'gold', label: 'Золотая', color: '#2a1f0e' },
    { id: 'blue', label: 'Синяя', color: '#0a1628' },
    { id: 'green', label: 'Зелёная', color: '#0a1a12' },
    { id: 'purple', label: 'Фиолетовая', color: '#1a0a2a' },
    { id: 'red', label: 'Красная', color: '#2a0a0a' },
    { id: 'eyecare', label: 'Защита глаз', color: '#d9d9d9' },
    { id: 'cyberpunk', label: 'Киберпанк', color: '#0a0010' },
    { id: 'graphic', label: 'Графическая', color: '#f5f5f5' },
    { id: 'matrix', label: 'Матрица', color: '#001000' },
    { id: 'space', label: 'Космос', color: '#0a0a2a' },
    { id: 'retro', label: 'Ретро', color: '#f0e8d0' }
];

function getThemes() {
    return (typeof DATA !== 'undefined' && Array.isArray(DATA.themes) && DATA.themes.length)
        ? DATA.themes : FALLBACK_THEMES;
}

let currentTheme = 'dark';
try { currentTheme = localStorage.getItem('arion-theme') || 'dark'; } catch (e) {}

function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    try { localStorage.setItem('arion-theme', theme); } catch (e) {}
    currentTheme = theme;
    // Страница может объявить window.onThemeChange, чтобы перерисовать графики и т.п.
    if (typeof window.onThemeChange === 'function') window.onThemeChange(theme);
}

function openThemeModal() {
    const overlay = document.getElementById('themeModalOverlay');
    const c = document.getElementById('themeOptions');
    c.innerHTML = '';
    getThemes().forEach(t => {
        const div = document.createElement('div');
        div.className = 'theme-option' + (t.id === currentTheme ? ' active' : '');
        div.innerHTML = `<div class="color-preview" style="background:${t.color};"></div>${escapeHtml(t.label)}`;
        div.addEventListener('click', () => { applyTheme(t.id); overlay.classList.remove('active'); });
        c.appendChild(div);
    });
    overlay.classList.add('active');
    document.getElementById('themeModalClose').focus();
}

// ===== ХЕЛПЕРЫ =====
function escapeHtml(s) {
    return String(s == null ? '' : s)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;')
        .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function parseDate(str) {
    if (!str) return null;
    const d = new Date(str);
    return isNaN(d.getTime()) ? null : d;
}

function formatDate(str) {
    if (!str) return '—';
    const d = parseDate(str);
    if (!d) return str;
    return d.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

function getStatusInfo(pct) {
    if (pct >= 100) return { status: 'done', label: 'Завершён' };
    if (pct > 0) return { status: 'active', label: 'В процессе' };
    return { status: 'pending', label: 'Не начат' };
}

function getProgress(arr) {
    if (!arr.length) return 0;
    return Math.round(arr.reduce((a, s) => a + s.pct, 0) / arr.length);
}

// Честная проверка «всё на 100%» (getProgress округляет: 99.6 → 100)
function isDone(arr) {
    return arr.length > 0 && arr.every(s => s.pct >= 100);
}

function calcForecast(sub, now) {
    if (!sub.startDate || sub.pct <= 0 || sub.pct >= 100) return null;
    const start = parseDate(sub.startDate);
    if (!start) return null;
    const elapsed = (now - start) / 86400000;
    if (elapsed <= 0) return null;
    const rate = sub.pct / elapsed;
    if (rate <= 0) return null;
    return new Date(now.getTime() + ((100 - sub.pct) / rate) * 86400000);
}

/**
 * Собирает все «листовые» подэтапы из любого узла DATA.<проект>,
 * не зная его точной структуры. Подэтап = объект с id, name и числовым pct.
 * Если у объекта есть вложенные подэтапы, берутся они, а не он сам.
 * Один и тот же объект (например, в parts и в surfacePhases) считается один раз.
 */
function collectLeaves(node, seen, out) {
    seen = seen || new Set();
    out = out || [];
    if (!node || typeof node !== 'object' || seen.has(node)) return out;
    seen.add(node);
    if (Array.isArray(node)) {
        node.forEach(n => collectLeaves(n, seen, out));
        return out;
    }
    const before = out.length;
    Object.keys(node).forEach(k => {
        if (k === 'dependencies') return;
        const v = node[k];
        if (v && typeof v === 'object') collectLeaves(v, seen, out);
    });
    const hasChildLeaves = out.length > before;
    if (!hasChildLeaves && typeof node.pct === 'number' && node.id != null && typeof node.name === 'string') {
        out.push(node);
    }
    return out;
}

// Ключ в DATA без учёта регистра: findKey(DATA, 'solaris') найдёт DATA.Solaris
function findKey(obj, key) {
    if (!obj) return null;
    const k = Object.keys(obj).find(x => x.toLowerCase() === key.toLowerCase());
    return k ? obj[k] : null;
}

// ===== ОБЩАЯ ИНИЦИАЛИЗАЦИЯ (шапка, время, окно тем) =====
function initCommonUI() {
    applyTheme(currentTheme);

    const timeEl = document.getElementById('headerTime');
    function updateTime() {
        if (!timeEl) return;
        timeEl.textContent = new Date().toLocaleString('ru-RU', {
            day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'
        });
    }
    updateTime();
    setInterval(updateTime, 60000);

    const toggle = document.getElementById('themeToggle');
    const overlay = document.getElementById('themeModalOverlay');
    if (toggle) toggle.addEventListener('click', openThemeModal);
    if (overlay) {
        document.getElementById('themeModalClose').addEventListener('click', () => overlay.classList.remove('active'));
        overlay.addEventListener('click', e => { if (e.target === overlay) overlay.classList.remove('active'); });
    }
    document.addEventListener('keydown', e => {
        if (e.key === 'Escape' && overlay) overlay.classList.remove('active');
    });
}
