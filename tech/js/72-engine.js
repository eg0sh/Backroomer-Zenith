// ============================================================================
//                          ИГРОВОЙ ДВИЖОК (canvas)
//  Общая основа для maze, chase, snake и следующих игр.
//  geRun(cfg) запускает игру: цикл с фиксированным шагом логики и интерполяцией при отрисовке,
//  автопауза при потере фокуса, буфер ввода, свайпы и «плавающий» джойстик, кнопка паузы, режим левши,
//  вибрация, монитор кадров с предложением снизить нагрузку.
//  Цвета берутся из темы (CSS-переменные), символы всегда дублируют цвет.
// ============================================================================
const IS_TOUCH = () => ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);

// ---------- общие помощники ----------
function makeRng(seed) {
    const f = mulberry32(typeof seed === 'number' ? seed >>> 0 : hashStr(String(seed)));
    const r = { f, ri:(a, b) => a + Math.floor(f() * (b - a + 1)), pick:arr => arr[Math.floor(f() * arr.length)],
        shuffle(arr) { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(f() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; },
        chance:p => f() < p };
    return r;
}
class Heap {                                    // двоичная куча по ключу
    constructor() { this.a = []; }
    get size() { return this.a.length; }
    push(k, v) { const a = this.a; a.push([k, v]); let i = a.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (a[p][0] <= a[i][0]) break; [a[p], a[i]] = [a[i], a[p]]; i = p; } }
    pop() { const a = this.a, top = a[0], last = a.pop(); if (a.length) { a[0] = last; let i = 0; for (;;) { let l = 2 * i + 1, r = l + 1, m = i; if (l < a.length && a[l][0] < a[m][0]) m = l; if (r < a.length && a[r][0] < a[m][0]) m = r; if (m === i) break; [a[m], a[i]] = [a[i], a[m]]; i = m; } } return top; }
}
const DIRS4 = [[1, 0], [0, 1], [-1, 0], [0, -1]];
// Поле расстояний (BFS, не рекурсия). pass(i) — проходима ли клетка i = y*W+x; extra(i) — дополнительные соседи (телепорты).
function bfsField(W, H, pass, sources, extra, maxD) {
    const dist = new Int16Array(W * H).fill(-1), q = new Int32Array(W * H); let qh = 0, qt = 0;
    for (const s of sources) if (s >= 0 && pass(s)) { dist[s] = 0; q[qt++] = s; }
    while (qh < qt) {
        const i = q[qh++], x = i % W, y = (i / W) | 0, d = dist[i]; if (maxD !== undefined && d >= maxD) continue;
        for (let k = 0; k < 4; k++) {
            const nx = x + DIRS4[k][0], ny = y + DIRS4[k][1]; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
            const j = ny * W + nx; if (dist[j] === -1 && pass(j)) { dist[j] = d + 1; q[qt++] = j; }
        }
        if (extra) { const ex = extra(i); if (ex) for (const j of ex) if (dist[j] === -1 && pass(j)) { dist[j] = d + 1; q[qt++] = j; } }
    }
    return dist;
}
// A*: возвращает массив клеток от s до t (включая обе) или null.
function astar(W, H, pass, s, t, extra) {
    const g = new Float32Array(W * H).fill(Infinity), from = new Int32Array(W * H).fill(-1), H0 = new Heap(), tx = t % W, ty = (t / W) | 0;
    const hf = i => Math.abs((i % W) - tx) + Math.abs(((i / W) | 0) - ty);
    g[s] = 0; H0.push(hf(s), s); const closed = new Uint8Array(W * H);
    while (H0.size) {
        const [, i] = H0.pop(); if (closed[i]) continue; closed[i] = 1;
        if (i === t) { const path = [i]; let c = i; while (from[c] !== -1) { c = from[c]; path.push(c); } return path.reverse(); }
        const x = i % W, y = (i / W) | 0, nb = [];
        for (let k = 0; k < 4; k++) { const nx = x + DIRS4[k][0], ny = y + DIRS4[k][1]; if (nx >= 0 && ny >= 0 && nx < W && ny < H) nb.push(ny * W + nx); }
        if (extra) { const ex = extra(i); if (ex) nb.push(...ex); }
        for (const j of nb) { if (!pass(j) || closed[j]) continue; const ng = g[i] + 1; if (ng < g[j]) { g[j] = ng; from[j] = i; H0.push(ng + hf(j), j); } }
    }
    return null;
}
// Прямая видимость по Брезенхэму: промежуточные клетки не должны быть стенами. isWall(x,y) -> bool
function losClear(x0, y0, x1, y1, isWall) {
    const tx = x1, ty = y1; let dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1, e = dx - dy, x = x0, y = y0;
    for (;;) {
        if (x === tx && y === ty) return true;
        if ((x !== x0 || y !== y0) && isWall(x, y)) return false;
        const e2 = 2 * e; if (e2 > -dy) { e -= dy; x += sx; } if (e2 < dx) { e += dx; y += sy; }
    }
}

// ---------- цвета темы ----------
function geTheme() {
    const cs = getComputedStyle(terminal), g = (v, d) => (cs.getPropertyValue(v).trim() || d);
    return { fg:g('--fg', '#33ff66'), dim:g('--fg-dim', '#1f8a3a'), bg:g('--bg-term', '#04100a'), ok:g('--ok', '#33ff66'), warn:g('--warn', '#e8b730'), err:g('--err', '#ff5544') };
}
const GE_HUES = ['#e69f00', '#56b4e9', '#009e73', '#f0e442', '#d55e00', '#cc79a7'];       // палитра Окабе—Ито: различима при цветовой слепоте
const GE_KEYMAP = { 'ц':'w', 'ф':'a', 'ы':'s', 'в':'d', 'й':'q', 'з':'p', 'у':'e', 'к':'r', 'а':'f' };
const GE_DIRK = { arrowup:[0, -1], w:[0, -1], arrowdown:[0, 1], s:[0, 1], arrowleft:[-1, 0], a:[-1, 0], arrowright:[1, 0], d:[1, 0] };

// ---------- запуск игры ----------
// cfg: { name, title, aspect, viewCols, step, update(dt,G), draw(ctx,G,alpha), onKey?(k,e,G), onTap?(x,y,G), onButton?(id,G),
//        buttons?:[{id,label}], onLowFps?(G), onQuit?(G), noPauseKey?, dirMode:'queue'|'held' }
function geRun(cfg) {
    const wrap = document.createElement('div'); wrap.className = 'gamewrap'; wrap.dataset.game = cfg.name;
    const canvas = document.createElement('canvas'); canvas.className = 'gamecanvas'; canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', cfg.title || cfg.name);
    wrap.appendChild(canvas); output.appendChild(wrap);
    const avail = Math.max(260, Math.min(output.clientWidth - 12, cfg.maxW || 900)), W = Math.round(avail);
    const H = Math.round(Math.max(220, Math.min(W * (cfg.aspect || .62), (window.innerHeight || 700) * .62)));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
    const ctx = canvas.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const G = { cfg, w:W, h:H, dpr, ctx, T:geTheme(), canvas, wrap, paused:false, over:false, held:{ x:0, y:0 }, turnQ:[], keys:new Set(), t:0, frames:0, fps:60, drawMs:0,
        joy:{ on:false, ax:0, ay:0, x:0, y:0, id:null, dx:0, dy:0 }, cam:{ x:0, y:0 }, banner:null, lowSince:0, offered:false, assist:!!state.settings.gameAssist, reduce:reduceMotion() };
    const left = !!state.settings.leftHand; G.hudX = left ? 8 : 78;
    // кнопки паузы и выхода
    const bar = document.createElement('div'); bar.className = 'gamebar' + (left ? ' left' : '');
    const mkBtn = (txt, label, fn, cls) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'gbtn ' + (cls || ''); b.textContent = txt; b.setAttribute('aria-label', label); b.addEventListener('pointerdown', e => { e.stopPropagation(); }); b.addEventListener('click', e => { e.stopPropagation(); fn(); }); b.tabIndex = -1; return b; };
    bar.appendChild(mkBtn('❚❚', 'Пауза', () => G.togglePause())); bar.appendChild(mkBtn('✕', 'Выход', () => G.quit()));
    wrap.appendChild(bar);
    const acts = document.createElement('div'); acts.className = 'gameacts' + (left ? ' right' : '');
    (cfg.buttons || []).forEach(bt => acts.appendChild(mkBtn(bt.label, bt.title || bt.id, () => { if (!G.paused && !G.over) cfg.onButton && cfg.onButton(bt.id, G); }, 'big')));
    if (cfg.buttons && cfg.buttons.length) wrap.appendChild(acts);

    // ввод
    const dirNow = () => { const k = [...G.keys].reverse().find(x => GE_DIRK[x]); return k ? GE_DIRK[k] : null; };
    const pushTurn = (dx, dy) => { const q = G.turnQ; if (q.length && q[q.length - 1][0] === dx && q[q.length - 1][1] === dy) return; q.push([dx, dy]); if (q.length > 3) q.shift(); };
    G.takeTurn = () => G.turnQ.shift() || null;
    G.heldDir = () => { const k = dirNow(); if (k) return { x:k[0], y:k[1] }; if (G.joy.on && (G.joy.dx || G.joy.dy)) return { x:G.joy.dx, y:G.joy.dy }; return { x:0, y:0 }; };
    G.togglePause = () => { if (G.over) return; G.paused = !G.paused; if (!G.paused) { lastT = performance.now(); } };
    G.vibrate = ms => vibrate(ms);
    G.offer = (text, fn) => { G.banner = { text, fn, until: performance.now() + 9000 }; };
    G.quit = () => { if (G.over) return; if (cfg.onQuit) cfg.onQuit(G); else G.end('Выход.'); };
    // завершение: оставляем последний кадр на экране, печатаем итог
    G.end = (lines, cls) => {
        if (G.over) return; G.over = true; cleanup(); cfg.draw(ctx, G, 1); bar.remove(); acts.remove();
        const arr = Array.isArray(lines) ? lines : [lines]; arr.filter(Boolean).forEach((l, i) => print(l, i === 0 && cls ? cls : (i === 0 ? '' : 'dim')));
        const g = state.game; if (g && g.engine === G) { state.game = null; updatePrompt(); flushAchLines(); saveState(); checkAchievements(); input.focus(); }
    };
    const keyDown = e => {
        let k = e.key.length === 1 ? e.key.toLowerCase() : e.key.toLowerCase(); k = GE_KEYMAP[k] || k;
        if (k === 'escape' || k === 'q') { G.quit(); return; }
        if (k === 'p' && !cfg.noPauseKey) { G.togglePause(); return; }
        if (G.paused) { if (k === ' ' || k === 'enter' || GE_DIRK[k]) G.togglePause(); return; }
        if (G.banner && k === 'r') { const b = G.banner; G.banner = null; b.fn && b.fn(); return; }
        if (GE_DIRK[k]) { G.keys.add(k); if (!e.repeat) { pushTurn(GE_DIRK[k][0], GE_DIRK[k][1]); } return; }
        if (cfg.onKey) cfg.onKey(k, e, G);
    };
    const keyUp = e => { let k = e.key.toLowerCase(); k = GE_KEYMAP[k] || k; G.keys.delete(k); };
    const blurPause = () => { if (!G.paused && !G.over) { G.paused = true; } };
    const visPause = () => { if (document.hidden) blurPause(); };
    document.addEventListener('keyup', keyUp); window.addEventListener('blur', blurPause); document.addEventListener('visibilitychange', visPause);
    // касание: свайп и плавающий джойстик
    const R = 46, DEAD = 14;
    const local = e => { const r = canvas.getBoundingClientRect(); return { x:(e.clientX - r.left) * (W / r.width), y:(e.clientY - r.top) * (H / r.height) }; };
    let downAt = 0, downPos = null, moved = false;
    canvas.style.touchAction = 'none';
    canvas.addEventListener('pointerdown', e => {
        e.stopPropagation(); if (G.over) return;
        const p = local(e); downAt = performance.now(); downPos = p; moved = false;
        if (e.pointerType === 'mouse') { input.focus({ preventScroll:true }); }
        if (G.paused) { G.togglePause(); return; }
        if (G.banner && p.y > H - 46) { const b = G.banner; G.banner = null; b.fn && b.fn(); return; }
        if (e.pointerType !== 'mouse') { G.joy = { on:true, ax:p.x, ay:p.y, x:p.x, y:p.y, id:e.pointerId, dx:0, dy:0 }; try { canvas.setPointerCapture(e.pointerId); } catch (x) {} }
    });
    canvas.addEventListener('pointermove', e => {
        const j = G.joy; if (!j.on || j.id !== e.pointerId) return;
        const p = local(e); j.x = p.x; j.y = p.y; let dx = j.x - j.ax, dy = j.y - j.ay; const d = Math.hypot(dx, dy);
        if (d > R) { j.ax += dx / d * (d - R); j.ay += dy / d * (d - R); dx = j.x - j.ax; dy = j.y - j.ay; }
        if (d > DEAD) moved = true;
        let nx = 0, ny = 0; if (Math.hypot(dx, dy) > DEAD) { if (Math.abs(dx) > Math.abs(dy)) nx = Math.sign(dx); else ny = Math.sign(dy); }
        if (nx !== j.dx || ny !== j.dy) { j.dx = nx; j.dy = ny; if (nx || ny) pushTurn(nx, ny); }
    });
    const up = e => { const j = G.joy; if (j.on && j.id === e.pointerId) { j.on = false; j.dx = 0; j.dy = 0; } if (!moved && downPos && performance.now() - downAt < 300 && !G.over && !G.paused && cfg.onTap) cfg.onTap(downPos.x, downPos.y, G); downPos = null; };
    canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
    wrap.addEventListener('click', e => e.stopPropagation());            // касание поля не возвращает фокус в терминал (иначе всплывает клавиатура)
    const dropKb = () => { if (IS_TOUCH() && state.game && state.game.engine === G) input.blur(); }; dropKb(); setTimeout(dropKb, 60); setTimeout(dropKb, 300);   // на телефоне клавиатура мешает: убираем фокус с поля

    // цикл
    const step = cfg.step || 1 / 60; let acc = 0, lastT = performance.now(), raf = 0, fpsAcc = 0, fpsN = 0;
    const cleanup = () => { cancelAnimationFrame(raf); document.removeEventListener('keyup', keyUp); window.removeEventListener('blur', blurPause); document.removeEventListener('visibilitychange', visPause); };
    const frame = now => {
        const g = state.game;
        if (G.over) return;
        if (!g || g.engine !== G) { cleanup(); G.over = true; bar.remove(); acts.remove(); return; }
        raf = requestAnimationFrame(frame);
        let dt = Math.min(.25, (now - lastT) / 1000); lastT = now;
        if (!G.paused) {
            acc += dt; let n = 0;
            while (acc >= step && n++ < 6) { cfg.update(step, G); G.t += step; acc -= step; if (G.over) return; }
            if (n >= 6) acc = 0;
            // монитор кадров
            fpsAcc += dt; fpsN++; if (dt > 0) { PERF.frames.push(dt * 1000); if (PERF.frames.length > 900) PERF.frames.shift(); }
            if (fpsAcc >= 1) {
                G.fps = fpsN / fpsAcc; fpsAcc = 0; fpsN = 0;
                if (G.fps < 24) { G.lowSince++; if (G.lowSince >= 4 && !G.offered && cfg.onLowFps) { G.offered = true; cfg.onLowFps(G); } } else G.lowSince = 0;
            }
        }
        const t0 = performance.now(); cfg.draw(ctx, G, G.paused ? 0 : acc / step); G.drawMs = G.drawMs * .9 + (performance.now() - t0) * .1;
        drawOverlay(ctx, G);
        G.frames++;
    };
    function drawOverlay(c, G2) {
        const T = G2.T;
        if (G2.joy.on) { c.save(); c.globalAlpha = .25; c.strokeStyle = T.fg; c.lineWidth = 2; c.beginPath(); c.arc(G2.joy.ax, G2.joy.ay, R, 0, 7); c.stroke(); c.globalAlpha = .5; c.fillStyle = T.fg; c.beginPath(); c.arc(G2.joy.x, G2.joy.y, 14, 0, 7); c.fill(); c.restore(); }
        if (G2.banner) {
            if (performance.now() > G2.banner.until) G2.banner = null;
            else { c.save(); c.fillStyle = 'rgba(0,0,0,.78)'; c.fillRect(0, G2.h - 42, G2.w, 42); c.fillStyle = T.warn; c.font = '14px monospace'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(G2.banner.text + '  [R / коснитесь]', G2.w / 2, G2.h - 21); c.restore(); }
        }
        if (G2.paused) { c.save(); c.fillStyle = 'rgba(0,0,0,.6)'; c.fillRect(0, 0, G2.w, G2.h); c.fillStyle = T.fg; c.font = 'bold 28px monospace'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('ПАУЗА', G2.w / 2, G2.h / 2 - 12); c.font = '14px monospace'; c.fillStyle = T.dim; c.fillText('Пробел, касание или P — продолжить · Q — выход', G2.w / 2, G2.h / 2 + 18); c.restore(); }
    }
    const g = { name:cfg.name, prompt:'', engine:G, onKey:keyDown, cancel() { G.over = true; cleanup(); cfg.onCancel && cfg.onCancel(G); bar.remove(); acts.remove(); } };
    startGame(g);
    raf = requestAnimationFrame(t => { lastT = t; frame(t); });
    return G;
}

// ---------- камера и мини-карта ----------
// Центрирует камеру на (px,py) в пикселях мира; границы мира не выходят за край.
function geCamera(G, px, py, worldW, worldH, smooth = true) {
    const tx = Math.max(0, Math.min(worldW - G.w, px - G.w / 2)), ty = Math.max(0, Math.min(worldH - G.h, py - G.h / 2));
    const tgtX = worldW <= G.w ? (worldW - G.w) / 2 : tx, tgtY = worldH <= G.h ? (worldH - G.h) / 2 : ty;
    if (!smooth || !G.camInit) { G.cam.x = tgtX; G.cam.y = tgtY; G.camInit = true; } else { G.cam.x += (tgtX - G.cam.x) * .18; G.cam.y += (tgtY - G.cam.y) * .18; }
}
// Статичный слой мини-карты: colorFn(x,y) -> цвет или null
function geMiniLayer(w, h, colorFn, scale = 2) {
    const c = document.createElement('canvas'); c.width = w * scale; c.height = h * scale; const x = c.getContext('2d');
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const col = colorFn(i, j); if (col) { x.fillStyle = col; x.fillRect(i * scale, j * scale, scale, scale); } }
    return { c, w, h, scale };
}
function geDrawMini(ctx, L, x, y, maxW, maxH, markers, view) {
    const k = Math.min(maxW / (L.w * L.scale), maxH / (L.h * L.scale)), dw = L.w * L.scale * k, dh = L.h * L.scale * k;
    ctx.save(); ctx.globalAlpha = .85; ctx.fillStyle = 'rgba(0,0,0,.65)'; ctx.fillRect(x - 2, y - 2, dw + 4, dh + 4); ctx.globalAlpha = .9; ctx.drawImage(L.c, x, y, dw, dh);
    const sx = dw / L.w, sy = dh / L.h;
    (markers || []).forEach(m => { ctx.fillStyle = m.color; ctx.fillRect(x + m.x * sx - 1, y + m.y * sy - 1, Math.max(3, sx), Math.max(3, sy)); });
    if (view) { ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 1; ctx.strokeRect(x + view.x * sx, y + view.y * sy, view.w * sx, view.h * sy); }
    ctx.restore();
}
function geText(ctx, s, x, y, size, color, align = 'center', bold = false) { ctx.font = (bold ? 'bold ' : '') + size + 'px monospace'; ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.fillText(s, x, y); }

// ---------- рекорды (Э5-5) ----------
// Личные лучшие результаты по ключу game:mode, топ-5; для времени «меньше — лучше» передайте low:true.
function recordScore(game, mode, label, value, low) {
    const S = (state.x.scores = state.x.scores || {}), key = game + ':' + mode, arr = (S[key] = S[key] || { label, low:!!low, list:[] });
    const R2 = (state.x.records = state.x.records || {}), prev = R2[key] ? R2[key].value : undefined;
    arr.label = label; arr.low = !!low; arr.list.push({ v:value, at:Date.now() });
    arr.list.sort((a, b) => low ? a.v - b.v : b.v - a.v); arr.list = arr.list.slice(0, 5);
    R2[key] = { label, value:arr.list[0].v }; saveState();
    return prev === undefined || (low ? value < prev : value > prev);
}
