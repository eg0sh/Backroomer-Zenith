// ============================================================================
//                          CHASE — побег от охотников в реальном времени
//  ChaseSim — чистая логика (без canvas): её же гоняет admin test_opt без графики.
//  Охотники: 1 Следопыт (кратчайший путь), 2 Перехватчик (засады), 3 Загонщик («клещи», память, телепорты).
//  Все охотники преследуют только игрока. Честность: далёкий спавн, 3 с неподвижности, чередование погони и отступления, скорость ниже игрока.
// ============================================================================
const CHASE_CFG = {
    cells:{ escape:[14, 9], collect:[14, 9], survival:[12, 8], endless:[12, 8], daily:[14, 9] },
    player:6.2, hunters:[5.0, 5.2, 5.3], holdSec:3, pursuitSec:16, retreatSec:6, survivalSec:90,
    dashMul:1.7, dashSec:.5, dashCd:4, tpCd:4, noiseR:9
};
const HUNTER_META = [
    { id:'tracker', name:'Следопыт', letter:'S', color:'#e04a3c', shape:'square' },
    { id:'interceptor', name:'Перехватчик', letter:'P', color:'#cc79a7', shape:'triangle' },
    { id:'driver', name:'Загонщик', letter:'Z', color:'#56b4e9', shape:'diamond' }
];
// Плотная сетка: растущее дерево, затем ВСЕ тупики пробиваются + петли. Из любой клетки не менее двух путей.
function genChaseWorld(cw, ch, seed) {
    const rng = makeRng(seed), W = cw * 2 + 1, H = ch * 2 + 1, t = new Uint8Array(W * H).fill(1);
    const ci = (cx, cy) => (cy * 2 + 1) * W + cx * 2 + 1, vis = new Uint8Array(cw * ch), list = [[rng.ri(0, cw - 1), rng.ri(0, ch - 1)]];
    vis[list[0][1] * cw + list[0][0]] = 1; t[ci(list[0][0], list[0][1])] = 0;
    while (list.length) {
        const k = rng.chance(.5) ? list.length - 1 : rng.ri(0, list.length - 1), [cx, cy] = list[k];
        const opts = DIRS4.filter(([dx, dy]) => { const nx = cx + dx, ny = cy + dy; return nx >= 0 && ny >= 0 && nx < cw && ny < ch && !vis[ny * cw + nx]; });
        if (!opts.length) { list[k] = list[list.length - 1]; list.pop(); continue; }
        const [dx, dy] = rng.pick(opts), nx = cx + dx, ny = cy + dy; vis[ny * cw + nx] = 1; t[ci(nx, ny)] = 0; t[(cy * 2 + 1 + dy) * W + cx * 2 + 1 + dx] = 0; list.push([nx, ny]);
    }
    const deg = c => { let n = 0; const x = c % W, y = (c / W) | 0; for (const [dx, dy] of DIRS4) if (t[(y + dy) * W + x + dx] === 0) n++; return n; };
    for (let cy = 0; cy < ch; cy++) for (let cx = 0; cx < cw; cx++) {            // убрать все тупики
        if (deg(ci(cx, cy)) >= 2) continue;
        const opts = DIRS4.filter(([dx, dy]) => { const nx = cx + dx, ny = cy + dy; return nx >= 0 && ny >= 0 && nx < cw && ny < ch && t[(cy * 2 + 1 + dy) * W + cx * 2 + 1 + dx] === 1; });
        const [dx, dy] = rng.pick(opts); t[(cy * 2 + 1 + dy) * W + cx * 2 + 1 + dx] = 0;
    }
    for (let cy = 0; cy < ch; cy++) for (let cx = 0; cx < cw; cx++) {            // дополнительные петли
        if (cx + 1 < cw && t[(cy * 2 + 1) * W + cx * 2 + 2] === 1 && rng.chance(.16)) t[(cy * 2 + 1) * W + cx * 2 + 2] = 0;
        if (cy + 1 < ch && t[(cy * 2 + 2) * W + cx * 2 + 1] === 1 && rng.chance(.16)) t[(cy * 2 + 2) * W + cx * 2 + 1] = 0;
    }
    const floors = []; for (let i = 0; i < W * H; i++) if (t[i] === 0) floors.push(i);
    return { W, H, t, cw, ch, rng, floors, minDeg:Math.min(...Array.from({ length:cw * ch }, (_, k) => deg(ci(k % cw, (k / cw) | 0)))) };
}
class ChaseSim {
    constructor(o) {
        this.o = Object.assign({ mode:'escape', n:2, level:1, assist:false, fog:false, seed:'chase' }, o);
        const [cw, ch] = CHASE_CFG.cells[this.o.mode] || CHASE_CFG.cells.escape, lv = Math.max(1, this.o.level), grow = this.o.mode === 'endless' ? Math.min(lv - 1, 6) : 0;
        const w = this.w = genChaseWorld(cw + grow, ch + (grow >> 1), this.o.seed), W = w.W, rng = this.rng = w.rng, pass = i => w.t[i] === 0;
        this.pass = pass; this.time = 0; this.caught = false; this.won = false; this.over = false; this.ev = [];
        const cells = []; for (let cy = 0; cy < w.ch; cy++) for (let cx = 0; cx < w.cw; cx++) cells.push((cy * 2 + 1) * W + cx * 2 + 1);
        const start = rng.pick(cells), d0 = bfsField(W, w.H, pass, [start]), far = cells.slice().sort((a, b) => d0[b] - d0[a]), maxD = d0[far[0]];
        const px = start % W, py = (start / W) | 0;
        this.pl = { x:px, y:py, tx:px, ty:py, p:0, dir:[0, 0], want:null, speed:CHASE_CFG.player, dash:0, dashCd:0, inv:0, freeze:0, decoy:null };
        // выход: среди самых дальних клеток
        this.exit = rng.pick(far.slice(0, Math.max(3, cells.length >> 4)));
        // охотники: далеко от игрока и друг от друга, неподвижны первые секунды
        const used = [start, this.exit], farCells = cells.filter(c => d0[c] >= maxD * .6 && c !== this.exit), hs = [];
        const lvlSpeed = this.o.mode === 'endless' ? Math.min(.6, (lv - 1) * .08) : 0;
        for (let k = 0; k < Math.min(3, this.o.n); k++) {
            const pool = (farCells.length ? farCells : cells).filter(c => !used.includes(c) && hs.every(h => Math.abs(h.x - c % W) + Math.abs(h.y - ((c / W) | 0)) > 10));
            const c = pool.length ? rng.pick(pool) : rng.pick(cells); used.push(c);
            const wp = rng.shuffle(cells).slice(0, 4);
            hs.push({ k, meta:HUNTER_META[k], x:c % W, y:(c / W) | 0, tx:c % W, ty:(c / W) | 0, p:0, dir:[0, 0], speed:(CHASE_CFG.hunters[k] + lvlSpeed) * (this.o.assist ? .85 : 1), state:'hold', stateT:CHASE_CFG.holdSec, target:c, last:null, lost:0, wp, wpi:0, frozen:0, seenAt:-99, fieldKey:-1, field:null, stuck:0, tile:c });
        }
        this.hunters = hs;
        // монеты
        const free = cells.filter(c => !used.includes(c) && c !== start);
        const nCoins = Math.round(cells.length * .26), sh = rng.shuffle(free);
        this.coins = new Map(); sh.slice(0, nCoins).forEach(c => this.coins.set(c, 'coin'));
        ['freeze', 'invis', 'dash', 'bait'].forEach((s, i) => { const c = sh[nCoins + i]; if (c !== undefined) this.coins.set(c, s); });
        this.coinTotal = nCoins; this.need = this.o.mode === 'collect' ? nCoins : Math.ceil(nCoins * .6); this.got = 0; this.special = 0; this.exitOpen = this.o.mode === 'survival';
        // телепорты: две пары, каждая из двух далёких половин карты
        this.tps = []; const left = cells.filter(c => (c % W) < W / 2 && !this.coins.has(c) && !used.includes(c)), right = cells.filter(c => (c % W) >= W / 2 && !this.coins.has(c) && !used.includes(c));
        for (let i = 0; i < 2 && left.length && right.length; i++) { const a = left.splice(rng.ri(0, left.length - 1), 1)[0], b = right.splice(rng.ri(0, right.length - 1), 1)[0]; this.tps.push({ a, b, cd:0, hue:i }); }
        this.tpAt = new Map(); this.tps.forEach((t, i) => { this.tpAt.set(t.a, [i, t.b]); this.tpAt.set(t.b, [i, t.a]); });
        this.phase = 'hold'; this.phaseT = CHASE_CFG.holdSec; this.noise = []; this.score = 0; this.pdist = null; this.pdKey = -1; this.survived = 0; this.respawnT = 4;
        this.cellsList = cells;
    }
    idx(x, y) { return y * this.w.W + x; }
    playerTile() { const p = this.pl; return p.p >= .5 ? this.idx(p.tx, p.ty) : this.idx(p.x, p.y); }
    // дополнительные рёбра для охотника 3: телепорты (только если готовы)
    tpEdges() { return i => { const e = this.tpAt.get(i); return e && this.tps[e[0]].cd <= 0 ? [e[1]] : null; }; }
    field(h, target, useTp) { const key = target * 2 + (useTp ? 1 : 0); if (h.fieldKey !== key) { h.field = bfsField(this.w.W, this.w.H, this.pass, [target], useTp ? this.tpEdges() : null); h.fieldKey = key; } return h.field; }
    nextStep(h, target, useTp) {
        const W = this.w.W, f = this.field(h, target, useTp), i = this.idx(h.x, h.y); if (f[i] <= 0) return null;
        const cand = []; for (const [dx, dy] of DIRS4) { const nx = h.x + dx, ny = h.y + dy, j = ny * W + nx; if (nx >= 0 && ny >= 0 && nx < W && ny < this.w.H && this.pass(j) && f[j] >= 0) cand.push([f[j], dx, dy]); }
        if (useTp) { const e = this.tpAt.get(i); if (e && this.tps[e[0]].cd <= 0 && f[e[1]] >= 0 && f[e[1]] < f[i] - 1) return { tp:e[1] }; }
        cand.sort((a, b) => a[0] - b[0]); const back = [-h.dir[0], -h.dir[1]], best = cand.filter(c => !(c[1] === back[0] && c[2] === back[1]));
        const c = (best.length ? best : cand)[0]; return c ? { dx:c[1], dy:c[2] } : null;
    }
    // предсказание пути игрока вперёд (для Перехватчика): идём по прямой, на перекрёстке сворачиваем по желанию
    predict(steps) {
        const W = this.w.W, p = this.pl; let x = p.tx, y = p.ty, d = p.dir[0] || p.dir[1] ? p.dir : (p.want || [0, 0]);
        for (let s = 0; s < steps; s++) { const ok = ([dx, dy]) => this.pass((y + dy) * W + x + dx); if (!ok(d)) { const opt = DIRS4.filter(v => ok(v) && !(v[0] === -d[0] && v[1] === -d[1])); if (!opt.length) break; d = opt[0]; } x += d[0]; y += d[1]; }
        return this.idx(x, y);
    }
    sees(h) { const p = this.pl, W = this.w.W; const dx = p.x - h.x, dy = p.y - h.y; if (dx * dx + dy * dy > 100) return false; return losClear(h.x, h.y, p.x, p.y, (x, y) => this.w.t[y * W + x] === 1); }
    hunterArrive(h) {
        const W = this.w.W, i = this.idx(h.x, h.y), p = this.pl; h.tile = i;
        const pursuing = this.phase === 'pursuit', pi = this.playerTile(), visible = p.inv <= 0;
        // состояния
        if (h.state === 'hold') { h.tx = h.x; h.ty = h.y; return; }
        const noisy = this.noise.find(n => (Math.abs(n.x - h.x) + Math.abs(n.y - h.y)) <= n.r && n.t > this.time - .2);
        if (h.k === 2) { if (visible && this.sees(h)) { h.last = pi; h.seenAt = this.time; h.state = 'chase'; } else if (noisy && h.state !== 'chase') { h.last = this.idx(noisy.x, noisy.y); h.state = 'search'; h.stateT = 7; } }
        else if (visible && pursuing) { h.state = 'chase'; h.last = pi; } else if (noisy && h.state === 'patrol') { h.last = this.idx(noisy.x, noisy.y); h.state = 'search'; h.stateT = 6; }
        if (!pursuing && h.state === 'chase') { h.state = 'return'; }
        if (h.state === 'chase' && h.k === 2 && this.time - h.seenAt > 3) { h.state = 'search'; h.stateT = 6; }
        if (h.state === 'chase' && !visible) { h.state = 'search'; h.stateT = 5; }
        // цель
        let target = null, useTp = h.k === 2;
        const decoy = p.decoy && p.decoy.t > 0 ? p.decoy : null;
        if (h.state === 'chase') {
            if (decoy && (Math.abs(decoy.x - h.x) + Math.abs(decoy.y - h.y)) < (Math.abs(p.x - h.x) + Math.abs(p.y - h.y)) + 4) target = this.idx(decoy.x, decoy.y);
            else if (h.k === 0) target = pi;
            else if (h.k === 1) { const nearExit = this.exitOpen && (Math.abs((this.exit % W) - p.x) + Math.abs(((this.exit / W) | 0) - p.y)) < 11; target = nearExit && h.stateT <= 0 ? this.exit : this.predict(6); }
            else { // «клещи»: перекрёсток на стороне игрока, дальше всего от Следопыта
                const t1 = this.hunters[0] ? this.idx(this.hunters[0].x, this.hunters[0].y) : i, dP = this.pdistField();
                if (!h.cands || h.candAt !== pi) { h.candAt = pi; h.cands = this.w.floors.filter(c => dP[c] >= 4 && dP[c] <= 9 && this.degOf(c) >= 3); }
                const df = bfsField(W, this.w.H, this.pass, [t1]); let best = pi, bv = -1; for (const c of h.cands) { if (df[c] > bv) { bv = df[c]; best = c; } }
                target = (this.pdistField()[i] <= 3) ? pi : best; h.last = pi;
            }
        } else if (h.state === 'search') { target = h.last !== null ? h.last : pi; if (i === target || h.stateT <= 0) { h.state = 'return'; } }
        if (h.state === 'return') { const wp = h.wp[h.wpi % h.wp.length]; target = wp; if (i === wp) { h.state = 'patrol'; h.wpi++; } }
        if (h.state === 'patrol') { let wp = h.wp[h.wpi % h.wp.length]; if (i === wp) { h.wpi++; wp = h.wp[h.wpi % h.wp.length]; } target = wp; }
        if (target === i && h.state === 'chase') target = pi;                      // засада сорвалась: дальше прямо за игроком
        if (target === null || target === i) { h.tx = h.x; h.ty = h.y; return; }
        h.target = target;
        const st2 = this.nextStep(h, target, useTp);
        if (!st2) { h.tx = h.x; h.ty = h.y; return; }
        if (st2.tp !== undefined) { const t = this.tpAt.get(i); this.tps[t[0]].cd = CHASE_CFG.tpCd; h.x = st2.tp % W; h.y = (st2.tp / W) | 0; h.tx = h.x; h.ty = h.y; h.p = 0; this.ev.push({ t:'tp', x:h.x, y:h.y }); this.noise.push({ x:h.x, y:h.y, r:7, t:this.time }); return; }
        h.dir = [st2.dx, st2.dy]; h.tx = h.x + st2.dx; h.ty = h.y + st2.dy;
    }
    degOf(c) { const W = this.w.W, x = c % W, y = (c / W) | 0; let n = 0; for (const [dx, dy] of DIRS4) if (this.w.t[(y + dy) * W + x + dx] === 0) n++; return n; }
    pdistField() { const pi = this.playerTile(); if (this.pdKey !== pi) { this.pdist = bfsField(this.w.W, this.w.H, this.pass, [pi]); this.pdKey = pi; } return this.pdist; }
    playerArrive() {
        const p = this.pl, W = this.w.W; let i = this.idx(p.x, p.y);
        // монета
        const c = this.coins.get(i);
        if (c) {
            this.coins.delete(i);
            if (c === 'coin') { this.got++; this.score += 10; this.ev.push({ t:'coin' }); }
            else { this.special++; this.score += 30; this.ev.push({ t:'special', kind:c });
                if (c === 'freeze') this.hunters.forEach(h => { h.frozen = 4; }); else if (c === 'invis') p.inv = 5; else if (c === 'dash') { p.dash = CHASE_CFG.dashSec; p.dashCd = 0; this.noise.push({ x:p.x, y:p.y, r:CHASE_CFG.noiseR, t:this.time }); }
                else if (c === 'bait') p.decoy = { x:p.x, y:p.y, t:6 }; }
            if (!this.exitOpen && this.got >= this.need) { this.exitOpen = true; this.ev.push({ t:'exit' }); }
        }
        // телепорт игрока
        const e = this.tpAt.get(i);
        if (e && this.tps[e[0]].cd <= 0) { this.tps[e[0]].cd = CHASE_CFG.tpCd; p.x = e[1] % W; p.y = (e[1] / W) | 0; i = e[1]; this.noise.push({ x:p.x, y:p.y, r:7, t:this.time }); this.ev.push({ t:'tp', x:p.x, y:p.y }); }
        if (this.exitOpen && i === this.exit && this.o.mode !== 'survival') { this.won = true; this.over = true; this.ev.push({ t:'win' }); return; }
        // следующий шаг: желаемое направление, иначе прямо
        const ok = d => d && this.pass((p.y + d[1]) * W + p.x + d[0]);
        let d = null; if (ok(p.want)) { d = p.want; } else if (ok(p.dir)) d = p.dir;
        if (d) { p.dir = d; p.tx = p.x + d[0]; p.ty = p.y + d[1]; } else { p.tx = p.x; p.ty = p.y; p.dir = [0, 0]; }
    }
    step(dt, input) {
        if (this.over) return;
        const p = this.pl, W = this.w.W; this.time += dt;
        if (input) { if (input.want) p.want = input.want; if (input.dash && p.dashCd <= 0 && p.dash <= 0) { p.dash = CHASE_CFG.dashSec; p.dashCd = CHASE_CFG.dashCd; this.noise.push({ x:p.x, y:p.y, r:CHASE_CFG.noiseR, t:this.time }); this.ev.push({ t:'dash' }); } }
        this.noise = this.noise.filter(n => n.t > this.time - 1);
        p.dash = Math.max(0, p.dash - dt); p.dashCd = Math.max(0, p.dashCd - dt); p.inv = Math.max(0, p.inv - dt); if (p.decoy) p.decoy.t -= dt;
        this.tps.forEach(t => { t.cd = Math.max(0, t.cd - dt); });
        // фазы: удержание → погоня ↔ отступление
        this.phaseT -= dt; if (this.phaseT <= 0) { if (this.phase === 'hold' || this.phase === 'retreat') { this.phase = 'pursuit'; this.phaseT = CHASE_CFG.pursuitSec; } else { this.phase = 'retreat'; this.phaseT = CHASE_CFG.retreatSec; } }
        if (this.phase !== 'hold') this.hunters.forEach(h => { if (h.state === 'hold') { h.state = 'patrol'; h.stateT = 0; } });
        // игрок
        if (p.tx === p.x && p.ty === p.y) { this.playerArrive(); if (this.over) return; }
        // разворот посреди ребра
        if ((p.x !== p.tx || p.y !== p.ty) && p.want && p.want[0] === -p.dir[0] && p.want[1] === -p.dir[1]) { [p.x, p.tx] = [p.tx, p.x]; [p.y, p.ty] = [p.ty, p.y]; p.p = 1 - p.p; p.dir = p.want; }
        if (p.x !== p.tx || p.y !== p.ty) { p.p += p.speed * (p.dash > 0 ? CHASE_CFG.dashMul : 1) * dt; while (p.p >= 1) { p.p -= 1; p.x = p.tx; p.y = p.ty; this.playerArrive(); if (this.over) return; if (p.x === p.tx && p.y === p.ty) { p.p = 0; break; } } }
        // охотники
        for (const h of this.hunters) {
            h.stateT -= dt; h.frozen = Math.max(0, h.frozen - dt);
            if (h.frozen > 0 || h.state === 'hold') continue;
            if (h.x === h.tx && h.y === h.ty) { this.hunterArrive(h); h.stuck += dt; } else h.stuck = 0;
            if (h.x !== h.tx || h.y !== h.ty) { h.stuck = 0; h.p += h.speed * (this.phase === 'retreat' ? .9 : 1) * dt; while (h.p >= 1) { h.p -= 1; h.x = h.tx; h.y = h.ty; this.hunterArrive(h); if (h.x === h.tx && h.y === h.ty) { h.p = 0; break; } } }
        }
        // поимка
        const pp = this.pos(p);
        for (const h of this.hunters) { const hp = this.pos(h); if (Math.hypot(pp.x - hp.x, pp.y - hp.y) < .55 && h.state !== 'hold' && h.frozen <= 0) { this.caught = true; this.caughtBy = h.k; this.over = true; this.ev.push({ t:'caught', by:h.k }); return; } }
        if (this.o.mode === 'survival') { this.survived = this.time - CHASE_CFG.holdSec; if (this.time >= CHASE_CFG.survivalSec) { this.won = true; this.over = true; this.ev.push({ t:'win' }); return; }
            this.respawnT -= dt; if (this.respawnT <= 0 && this.coins.size < this.coinTotal * .6) { this.respawnT = 3; const c = this.rng.pick(this.cellsList); if (!this.coins.has(c) && c !== this.playerTile()) this.coins.set(c, 'coin'); } }
    }
    pos(e) { return { x:e.x + (e.tx - e.x) * Math.min(1, e.p), y:e.y + (e.ty - e.y) * Math.min(1, e.p) }; }
}

// ---------- игра ----------
const CHASE_MODES = { escape:'побег (60% монет, затем выход)', collect:'сбор (все монеты, затем выход)', survival:'выживание (90 секунд, монеты появляются заново)', endless:'бесконечный (уровни, охотников всё больше)', daily:'ежедневный (одна карта на всех, 3 охотника)' };
function drawHunterShape(c, shape, x, y, r, color) {
    c.fillStyle = color; c.beginPath();
    if (shape === 'square') c.rect(x - r, y - r, r * 2, r * 2);
    else if (shape === 'triangle') { c.moveTo(x, y - r * 1.15); c.lineTo(x + r * 1.1, y + r * .9); c.lineTo(x - r * 1.1, y + r * .9); c.closePath(); }
    else { c.moveTo(x, y - r * 1.2); c.lineTo(x + r * 1.2, y); c.lineTo(x, y + r * 1.2); c.lineTo(x - r * 1.2, y); c.closePath(); }
    c.fill();
}
function runChase(mode, n, opts) {
    const base = mode === 'daily' ? 'chase-daily:' + todayISO() : 'chase:' + Date.now();
    let level = 1, total = 0, sim, flash = null, stepT = 0, dashReq = false, want = null, fogMem = null, fogSeen = null, fogKey = -1;
    const nFor = () => mode === 'endless' ? Math.min(3, 1 + (level >> 1)) : n;
    const makeSim = () => { sim = new ChaseSim({ mode, n:nFor(), level, assist:!!state.settings.gameAssist, fog:opts.fog, seed:base + ':' + level }); fogMem = new Uint8Array(sim.w.W * sim.w.H); fogSeen = new Uint8Array(sim.w.W * sim.w.H); fogKey = -1; };
    makeSim();
    const label = () => ({ escape:'побег', collect:'сбор', survival:'выживание', endless:'бесконечный', daily:'ежедневный' })[mode];
    const calcScore = s => s.score + (s.won && mode !== 'survival' ? Math.max(0, 70 - Math.floor(s.time)) * 3 : 0) + (mode === 'survival' ? Math.floor(Math.max(0, s.survived)) * 5 : 0);
    function updateFog() {
        const w = sim.w, W = w.W, pi = sim.playerTile(); if (pi === fogKey) return; fogKey = pi; fogSeen.fill(0);
        const px = pi % W, py = (pi / W) | 0, R = 7;
        for (let y = Math.max(0, py - R); y <= Math.min(w.H - 1, py + R); y++) for (let x = Math.max(0, px - R); x <= Math.min(W - 1, px + R); x++) {
            if ((x - px) ** 2 + (y - py) ** 2 > R * R || !losClear(px, py, x, y, (a, b) => w.t[b * W + a] === 1)) continue;
            fogSeen[y * W + x] = 1; fogMem[y * W + x] = 1;
        }
    }
    function finish(G) {
        const s = sim, sc = total + calcScore(s), lines = []; sfx(s.won ? 'win' : 'lose');
        bump('chaseRuns'); bump('chaseCoins', s.got); if (s.won) { bump('chaseWin'); if (nFor() === 3) bump('chaseWin3'); } setMax('chaseBest', sc);
        dailyHook('chase', s.got);
        lines.push(s.won ? `Побег удался! Очков: ${fmtNum(sc)} · монет ${s.got} · особых ${s.special}.` : s.caught ? `Вас поймал охотник «${HUNTER_META[s.caughtBy || 0].name}». Очков: ${fmtNum(sc)} · монет ${s.got}.` : 'Игра окончена.');
        const key = mode === 'endless' ? 'endless' : mode + n;
        if (sc > 0 && recordScore('chase', key, `Chase ${label()}${mode === 'endless' || mode === 'daily' ? '' : ', охотников ' + n}, очков`, sc, false)) lines.push('Новый личный рекорд.');
        if (mode === 'endless') lines.push(`Дошли до уровня ${level}.`);
        G.end(lines, s.won ? 'success' : 'error');
    }
    print(`═══ CHASE · ${label()}${mode === 'endless' ? '' : ', охотников: ' + n} ═══`, 'head');
    print(`Монеты, затем выход. Охотники: Следопыт (S), Перехватчик (P), Загонщик (Z). Пробел или ⚡ — рывок (шумит). Телепорты парами. P — пауза, Q — выход.${opts.fog ? ' Туман включён.' : ''}`, 'dim');
    const G = geRun({ name:'chase', title:'Chase', aspect:.66, buttons:[{ id:'dash', label:'⚡', title:'Рывок' }],
        onKey(k) { if (k === ' ' || k === 'shift') dashReq = true; },
        onButton(id) { if (id === 'dash') dashReq = true; },
        onQuit(G) { total += 0; G.end(`Вы вышли. Монет: ${sim.got}.`); },
        onLowFps(G) { G.offer('Мало кадров: отключить туман и эффекты', () => { opts.fog = false; G.reduce = true; }); },
        update(dt, G) {
            const t = G.takeTurn(); if (t) want = t; const h = G.heldDir(); if (h.x || h.y) want = [h.x, h.y];
            sim.step(dt, { want, dash:dashReq }); dashReq = false;
            for (const e of sim.ev.splice(0)) {
                if (e.t === 'coin') sfx('tick'); else if (e.t === 'special') { sfx('unlock'); G.vibrate(40); flash = [({ freeze:'Заморозка: охотники стоят', invis:'Невидимость: вас не видно', dash:'Рывок!', bait:'Приманка оставлена' })[e.kind], 2]; }
                else if (e.t === 'tp') sfx('tick'); else if (e.t === 'exit') { sfx('unlock'); flash = ['Выход открыт!', 2.4]; G.vibrate(60); } else if (e.t === 'dash') sfx('tick'); else if (e.t === 'caught') G.vibrate(200);
            }
            if (flash) { flash[1] -= dt; if (flash[1] <= 0) flash = null; }
            if (opts.steps && sim.hunters.length) { stepT -= dt; const d = Math.min(...sim.hunters.map(h => Math.abs(h.x - sim.pl.x) + Math.abs(h.y - sim.pl.y))); if (d < 11 && stepT <= 0) { sfx('tick'); stepT = Math.max(.25, d * .09); } }
            if (opts.fog) updateFog();
            if (sim.over) {
                if (sim.won && mode === 'endless') { total += calcScore(sim); level++; flash = [`Уровень ${level - 1} пройден! Дальше: ${level}`, 2.5]; sfx('win'); makeSim(); G.camInit = false; return; }
                finish(G);
            }
        },
        draw(c, G) {
            const T = G.T, s = sim, W = s.w.W, Hh = s.w.H, ts = Math.max(14, Math.min(30, Math.floor(G.w / (G.w < 480 ? 13 : 24)))), pp = s.pos(s.pl);
            c.fillStyle = T.bg; c.fillRect(0, 0, G.w, G.h);
            geCamera(G, (pp.x + .5) * ts, (pp.y + .5) * ts, W * ts, Hh * ts);
            c.save(); c.translate(-G.cam.x, -G.cam.y);
            const x0 = Math.max(0, Math.floor(G.cam.x / ts)), y0 = Math.max(0, Math.floor(G.cam.y / ts)), x1 = Math.min(W - 1, Math.ceil((G.cam.x + G.w) / ts)), y1 = Math.min(Hh - 1, Math.ceil((G.cam.y + G.h) / ts));
            const fog = opts.fog, vis = i => !fog || fogSeen[i], rem = i => fog && fogMem[i] && !fogSeen[i];
            for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
                const i = y * W + x; if (!vis(i) && !rem(i)) continue; c.globalAlpha = vis(i) ? 1 : .3;
                if (s.w.t[i] === 1) { c.fillStyle = T.dim; c.fillRect(x * ts, y * ts, ts, ts); }
                else { c.fillStyle = 'rgba(255,255,255,.035)'; c.fillRect(x * ts, y * ts, ts, ts); }
            }
            c.globalAlpha = 1;
            s.tps.forEach((t, k) => [t.a, t.b].forEach(a => { const i = a; if (!vis(i) && !rem(i)) return; const X = (a % W) * ts + ts / 2, Y = ((a / W) | 0) * ts + ts / 2; c.globalAlpha = vis(i) ? 1 : .3; c.strokeStyle = GE_HUES[1 + k * 3]; c.lineWidth = 2; c.beginPath(); c.arc(X, Y, ts * (t.cd > 0 ? .22 : .36), 0, 7); c.stroke(); geText(c, k ? 'b' : 'a', X, Y, ts * .4, GE_HUES[1 + k * 3], 'center', true); c.globalAlpha = 1; }));
            s.coins.forEach((kind, i) => {
                if (!vis(i) && !rem(i)) return; const X = (i % W) * ts + ts / 2, Y = ((i / W) | 0) * ts + ts / 2; c.globalAlpha = vis(i) ? 1 : .3;
                if (kind === 'coin') { c.fillStyle = T.warn; c.beginPath(); c.arc(X, Y, ts * .13, 0, 7); c.fill(); }
                else { c.fillStyle = T.ok; c.beginPath(); c.arc(X, Y, ts * .3, 0, 7); c.fill(); geText(c, ({ freeze:'F', invis:'I', dash:'D', bait:'B' })[kind], X, Y, ts * .42, '#000', 'center', true); }
                c.globalAlpha = 1;
            });
            { const ei = s.exit; if (vis(ei) || rem(ei)) { const X = (ei % W) * ts + ts / 2, Y = ((ei / W) | 0) * ts + ts / 2; c.globalAlpha = vis(ei) ? 1 : .3; c.strokeStyle = s.exitOpen ? T.ok : T.dim; c.lineWidth = 3; c.strokeRect(X - ts * .35, Y - ts * .35, ts * .7, ts * .7); geText(c, s.exitOpen ? 'E' : 'x', X, Y, ts * .5, s.exitOpen ? T.ok : T.dim, 'center', true); c.globalAlpha = 1; } }
            if (s.pl.decoy && s.pl.decoy.t > 0) { const X = s.pl.decoy.x * ts + ts / 2, Y = s.pl.decoy.y * ts + ts / 2; c.strokeStyle = T.ok; c.setLineDash([3, 3]); c.beginPath(); c.arc(X, Y, ts * .3, 0, 7); c.stroke(); c.setLineDash([]); geText(c, 'B', X, Y, ts * .4, T.ok, 'center', true); }
            s.hunters.forEach(h => {
                const hp = s.pos(h), hi = Math.round(hp.y) * W + Math.round(hp.x); if (fog && !fogSeen[hi]) return;
                const X = (hp.x + .5) * ts, Y = (hp.y + .5) * ts; c.globalAlpha = s.phase === 'retreat' ? .65 : 1;
                drawHunterShape(c, h.meta.shape, X, Y, ts * .32, h.frozen > 0 ? '#8fb7ff' : h.meta.color); geText(c, h.frozen > 0 ? '*' : h.meta.letter, X, Y + 1, ts * .42, '#000', 'center', true); c.globalAlpha = 1;
            });
            const X = (pp.x + .5) * ts, Y = (pp.y + .5) * ts; c.globalAlpha = s.pl.inv > 0 ? .45 : 1; c.fillStyle = T.fg; c.beginPath(); c.arc(X, Y, ts * .33, 0, 7); c.fill(); geText(c, '@', X, Y, ts * .55, T.bg, 'center', true);
            if (s.pl.dash > 0) { c.strokeStyle = T.warn; c.lineWidth = 2; c.beginPath(); c.arc(X, Y, ts * .5, 0, 7); c.stroke(); } c.globalAlpha = 1;
            c.restore();
            c.fillStyle = 'rgba(0,0,0,.6)'; c.fillRect(0, 0, Math.min(G.w, 330), 52);
            const need = mode === 'survival' ? `время ${Math.max(0, Math.ceil(CHASE_CFG.survivalSec - s.time))} с` : `монет ${s.got}/${s.need}${s.exitOpen ? ' · ВЫХОД ОТКРЫТ' : ''}`;
            geText(c, `${label()}${mode === 'endless' ? ' · ур. ' + level : ''} · ${need} · очки ${fmtNum(total + s.score)}`, G.hudX, 12, 13, T.fg, 'left');
            const ph = s.phase === 'hold' ? 'ПОДГОТОВКА' : s.phase === 'pursuit' ? 'ПОГОНЯ' : 'ОТСТУПЛЕНИЕ';
            geText(c, `${ph}${s.pl.inv > 0 ? ' · невидимы ' + s.pl.inv.toFixed(0) : ''}${s.hunters.some(h => h.frozen > 0) ? ' · заморожены' : ''}`, G.hudX, 28, 12, s.phase === 'pursuit' ? T.err : T.warn, 'left');
            const cdp = s.pl.dashCd > 0 ? 1 - s.pl.dashCd / CHASE_CFG.dashCd : 1; c.strokeStyle = T.fg; c.strokeRect(8, 40, 60, 7); c.fillStyle = cdp >= 1 ? T.ok : T.dim; c.fillRect(9, 41, 58 * cdp, 5); geText(c, cdp >= 1 ? 'рывок готов' : 'рывок…', 74, 44, 11, T.dim, 'left');
            if (flash) geText(c, flash[0], G.w / 2, G.h - 20, 15, T.warn, 'center', true);
            if (G.w > 360 && (W * ts > G.w * 1.25 || Hh * ts > G.h * 1.25)) {
                const L = geMiniLayer(W, Hh, (x, y) => s.w.t[y * W + x] === 1 ? 'rgba(80,160,100,.55)' : (fog && !fogMem[y * W + x] ? null : 'rgba(255,255,255,.12)'), 2);
                geDrawMini(c, L, G.w - (G.w < 480 ? 82 : 112), 6, G.w < 480 ? 76 : 106, G.w < 480 ? 50 : 70, [{ x:Math.round(pp.x), y:Math.round(pp.y), color:T.fg }, ...s.hunters.filter(h => !fog || fogSeen[Math.round(s.pos(h).y) * W + Math.round(s.pos(h).x)]).map(h => ({ x:Math.round(s.pos(h).x), y:Math.round(s.pos(h).y), color:h.meta.color }))], { x:Math.floor(G.cam.x / ts), y:Math.floor(G.cam.y / ts), w:G.w / ts, h:G.h / ts });
            }
        }
    });
    G.sim = () => sim; return G;
}
def('chase', { d:'chase: побег от трёх охотников в реальном времени', u:'chase [escape|collect|survival|endless|daily] [1-3] [fog] [steps]',
    ex:['chase','chase collect 3','chase survival 2 fog','chase endless','chase daily'],
    more:'  Режимы: ' + Object.entries(CHASE_MODES).map(([k, v]) => `${k} — ${v}`).join('; ') + '.\n  Число после режима — охотников (1–3). fog — туман с памятью; steps — звук шагов охотников рядом.\n  Стрелки/WASD, свайп или джойстик; пробел или ⚡ — рывок (шумит, охотники слышат). P — пауза, Q — выход.\n  Охотники: Следопыт идёт кратчайшим путём; Перехватчик ждёт впереди; Загонщик заходит с другой стороны и умеет пользоваться телепортами.',
    fn(args) {
        let mode = 'escape', n = 2, fog = false, steps = false;
        for (const a of args.map(x => x.toLowerCase())) { if (CHASE_MODES[a]) mode = a; else if (['1', '2', '3'].includes(a)) n = +a; else if (a === 'fog') fog = true; else if (a === 'steps') steps = true; else return err('Формат: chase [escape|collect|survival|endless|daily] [1-3] [fog] [steps]'); }
        if (mode === 'daily') { n = 3; fog = false; } if (mode === 'survival' && !args.some(a => ['1', '2', '3'].includes(a))) n = 3;
        runChase(mode, n, { fog, steps });
    } });
