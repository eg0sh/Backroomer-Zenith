// ============================================================================
//                          ЛАБИРИНТ 2.0
//  Генерация итеративная (без рекурсии): Prim и Growing Tree, затем пробиваются стены (петли),
//  выход выбирается среди самых дальних клеток, лабиринты с «очевидной рекой» отбраковываются.
//  Размеры уровней — в MAZE_LEVELS (в клетках; плиточное поле вдвое больше + стены). МЕНЯЙТЕ ЗДЕСЬ.
// ============================================================================
const MAZE_LEVELS = [
    { cw:10, ch:7,  algo:'prim', braid:.30, loops:.020, decoys:0, maps:0, bats:0, keys:0, oneway:0, secret:0, fog:false },
    { cw:14, ch:9,  algo:'prim', braid:.35, loops:.025, decoys:1, maps:1, bats:0, keys:0, oneway:0, secret:0, fog:false },
    { cw:18, ch:11, algo:'tree', bias:.55, braid:.40, loops:.030, decoys:2, maps:1, bats:2, keys:1, oneway:0, secret:0, fog:true },
    { cw:24, ch:14, algo:'tree', bias:.60, braid:.45, loops:.035, decoys:3, maps:2, bats:3, keys:2, oneway:3, secret:0, fog:true },
    { cw:30, ch:18, algo:'tree', bias:.65, braid:.50, loops:.040, decoys:4, maps:2, bats:4, keys:2, oneway:5, secret:3, fog:true }
];
const T_FLOOR = 0, T_WALL = 1, T_DOOR = 2, T_ONEWAY = 3, T_SECRET = 4;
const MAZE_QUALITY = { deadMin:.04, deadMax:.28, juncMin:.09, decMinDiv:12, riverMax:.55, pathMin:.06, pathMax:.55 };

// Параметры уровня по номеру (для бесконечного режима рост сложности после 5 уровня)
function mazeLevelCfg(n) {
    if (n <= 5) return MAZE_LEVELS[n - 1];
    const b = MAZE_LEVELS[4], k = Math.min(n - 5, 8);
    return Object.assign({}, b, { cw:Math.min(44, b.cw + k * 2), ch:Math.min(26, b.ch + k), bats:b.bats + (k >> 1), keys:2, oneway:b.oneway + k, secret:b.secret + (k >> 1) });
}
function carveMaze(cfg, rng) {
    const { cw, ch } = cfg, W = cw * 2 + 1, H = ch * 2 + 1, t = new Uint8Array(W * H).fill(T_WALL);
    const cellIdx = (cx, cy) => (cy * 2 + 1) * W + (cx * 2 + 1), vis = new Uint8Array(cw * ch);
    const zones = []; for (let z = 0; z < cfg.decoys; z++) { const zw = rng.ri(4, Math.max(5, cw >> 1)), zh = rng.ri(3, Math.max(4, ch >> 1)); zones.push({ x:rng.ri(0, cw - zw), y:rng.ri(0, ch - zh), w:zw, h:zh }); }
    const inZone = (cx, cy) => zones.some(z => cx >= z.x && cx < z.x + z.w && cy >= z.y && cy < z.y + z.h);
    const sx = rng.ri(0, cw - 1), sy = rng.ri(0, ch - 1); vis[sy * cw + sx] = 1; t[cellIdx(sx, sy)] = T_FLOOR;
    if (cfg.algo === 'prim') {
        const fr = []; const addF = (cx, cy) => { for (const [dx, dy] of DIRS4) { const nx = cx + dx, ny = cy + dy; if (nx >= 0 && ny >= 0 && nx < cw && ny < ch && !vis[ny * cw + nx]) fr.push([cx, cy, nx, ny]); } };
        addF(sx, sy);
        while (fr.length) {
            const k = rng.ri(0, fr.length - 1), [cx, cy, nx, ny] = fr[k]; fr[k] = fr[fr.length - 1]; fr.pop();
            if (vis[ny * cw + nx]) continue; vis[ny * cw + nx] = 1; t[cellIdx(nx, ny)] = T_FLOOR; t[(cy * 2 + 1 + (ny - cy)) * W + (cx * 2 + 1 + (nx - cx))] = T_FLOOR; addF(nx, ny);
        }
    } else {
        const list = [[sx, sy, -1]];
        while (list.length) {
            const pick = rng.chance(cfg.bias) ? list.length - 1 : rng.ri(0, list.length - 1), [cx, cy, pd] = list[pick];
            const opts = DIRS4.map((d, di) => [d, di]).filter(([d]) => { const nx = cx + d[0], ny = cy + d[1]; return nx >= 0 && ny >= 0 && nx < cw && ny < ch && !vis[ny * cw + nx]; });
            if (!opts.length) { list[pick] = list[list.length - 1]; list.pop(); continue; }
            const straight = inZone(cx, cy) ? .93 : .45;
            let ch2 = opts.find(([, di]) => di === pd && rng.chance(straight)) || opts[rng.ri(0, opts.length - 1)];
            const [d, di] = ch2, nx = cx + d[0], ny = cy + d[1]; vis[ny * cw + nx] = 1; t[cellIdx(nx, ny)] = T_FLOOR; t[(cy * 2 + 1 + d[1]) * W + (cx * 2 + 1 + d[0])] = T_FLOOR; list.push([nx, ny, di]);
        }
    }
    return { W, H, t, cw, ch, cellIdx };
}
const openN = (m, ci) => { let n = 0; const x = ci % m.W, y = (ci / m.W) | 0; for (const [dx, dy] of DIRS4) if (m.t[(y + dy) * m.W + x + dx] !== T_WALL) n++; return n; };
function braidMaze(m, cfg, rng) {
    const { W, H, cw, ch, t } = m, opened = [];
    // 1) убираем часть тупиков, пробивая стену к соседней клетке
    for (let cy = 0; cy < ch; cy++) for (let cx = 0; cx < cw; cx++) {
        const ci = m.cellIdx(cx, cy); if (openN(m, ci) !== 1 || !rng.chance(cfg.braid)) continue;
        const opts = DIRS4.filter(([dx, dy]) => { const nx = cx + dx, ny = cy + dy; return nx >= 0 && ny >= 0 && nx < cw && ny < ch && t[(cy * 2 + 1 + dy) * W + cx * 2 + 1 + dx] === T_WALL; });
        if (opts.length) { const [dx, dy] = rng.pick(opts), wi = (cy * 2 + 1 + dy) * W + cx * 2 + 1 + dx; t[wi] = T_FLOOR; opened.push(wi); }
    }
    // 2) случайные петли
    const inner = []; for (let cy = 0; cy < ch; cy++) for (let cx = 0; cx < cw; cx++) { if (cx + 1 < cw) inner.push((cy * 2 + 1) * W + cx * 2 + 2); if (cy + 1 < ch) inner.push((cy * 2 + 2) * W + cx * 2 + 1); }
    inner.forEach(wi => { if (t[wi] === T_WALL && rng.chance(cfg.loops)) { t[wi] = T_FLOOR; opened.push(wi); } });
    m.opened = opened;
}
// Граф клеток: соседи по открытым проходам (учитывает только пол; двери и односторонние добавляются позже)
function mazeCells(m) { const cells = []; for (let cy = 0; cy < m.ch; cy++) for (let cx = 0; cx < m.cw; cx++) cells.push(m.cellIdx(cx, cy)); return cells; }
function mazeMetrics(m, start, exit) {
    const W = m.W, cells = mazeCells(m), pass = i => m.t[i] === T_FLOOR;
    const dist = bfsField(W, m.H, pass, [start]);
    let dead = 0, junc = 0; cells.forEach(c => { const n = openN(m, c); if (n === 1) dead++; else if (n >= 3) junc++; });
    // путь выход → старт по убыванию расстояния
    const path = [exit]; let cur = exit;
    while (cur !== start) { const x = cur % W, y = (cur / W) | 0; let nxt = -1; for (const [dx, dy] of DIRS4) { const j = (y + dy) * W + x + dx; if (pass(j) && dist[j] === dist[cur] - 1) { nxt = j; break; } } if (nxt < 0) break; cur = nxt; path.push(cur); }
    path.reverse();
    const pc = path.filter(i => ((i % W) & 1) && ((((i / W) | 0)) & 1));   // только центры клеток
    let decisions = 0, run = 0, maxRun = 0;
    pc.forEach((c, k) => { const n = openN(m, c); if (k > 0 && k < pc.length - 1 && n >= 3) decisions++; if (n === 2) { run++; maxRun = Math.max(maxRun, run); } else run = 0; });
    return { cells:cells.length, dead:dead / cells.length, junc:junc / cells.length, decisions, pathCells:pc.length, pathFrac:pc.length / cells.length, river:pc.length ? maxRun / pc.length : 1, dist, path };
}
function mazeOk(mt) {
    const Q = MAZE_QUALITY; return mt.dead >= Q.deadMin && mt.dead <= Q.deadMax && mt.junc >= Q.juncMin && mt.decisions >= Math.max(3, Math.floor(mt.pathCells / Q.decMinDiv)) && mt.river <= Q.riverMax && mt.pathFrac >= Q.pathMin && mt.pathFrac <= Q.pathMax;
}
// Полная генерация: возвращает лабиринт со всеми предметами и метриками. attempts — сколько раз пришлось перегенерировать.
function genMaze(level, seed) {
    const cfg = mazeLevelCfg(level); let attempt = 0, m, mt, start, exit, rng;
    for (; attempt < 60; attempt++) {
        rng = makeRng(seed + ':' + attempt);
        m = carveMaze(cfg, rng); braidMaze(m, cfg, rng);
        const cells = mazeCells(m); start = rng.pick(cells);
        const d0 = bfsField(m.W, m.H, i => m.t[i] === T_FLOOR, [start]);
        const sorted = cells.slice().sort((a, b) => d0[b] - d0[a]), far = sorted.slice(0, Math.max(3, Math.floor(cells.length * .06)));
        exit = rng.pick(far); mt = mazeMetrics(m, start, exit);
        if (!mazeOk(mt) && attempt < 40) continue;
        m.start = start; m.exit = exit; m.metrics = mt; m.attempts = attempt; m.cfg = cfg; m.level = level; m.items = new Map(); m.aux = new Uint8Array(m.W * m.H);
        placeMazeItems(m, cfg, rng); m.ref = solveMazeMoves(m);
        if (m.ref > 0) return m;                                     // принимаем только решаемый
    }
    m.items = new Map(); m.t.forEach((v, i) => { if (v === T_DOOR || v === T_ONEWAY) m.t[i] = T_FLOOR; }); m.ref = solveMazeMoves(m); return m;   // запасной вариант без дверей
}
function placeMazeItems(m, cfg, rng) {
    const W = m.W, cells = mazeCells(m), used = new Set([m.start, m.exit]), opened = rng.shuffle(m.opened.filter(i => m.t[i] === T_FLOOR));
    // односторонние двери и тайные проходы — только на пробитых стенах (петлях): связность в обе стороны сохраняется
    let ow = 0; for (const wi of opened) { if (ow >= cfg.oneway) break; const horiz = m.t[wi - 1] !== T_WALL && m.t[wi + 1] !== T_WALL; m.t[wi] = T_ONEWAY; m.aux[wi] = horiz ? (rng.chance(.5) ? 0 : 2) : (rng.chance(.5) ? 1 : 3); ow++; }
    let sc = 0; for (const wi of opened) { if (sc >= cfg.secret) break; if (m.t[wi] === T_FLOOR) { m.t[wi] = T_SECRET; sc++; } }
    if (!mazeStrong(m)) { m.t.forEach((v, i) => { if (v === T_ONEWAY) m.t[i] = T_FLOOR; }); }
    // двери только на «мостах» маршрута, где пол не обойти; каждая дверь ставится, только если для неё нашёлся достижимый ключ
    const path = bfsPath(m, m.start, m.exit).filter(i => ((i % W) & 1) && ((((i / W) | 0)) & 1) && i !== m.start && i !== m.exit);
    const cuts = path.filter(c => { const blocked = bfsField(W, m.H, i => i !== c && m.t[i] !== T_WALL, [m.start]); return blocked[m.exit] === -1; });
    const want = Math.min(cfg.keys, cuts.length); let nextId = 1;
    for (let k = 0; k < want; k++) {
        const target = Math.floor((k + 1) * cuts.length / (want + 1)), order = cuts.map((c, ix) => [Math.abs(ix - target), c]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
        for (const c of order) {
            if (m.t[c] !== T_FLOOR || [...m.items.values()].length > 99) continue;
            m.t[c] = T_DOOR; m.aux[c] = nextId;
            const heldKeys = (1 << nextId) - 2;                                           // ключи всех прежних дверей уже в руках
            const und = bfsField(W, m.H, i => m.t[i] !== T_WALL && !(m.t[i] === T_DOOR && m.aux[i] >= nextId), [m.start]), dir = mazeReach(m, heldKeys);
            const cand = cells.filter(i => und[i] > 6 && dir[i] && !used.has(i) && m.t[i] === T_FLOOR), dead = cand.filter(i => openN(m, i) === 1);
            if (!cand.length) { m.t[c] = T_FLOOR; m.aux[c] = 0; continue; }
            const pos = rng.pick(dead.length ? dead : cand); used.add(pos); m.items.set(pos, { type:'key', id:nextId }); nextId++; break;
        }
    }
    const free = () => { const c = cells.filter(i => !used.has(i) && m.t[i] === T_FLOOR); return rng.pick(c); };
    for (let i = 0; i < cfg.maps; i++) { const p = free(); used.add(p); m.items.set(p, { type:'map' }); }
    for (let i = 0; i < cfg.bats; i++) { const p = free(); used.add(p); m.items.set(p, { type:'bat' }); }
}
function bfsPath(m, s, t) { const W = m.W, dist = bfsField(W, m.H, i => m.t[i] !== T_WALL, [s]); if (dist[t] < 0) return []; const p = [t]; let c = t; while (c !== s) { const x = c % W, y = (c / W) | 0; let n = -1; for (const [dx, dy] of DIRS4) { const j = (y + dy) * W + x + dx; if (j >= 0 && j < m.t.length && m.t[j] !== T_WALL && dist[j] === dist[c] - 1) { n = j; break; } } if (n < 0) break; c = n; p.push(c); } return p.reverse(); }
// Правило перехода: дверь требует ключ, односторонняя пускает только по стрелке
function mazeCanEnter(m, to, dirIdx, keys) { const v = m.t[to]; if (v === T_WALL) return false; if (v === T_DOOR) return !!(keys & (1 << m.aux[to])); if (v === T_ONEWAY) return m.aux[to] === dirIdx; return true; }
// Направленная достижимость из старта при заданном наборе ключей (учитывает односторонние двери)
function mazeReach(m, keys) {
    const W = m.W, seen = new Uint8Array(W * m.H), q = [m.start]; seen[m.start] = 1;
    while (q.length) { const c = q.pop(), x = c % W, y = (c / W) | 0; for (let k = 0; k < 4; k++) { const j = (y + DIRS4[k][1]) * W + x + DIRS4[k][0]; if (j >= 0 && j < seen.length && !seen[j] && mazeCanEnter(m, j, k, keys)) { seen[j] = 1; q.push(j); } } }
    return seen;
}
// Всё ли достижимо из старта и достижим ли выход (направленные односторонние двери учтены), ключи не нужны
function mazeStrong(m) {
    const W = m.W, n = W * m.H, seen = new Uint8Array(n), q = [m.start]; seen[m.start] = 1;
    while (q.length) { const c = q.pop(), x = c % W, y = (c / W) | 0; for (let k = 0; k < 4; k++) { const j = (y + DIRS4[k][1]) * W + x + DIRS4[k][0]; if (!seen[j] && mazeCanEnter(m, j, k, 0xff)) { seen[j] = 1; q.push(j); } } }
    const cells = mazeCells(m).filter(i => m.t[i] === T_FLOOR); return seen[m.exit] === 1 && cells.every(c => seen[c]);
}
// Эталон: кратчайшее число ходов с учётом ключей (BFS по состояниям клетка × набор ключей)
function solveMazeMoves(m) {
    const W = m.W, N = W * m.H, kmax = 1 << 3, dist = new Int32Array(N * kmax).fill(-1), q = [];
    const startKeys = 0; dist[m.start * kmax + startKeys] = 0; q.push(m.start * kmax + startKeys);
    for (let h = 0; h < q.length; h++) {
        const s = q[h], c = (s / kmax) | 0, keys = s % kmax, x = c % W, y = (c / W) | 0, d = dist[s];
        if (c === m.exit) return d;
        for (let k = 0; k < 4; k++) {
            const j = (y + DIRS4[k][1]) * W + x + DIRS4[k][0]; if (j < 0 || j >= N || !mazeCanEnter(m, j, k, keys)) continue;
            let nk = keys; const it = m.items.get(j); if (it && it.type === 'key') nk |= 1 << it.id;
            const ns = j * kmax + nk; if (dist[ns] === -1) { dist[ns] = d + 1; q.push(ns); }
        }
    }
    return -1;
}
const mazeStars = (moves, ref) => moves <= ref * 1.3 ? 3 : moves <= ref * 1.9 ? 2 : 1;

// ---------- игра ----------
function runMaze(mode, level, seedStr) {
    const m = genMaze(level, seedStr), cfg = m.cfg, W = m.W, H = m.H;
    let px = m.start % W, py = (m.start / W) | 0, moves = 0, keys = 0, charge = 0, cd = 0, over = false;
    const mem = new Uint8Array(W * H), seen = new Uint8Array(W * H), taken = new Set(), items = new Map(m.items);
    const wallAt = (x, y) => x < 0 || y < 0 || x >= W || y >= H || m.t[y * W + x] === T_WALL || m.t[y * W + x] === T_SECRET || m.t[y * W + x] === T_DOOR && !(keys & (1 << m.aux[y * W + x]));
    const radius = () => charge > 0 ? 7.5 : 4.4;
    const code = i => { const it = items.get(i); return (m.t[i] + 1) | (it ? (it.type === 'key' ? 8 : it.type === 'map' ? 16 : 32) << 4 : 0) | 0; };
    const memTile = new Uint16Array(W * H);
    function look() {
        const r = radius(); seen.fill(0);
        if (!cfg.fog) { for (let i = 0; i < W * H; i++) { seen[i] = 1; memTile[i] = tileCode(i); mem[i] = 1; } return; }
        const R = Math.ceil(r);
        for (let y = Math.max(0, py - R); y <= Math.min(H - 1, py + R); y++) for (let x = Math.max(0, px - R); x <= Math.min(W - 1, px + R); x++) {
            if ((x - px) ** 2 + (y - py) ** 2 > r * r) continue;
            if (!losClear(px, py, x, y, (a, b) => m.t[b * W + a] === T_WALL || m.t[b * W + a] === T_SECRET)) continue;
            const i = y * W + x; seen[i] = 1; mem[i] = 1; memTile[i] = tileCode(i);
        }
    }
    const tileCode = i => (m.t[i] & 7) | ((m.aux[i] & 7) << 3) | ((items.has(i) ? ({ key:1, map:2, bat:3 })[items.get(i).type] : 0) << 6);
    const reveal = () => { for (let y = Math.max(0, py - 9); y <= Math.min(H - 1, py + 9); y++) for (let x = Math.max(0, px - 9); x <= Math.min(W - 1, px + 9); x++) { const i = y * W + x; if ((x - px) ** 2 + (y - py) ** 2 <= 81) { mem[i] = 1; memTile[i] = tileCode(i); } } };
    const msg = []; const say = t => { msg.push([t, 2.2]); if (msg.length > 3) msg.shift(); };
    let miniL = null;
    const star = n => '★'.repeat(n) + '☆'.repeat(3 - n);
    print(`═══ ЛАБИРИНТ 2.0 · ${mode === 'daily' ? 'ежедневный' : mode === 'endless' ? 'бесконечный, уровень ' + level : 'уровень ' + level} ═══`, 'head');
    print(`Размер: ${cfg.cw}×${cfg.ch} клеток${cfg.fog ? ' · туман с памятью' : ''}${cfg.keys ? ' · ключи и двери' : ''}${cfg.oneway ? ' · односторонние двери' : ''}${cfg.secret ? ' · тайные проходы' : ''}. Стрелки/WASD, свайп или джойстик. P — пауза, Q — выход.`, 'dim');
    const G = geRun({ name:'maze', title:'Лабиринт', aspect:.66, onCancel() {},
        onQuit(G) { G.end(`Вы вышли из лабиринта ни с чем. Ходов: ${moves}.`); },
        update(dt, G) {
            for (const mm of msg) mm[1] -= dt; while (msg.length && msg[0][1] <= 0) msg.shift();
            cd -= dt; if (cd > 0 || over) return;
            const t = G.takeTurn(), h = G.heldDir(); const d = t || (h.x || h.y ? [h.x, h.y] : null); if (!d) return;
            const k = DIRS4.findIndex(a => a[0] === d[0] && a[1] === d[1]), nx = px + d[0], ny = py + d[1], to = ny * W + nx;
            if (nx < 0 || ny < 0 || nx >= W || ny >= H) return;
            if (m.t[to] === T_DOOR && !(keys & (1 << m.aux[to]))) { if (cd <= 0) { say('Дверь заперта: нужен ключ'); G.vibrate(30); cd = .18; } return; }
            if (!mazeCanEnter(m, to, k, keys)) { if (m.t[to] === T_ONEWAY) say('Проход только в одну сторону'); return; }
            px = nx; py = ny; moves++; cd = .105; sfx('tick');
            if (charge > 0) charge--;
            const it = items.get(to);
            if (it) {
                if (it.type === 'key') { keys |= 1 << it.id; say('Найден ключ'); sfx('unlock'); items.delete(to); G.vibrate(40); }
                else if (it.type === 'map') { reveal(); say('Обрывок карты: часть плана открыта'); items.delete(to); }
                else if (it.type === 'bat') { charge += 45; say('Фонарь заряжен'); items.delete(to); }
            }
            if (m.t[to] === T_DOOR && (keys & (1 << m.aux[to]))) { m.t[to] = T_FLOOR; say('Дверь открыта'); G.vibrate(40); }
            look();
            if (to === m.exit) { over = true; finish(G); }
        },
        draw(c, G) {
            const T = G.T, ts = Math.max(14, Math.min(34, Math.floor(G.w / (G.w < 480 ? 13 : 21))));
            c.fillStyle = T.bg; c.fillRect(0, 0, G.w, G.h);
            geCamera(G, (px + .5) * ts, (py + .5) * ts, W * ts, H * ts);
            const x0 = Math.max(0, Math.floor(G.cam.x / ts)), y0 = Math.max(0, Math.floor(G.cam.y / ts)), x1 = Math.min(W - 1, Math.ceil((G.cam.x + G.w) / ts)), y1 = Math.min(H - 1, Math.ceil((G.cam.y + G.h) / ts));
            c.save(); c.translate(-G.cam.x, -G.cam.y);
            for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
                const i = y * W + x, vis = seen[i], rem = mem[i] && !vis; if (!vis && !rem) continue;
                const code = vis ? tileCode(i) : memTile[i], tt = code & 7, aux = (code >> 3) & 7, itc = code >> 6, X = x * ts, Y = y * ts;
                c.globalAlpha = vis ? 1 : .32;
                if (tt === T_WALL || tt === T_SECRET) { c.fillStyle = T.dim; c.fillRect(X, Y, ts, ts); if (tt === T_SECRET && vis) { c.globalAlpha = .5; c.fillStyle = T.bg; c.fillRect(X + ts * .3, Y + ts * .3, ts * .4, ts * .4); c.globalAlpha = 1; } continue; }
                c.fillStyle = 'rgba(255,255,255,.04)'; c.fillRect(X, Y, ts, ts);
                if (tt === T_DOOR) { c.fillStyle = GE_HUES[(aux + 2) % 6]; c.fillRect(X + 2, Y + 2, ts - 4, ts - 4); geText(c, 'D' + aux, X + ts / 2, Y + ts / 2, ts * .5, '#000', 'center', true); }
                else if (tt === T_ONEWAY) { geText(c, ['→', '↓', '←', '↑'][aux & 3], X + ts / 2, Y + ts / 2, ts * .8, T.warn, 'center', true); }
                if (itc === 1) { c.fillStyle = GE_HUES[3]; c.beginPath(); c.arc(X + ts / 2, Y + ts / 2, ts * .26, 0, 7); c.fill(); geText(c, 'k', X + ts / 2, Y + ts / 2, ts * .4, '#000', 'center', true); }
                else if (itc === 2) { geText(c, '▤', X + ts / 2, Y + ts / 2, ts * .7, T.ok); }
                else if (itc === 3) { geText(c, '◐', X + ts / 2, Y + ts / 2, ts * .7, T.warn); }
            }
            c.globalAlpha = 1;
            const ei = m.exit; if (seen[ei] || mem[ei]) { c.globalAlpha = seen[ei] ? 1 : .4; c.fillStyle = T.ok; const ex = (ei % W) * ts + ts / 2, ey = ((ei / W) | 0) * ts + ts / 2; c.beginPath(); c.moveTo(ex, ey - ts * .38); c.lineTo(ex + ts * .38, ey); c.lineTo(ex, ey + ts * .38); c.lineTo(ex - ts * .38, ey); c.closePath(); c.fill(); geText(c, 'E', ex, ey, ts * .42, '#000', 'center', true); c.globalAlpha = 1; }
            c.fillStyle = T.fg; c.beginPath(); c.arc((px + .5) * ts, (py + .5) * ts, ts * .34, 0, 7); c.fill(); geText(c, '@', (px + .5) * ts, (py + .5) * ts, ts * .55, T.bg, 'center', true);
            c.restore();
            c.fillStyle = 'rgba(0,0,0,.6)'; c.fillRect(0, 0, Math.min(G.w, 330), 36);
            geText(c, `${mode === 'daily' ? 'Ежедневный' : mode === 'endless' ? 'Бесконечный · ур. ' + level : 'Ур. ' + level} · ходов ${moves} · эталон ${m.ref}`, G.hudX, 12, 13, T.fg, 'left');
            let hud = ''; if (keys) hud += ' ключи:' + [1, 2, 3].filter(k => keys & (1 << k)).map(k => 'k' + k).join(','); if (charge > 0) hud += ` фонарь:${charge}`;
            if (hud) geText(c, hud.trim(), G.hudX, 28, 12, T.warn, 'left');
            msg.forEach((mm, i) => geText(c, mm[0], G.w / 2, G.h - 18 - i * 16, 13, T.warn));
            const bigger = W * ts > G.w * 1.25 || H * ts > G.h * 1.25;
            if (bigger || cfg.fog) {
                if (!miniL || miniL.stamp !== moves) miniL = Object.assign(geMiniLayer(W, H, (x, y) => { const i = y * W + x; if (cfg.fog && !mem[i]) return null; return m.t[i] === T_WALL || m.t[i] === T_SECRET ? 'rgba(80,160,100,.55)' : 'rgba(255,255,255,.12)'; }, 2), { stamp:moves });
                geDrawMini(c, miniL, G.w - (G.w < 480 ? 82 : 112), 6, G.w < 480 ? 76 : 106, G.w < 480 ? 50 : 70, [{ x:px, y:py, color:T.fg }, ...(seen[m.exit] || mem[m.exit] ? [{ x:m.exit % W, y:(m.exit / W) | 0, color:T.ok }] : [])], { x:Math.floor(G.cam.x / ts), y:Math.floor(G.cam.y / ts), w:G.w / ts, h:G.h / ts });
            }
        }
    });
    function finish(G) {
        sfx('win'); const stars = mazeStars(moves, m.ref);
        bump('mazeWin'); if (level === 3 && mode === 'level') bump('mazeWin3'); dailyHook('maze', level);
        const lines = [`Выход найден за ${cnt(moves, 'шаг')}! Эталон: ${m.ref}. ${star(stars)}`];
        if (mode === 'level') { if (recordScore('maze', 'L' + level, `Лабиринт ур. ${level}, шагов`, moves, true)) lines.push('Новый личный рекорд.'); state.x.stats['mazeStars' + level] = Math.max(st('mazeStars' + level), stars); }
        else if (mode === 'daily') { if (recordScore('maze', 'daily', 'Ежедневный лабиринт, шагов', moves, true)) lines.push('Лучший ежедневный результат.'); }
        else { setMax('mazeEndless', level); recordScore('maze', 'endless', 'Бесконечный лабиринт, уровень', level, false); lines.push(`Уровень пройден. Следующий: ${level + 1}. Запустить: maze endless ${level + 1}`); }
        G.end(lines, 'success');
    }
    G.maze = m; look(); return G;
}
def('maze', { d:'лабиринт 2.0: уровни 1–5, бесконечный и ежедневный', u:'maze [1-5 | endless [уровень] | daily]',
    ex:['maze','maze 3','maze endless','maze daily'],
    more:'  Стрелки/WASD, свайп или плавающий джойстик на телефоне. P — пауза, Q — выход. Звёзды — по эталонному числу ходов.\n  Уровень 3 и выше: туман с памятью (пройденные клетки остаются приглушёнными), фонарь с зарядом, ключи и двери; дальше односторонние двери и тайные проходы.\n  Размеры уровней — в MAZE_LEVELS (js/73-maze.js).',
    fn(args) {
        const a = (args[0] || '1').toLowerCase();
        if (a === 'daily') return runMaze('daily', 3, 'maze-daily:' + todayISO());
        if (a === 'endless') { const lv = Math.max(1, Math.min(40, parseInt(args[1]) || 1)); return runMaze('endless', lv, 'maze-endless:' + Date.now() + ':' + lv); }
        const lv = parseInt(a); if (!(lv >= 1 && lv <= 5)) return err('Формат: maze [1-5 | endless [уровень] | daily]');
        runMaze('level', lv, 'maze:' + Date.now() + ':' + lv);
    } });
