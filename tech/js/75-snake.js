// ============================================================================
//                          ЗМЕЙКА: классика, арены, боты
//  SnakeSim — чистая логика (без canvas): её же гоняет admin test_opt (тысячи партий без графики).
//  Направления: 0 вправо, 1 вниз, 2 влево, 3 вверх (как DIRS4); разворот = (d + 2) % 4.
//  Боты: 0 блуждающий, 1 осторожный, 2 стратег, 3 агрессор, 4 охотник.
// ============================================================================
const SNAKE_BOTS = [
    { id:'wander', name:'Блуждающий', letter:'W', color:'#e69f00' }, { id:'careful', name:'Осторожный', letter:'C', color:'#56b4e9' },
    { id:'strategist', name:'Стратег', letter:'S', color:'#009e73' }, { id:'aggressor', name:'Агрессор', letter:'A', color:'#d55e00' },
    { id:'hunter', name:'Охотник', letter:'H', color:'#cc79a7' }
];
// Размеры: классика 28×14 = 392 клетки. Меняйте здесь.
const SNAKE_MODES = {
    classic: { title:'Классика', W:28, H:14, bots:0, bonus:false, obstacles:false, end:'death', food:1 },
    big:     { title:'Увеличенная классика', W:40, H:20, large:[48, 24], bots:0, bonus:true, obstacles:false, end:'death', food:3 },
    last:    { title:'Классическая арена', W:40, H:20, large:[48, 24], bots:3, bonus:true, obstacles:true, end:'last', food:4 },
    arena:   { title:'Арена', W:40, H:20, large:[48, 24], bots:3, bonus:true, obstacles:true, end:'timed', food:4 },
    aggro:   { title:'Агрессивная арена', W:40, H:20, large:[48, 24], bots:3, bonus:true, obstacles:true, end:'aggro', food:3 },
    exp:     { title:'Увеличенная классическая арена [ЭКСПЕРИМЕНТАЛЬНО]', W:80, H:50, large:[100, 70], bots:14, bonus:true, obstacles:true, end:'last', food:40, experimental:true }
};
const SNAKE_SPEED = { slow:170, normal:125, fast:90 };
class SnakeSim {
    constructor(o) {
        this.o = Object.assign({ W:40, H:20, wrap:false, bots:[], player:true, food:3, bonus:true, obstacles:true, seed:'snake', aggroOnly:false }, o);
        const { W, H } = this.o; this.W = W; this.H = H; this.rng = makeRng(this.o.seed); this.t = 0; this.events = [];
        this.foods = new Map(); this.obs = new Uint8Array(W * H); this.occ = new Int16Array(W * H); this.portals = null; this.mark = new Int32Array(W * H); this.stamp = 0; this.snakes = [];
        const spots = []; const tryPlace = () => { for (let k = 0; k < 400; k++) { const x = this.rng.ri(4, W - 5), y = this.rng.ri(3, H - 4); if (spots.every(s => Math.abs(s[0] - x) + Math.abs(s[1] - y) > Math.max(8, Math.min(W, H) >> 2))) return [x, y]; } return [this.rng.ri(4, W - 5), this.rng.ri(3, H - 4)]; };
        const list = []; if (this.o.player) list.push({ kind:'player', bot:-1 }); this.o.bots.forEach(b => list.push({ kind:'bot', bot:b }));
        list.forEach((it, i) => {
            const [x, y] = tryPlace(); spots.push([x, y]); const toC = Math.abs(W / 2 - x) > Math.abs(H / 2 - y) ? (W / 2 > x ? 0 : 2) : (H / 2 > y ? 1 : 3), d = DIRS4[toC];
            const body = [y * W + x, (y - d[1]) * W + x - d[0], (y - 2 * d[1]) * W + x - 2 * d[0]];
            this.snakes.push({ id:i, kind:it.kind, bot:it.bot, body, dir:toC, nd:toC, alive:true, grow:0, shield:0, boost:0, kills:0, ate:0, lastEat:0, born:0, maxLen:3, target:-1, name:it.kind === 'player' ? 'Вы' : SNAKE_BOTS[it.bot].name + (list.filter(z => z.bot === it.bot).length > 1 ? ' ' + (i + 1) : ''), color:it.kind === 'player' ? null : SNAKE_BOTS[it.bot].color, letter:it.kind === 'player' ? '@' : SNAKE_BOTS[it.bot].letter });
        });
        this.snakes.forEach(s => s.body.forEach(c => { this.occ[c] = s.id + 1; }));
        for (let i = 0; i < this.o.food; i++) this.spawnFood('food');
        this.bonusT = 150; this.obsT = 160; this.portalT = 0;
    }
    inb(x, y) { return x >= 0 && y >= 0 && x < this.W && y < this.H; }
    cellAfter(i, d) { const W = this.W, x = i % W, y = (i / W) | 0; let nx = x + DIRS4[d][0], ny = y + DIRS4[d][1]; if (this.o.wrap) { nx = (nx + W) % W; ny = (ny + this.H) % this.H; } else if (!this.inb(nx, ny)) return -1; return ny * W + nx; }
    emptyCell(near, minD) {
        for (let k = 0; k < 120; k++) { const c = this.rng.ri(0, this.W * this.H - 1); if (this.occ[c] || this.obs[c] || this.foods.has(c)) continue; if (this.portals && this.portals.cells.includes(c)) continue;
            if (near) { const bad = near.some(h => Math.abs((h % this.W) - (c % this.W)) + Math.abs(((h / this.W) | 0) - ((c / this.W) | 0)) < minD); if (bad) continue; } return c; }
        return -1;
    }
    spawnFood(type) { const c = this.emptyCell(); if (c >= 0) this.foods.set(c, type); return c; }
    heads() { return this.snakes.filter(s => s.alive).map(s => s.body[0]); }
    blocked() { const b = new Uint8Array(this.W * this.H); b.set(this.obs); for (const s of this.snakes) if (s.alive) for (const c of s.body) b[c] = 1; return b; }
    // заливка свободных клеток от start (до cap клеток)
    area(start, blocked, cap) {
        if (blocked[start]) return 0; const st = ++this.stamp, q = [start]; this.mark[start] = st; let n = 0;
        while (q.length && n < cap) { const c = q.pop(); n++; for (let d = 0; d < 4; d++) { const j = this.cellAfter(c, d); if (j >= 0 && this.mark[j] !== st && !blocked[j]) { this.mark[j] = st; q.push(j); } } }
        return n;
    }
    // ---- ИИ ----
    options(s, blocked) { const out = []; for (let d = 0; d < 4; d++) { if (d === (s.dir + 2) % 4) continue; const c = this.cellAfter(s.body[0], d); out.push({ d, c, safe:c >= 0 && !blocked[c] }); } return out; }
    nearestFood(from) { let best = -1, bd = 1e9; const W = this.W, x = from % W, y = (from / W) | 0; for (const c of this.foods.keys()) { if (this.foods.get(c) === 'poison') continue; const dd = Math.abs((c % W) - x) + Math.abs(((c / W) | 0) - y); if (dd < bd) { bd = dd; best = c; } } return best; }
    manh(a, b) { const W = this.W; return Math.abs((a % W) - (b % W)) + Math.abs(((a / W) | 0) - ((b / W) | 0)); }
    firstStepTo(s, goal, blocked, maxN) {          // BFS от головы к цели, возвращает направление первого шага
        const W = this.W, head = s.body[0], par = new Map(); par.set(head, -1); const q = [head]; let found = false;
        for (let h = 0; h < q.length && q.length < maxN; h++) { const c = q[h]; if (c === goal) { found = true; break; } for (let d = 0; d < 4; d++) { if (c === head && d === (s.dir + 2) % 4) continue; const j = this.cellAfter(c, d); if (j < 0 || par.has(j) || (blocked[j] && j !== goal)) continue; par.set(j, c); q.push(j); } }
        if (!found) return -1; let c = goal; while (par.get(c) !== head) { c = par.get(c); if (c === undefined || c === -1) return -1; }
        for (let d = 0; d < 4; d++) if (this.cellAfter(head, d) === c) return d; return -1;
    }
    decide(s) {
        const blocked = this.blocked(), opts = this.options(s, blocked), safe = opts.filter(o => o.safe), rng = this.rng, head = s.body[0], len = s.body.length;
        if (!opts.length) return s.dir;
        const pick = arr => arr[rng.ri(0, arr.length - 1)];
        const others = this.snakes.filter(o => o.alive && o !== s);
        const towardFood = list => { const f = this.nearestFood(head); if (f < 0) return pick(list); return list.slice().sort((a, b) => this.manh(a.c, f) - this.manh(b.c, f))[0]; };
        if (s.bot === 0) {                                   // блуждающий: тянется к еде, опасность замечает поздно
            if (rng.chance(.05)) return pick(opts).d;
            const want = towardFood(opts.filter(o => o.c >= 0).length ? opts.filter(o => o.c >= 0) : opts);
            if (want.safe || !rng.chance(.45)) return want.d; return (safe.length ? towardFood(safe) : want).d;
        }
        // клетки, в которые чужая голова может прийти на этом же ходу: столкновение голова в голову убивает обеих
        const danger = new Set(); others.forEach(o => { for (let d = 0; d < 4; d++) { if (d === (o.dir + 2) % 4) continue; const c = this.cellAfter(o.body[0], d); if (c >= 0) danger.add(c); } });
        const safe0 = safe, calmOf = list => { const calm = list.filter(o => !danger.has(o.c)); return calm.length ? calm : list; };
        safe.splice(0, safe.length, ...calmOf(safe0));
        if (s.bot === 1) {                                    // осторожный: не заходит в клетку, из которой нет выхода на следующем шаге
            const open1 = c => { let n = 0; for (let d = 0; d < 4; d++) { const j = this.cellAfter(c, d); if (j >= 0 && !blocked[j] && j !== head) n++; } return n; };
            const roomy = safe.filter(o => open1(o.c) >= 1);
            const pool = roomy.length ? roomy : safe; return (pool.length ? towardFood(pool) : opts[0]).d;
        }
        const cap = Math.min(len * 2 + 8, 260);
        const byArea = list => list.map(o => ({ o, a:this.area(o.c, blocked, cap) })).sort((x, y) => y.a - x.a);
        const strategist = () => {
            if (!safe.length) return opts[0].d; const f = this.nearestFood(head);
            const d0 = f >= 0 ? this.firstStepTo(s, f, blocked, 700) : -1, scored = byArea(safe);
            const cand = safe.find(o => o.d === d0); if (cand && scored.find(z => z.o === cand).a >= Math.min(len + 2, cap)) return cand.d; return scored[0].o.d;
        };
        if (s.bot === 2) return strategist();
        const predict = (o, k) => { let c = o.body[0]; for (let i = 0; i < k; i++) { const n = this.cellAfter(c, o.dir); if (n < 0) break; c = n; } return c; };
        if (s.bot === 3) {                                   // агрессор: перерезает путь любой змее
            const targets = (this.o.aggroOnly ? others.filter(o => o.kind === 'player') : others).filter(o => this.manh(o.body[0], head) < 22);
            let best = null, bv = 99;
            for (const o of safe) for (const t of targets) for (let k = 2; k <= 4; k++) { const pc = predict(t, k), v = this.manh(o.c, pc) + k; if (v < bv && this.manh(o.c, pc) <= k) { bv = v; best = o; } }
            if (best && this.area(best.c, blocked, cap) >= Math.min(len, cap)) return best.d;
            return strategist();
        }
        // охотник: липнет к цели
        let tgt = others.find(o => o.id === s.target); const pool = this.o.aggroOnly ? others.filter(o => o.kind === 'player') : others;
        if (!tgt || !tgt.alive || this.manh(tgt.body[0], head) > 36) { tgt = pool.slice().sort((a, b) => this.manh(a.body[0], head) - this.manh(b.body[0], head))[0]; s.target = tgt ? tgt.id : -1; }
        if (!tgt) return strategist();
        const dist = this.manh(tgt.body[0], head), goal0 = predict(tgt, Math.min(4, Math.max(1, dist >> 2)));
        let goal = goal0; if (blocked[goal]) goal = tgt.body[0];
        const d0 = this.firstStepTo(s, goal, blocked, 900), cand = safe.find(o => o.d === d0);
        if (cand && this.area(cand.c, blocked, cap) >= Math.min(len, cap)) return cand.d;
        return strategist();
    }
    // ---- ход ----
    effectsOnEat(s, type) {
        if (type === 'food') { s.grow += 1; s.ate++; s.lastEat = this.t; }
        else if (type === 'speed') { s.boost = 70; this.events.push({ t:'bonus', s:s.id, kind:'speed' }); }
        else if (type === 'shield') { s.shield = Math.min(2, s.shield + 1); this.events.push({ t:'bonus', s:s.id, kind:'shield' }); }
        else if (type === 'poison') { for (let k = 0; k < 3 && s.body.length > 2; k++) this.occ[s.body.pop()] = 0; this.events.push({ t:'bonus', s:s.id, kind:'poison' }); }
    }
    kill(s, why) { if (!s.alive) return; s.alive = false; s.died = this.t; s.why = why; this.events.push({ t:'dead', s:s.id, why });
        s.body.forEach((c, k) => { this.occ[c] = 0; if (k % 2 === 0 && !this.foods.has(c) && !this.obs[c]) this.foods.set(c, 'food'); }); }
    stepRound(movers) {
        const W = this.W, plan = new Map(), tails = new Set();
        movers.forEach(s => { s.dir = s.nd; const th = this.cellAfter(s.body[0], s.dir); plan.set(s, th); const eats = th >= 0 && this.foods.has(th) && this.foods.get(th) !== 'poison'; if (!(eats || s.grow > 0)) tails.add(s.body[s.body.length - 1]); });
        const dead = new Map(), stay = new Set();
        const hit = (s, why) => { if (s.shield > 0) { s.shield--; stay.add(s); this.events.push({ t:'shield', s:s.id }); } else dead.set(s, why); };
        movers.forEach(s => {
            let th = plan.get(s);
            if (th < 0) return hit(s, 'wall');
            if (this.portals && this.portals.cells.includes(th)) { const o = this.portals.cells[0] === th ? this.portals.cells[1] : this.portals.cells[0]; const n2 = this.cellAfter(o, s.dir); if (n2 >= 0 && !this.obs[n2]) { th = n2; plan.set(s, th); } }
            if (this.obs[th]) return hit(s, 'obstacle');
            if (this.occ[th] && !tails.has(th)) { const o = this.snakes[this.occ[th] - 1]; return hit(s, 'body:' + o.id); }
        });
        // голова в голову и обмен местами
        const byCell = new Map(); movers.forEach(s => { if (dead.has(s) || stay.has(s)) return; const c = plan.get(s); (byCell.get(c) || byCell.set(c, []).get(c)).push(s); });
        byCell.forEach(list => { if (list.length > 1) list.forEach(s => { if (s.shield > 0) { s.shield--; stay.add(s); } else dead.set(s, 'head'); }); });
        movers.forEach(a => movers.forEach(b => { if (a !== b && plan.get(a) === b.body[0] && plan.get(b) === a.body[0] && !dead.has(a) && !dead.has(b)) { dead.set(a, 'head'); dead.set(b, 'head'); } }));
        // применение
        movers.forEach(s => {
            if (dead.has(s)) return;
            if (stay.has(s)) return;
            const th = plan.get(s), type = this.foods.get(th); s.body.unshift(th); this.occ[th] = s.id + 1;
            if (type !== undefined) { this.foods.delete(th); this.effectsOnEat(s, type); }
            if (s.grow > 0) s.grow--; else { const t = s.body.pop(); if (this.occ[t] === s.id + 1) this.occ[t] = 0; }
            s.maxLen = Math.max(s.maxLen, s.body.length);
        });
        dead.forEach((why, s) => { const by = why.startsWith('body:') ? this.snakes[+why.slice(5)] : null; if (by && by !== s) by.kills++; this.kill(s, why.startsWith('body:') ? 'body' : why); });
    }
    tick() {
        this.t++; this.events = [];
        const alive = this.snakes.filter(s => s.alive);
        alive.forEach(s => { if (s.kind === 'bot') { const d = this.decide(s); s.nd = d; } else if (s.nd === (s.dir + 2) % 4) s.nd = s.dir; });
        this.stepRound(alive);
        const fast = this.snakes.filter(s => s.alive && s.boost > 0); fast.forEach(s => { s.boost--; if (s.kind === 'bot') s.nd = this.decide(s); });
        if (fast.length) this.stepRound(fast.filter(s => s.alive));
        while (this.foods.size - [...this.foods.values()].filter(v => v !== 'food').length < this.o.food) { if (this.spawnFood('food') < 0) break; }
        if (this.o.bonus) {
            if (--this.bonusT <= 0) { this.bonusT = this.rng.ri(120, 220); const k = this.rng.pick(['speed', 'shield', 'poison', 'poison']); this.spawnFood(k); if (this.rng.chance(.3) && !this.portals) { const a = this.emptyCell(), b = this.emptyCell(); if (a >= 0 && b >= 0) { this.portals = { cells:[a, b], t:200 }; } } }
            if (this.portals && --this.portals.t <= 0) this.portals = null;
        }
        if (this.o.obstacles && --this.obsT <= 0 && this.obs.reduce((a, b) => a + b, 0) < Math.max(6, (this.W * this.H) >> 6)) {
            this.obsT = this.rng.ri(120, 200); const c = this.emptyCell(this.heads(), 6); if (c >= 0) { this.obs[c] = 1; this.events.push({ t:'obstacle', c }); }
        }
    }
}
// Партия без графики: возвращает итог по типам ботов (для admin test_opt)
function simSnakeMatch(o, maxTicks) {
    const sim = new SnakeSim(Object.assign({ player:false }, o)); let ticks = 0, lastAlive = sim.snakes.length;
    while (ticks < maxTicks) { sim.tick(); ticks++; const alive = sim.snakes.filter(s => s.alive); if (alive.length <= 1) break; }
    const alive = sim.snakes.filter(s => s.alive), winner = alive.length ? alive.slice().sort((a, b) => b.body.length - a.body.length)[0] : null;
    const idle = sim.snakes.filter(s => s.alive && ticks - s.lastEat > 1200).length;
    return { ticks, winner, idle, sim };
}

// ---------- игра ----------
SnakeSim.prototype.addBot = function (type) {
    const c = this.emptyCell(this.heads(), 10); if (c < 0) return null; const W = this.W, x = c % W, y = (c / W) | 0;
    if (x < 3 || y < 3 || x > W - 4 || y > this.H - 4) return null;
    const d = 0, body = [c, c - 1, c - 2]; if (body.some(b => this.occ[b] || this.obs[b])) return null;
    const s = { id:this.snakes.length, kind:'bot', bot:type, body, dir:d, nd:d, alive:true, grow:0, shield:0, boost:0, kills:0, ate:0, lastEat:this.t, born:this.t, maxLen:3, target:-1, name:SNAKE_BOTS[type].name, color:SNAKE_BOTS[type].color, letter:SNAKE_BOTS[type].letter };
    this.snakes.push(s); body.forEach(b => { this.occ[b] = s.id + 1; }); return s;
};
function runSnake(key, o) {
    const M = SNAKE_MODES[key], rng = makeRng('snk:' + Date.now());
    const [W, H] = o.large && M.large ? M.large : [M.W, M.H];
    let bots = [];
    if (key === 'aggro') for (let i = 0; i < o.bots; i++) bots.push(i % 2 ? 4 : 3);
    else if (key === 'exp') for (let i = 0; i < o.bots; i++) bots.push(i % 5); else bots = rng.shuffle([0, 1, 2, 3, 4]).slice(0, o.bots);
    const sim = new SnakeSim({ W, H, wrap:o.wrap, bots, player:true, food:M.food * (key === 'exp' ? 1 : 1), bonus:M.bonus, obstacles:M.obstacles, seed:'snk:' + Date.now(), aggroOnly:key === 'aggro' });
    const me = sim.snakes[0], tickMs = SNAKE_SPEED[o.speed] * (state.settings.gameAssist ? 1.15 : 1), endAt = key === 'arena' ? o.minutes * 60 : 0;
    let acc = 0, t = 0, over = false, flash = null, tickAvg = 0, reduced = false, respawn = [], miniL = null, miniAt = -99, lastAte = 0, shownDead = new Set();
    const label = M.title + (o.large && M.large ? ` (${W}×${H})` : '');
    const scoreOf = win => key === 'classic' || key === 'big' ? me.body.length - 3 : (me.maxLen - 3) * 10 + me.kills * 50 + (win ? 300 : 0) + (key === 'aggro' ? Math.floor(t) * 2 : 0);
    function finish(G, win, why) {
        if (over) return; over = true; const sc = scoreOf(win), lines = [];
        sfx(win ? 'win' : 'lose'); bump('snakeRuns'); if (!M.experimental) { bump('snakeKills', me.kills); if (win && key !== 'classic' && key !== 'big') bump('snakeArenaWin'); }
        lines.push(`${win ? 'Победа! ' : ''}${why} Режим: ${label}. Очков: ${fmtNum(sc)} · длина ${me.maxLen} · съедено ${me.ate} · побеждено змей ${me.kills}${key === 'aggro' || key === 'arena' ? ' · время ' + Math.floor(t) + ' с' : ''}.`);
        if (key === 'classic') { setMax('snakeBest', sc); dailyHook('snake', sc); lines.push(`Рекорд: ${st('snakeBest')}.`); }
        if (key === 'aggro') dailyHook('arena', Math.floor(t));
        if (sc > 0 && recordScore('snake', key + (o.large ? '-L' : ''), `Змейка · ${M.title}${o.large ? ' (крупное поле)' : ''}, очков`, sc, false)) lines.push('Новый личный рекорд.');
        if (M.experimental) lines.push('Экспериментальный режим: достижения за него не даются.');
        G.end(lines, win || (key === 'classic' && sc >= 15) ? 'success' : 'error');
    }
    function tickOnce(G) {
        const t0 = performance.now(), sn = me;
        if (sn.alive) {
            let q; while ((q = G.takeTurn())) { const k = DIRS4.findIndex(a => a[0] === q[0] && a[1] === q[1]); if (k >= 0 && k !== (sn.dir + 2) % 4 && k !== sn.dir) { sn.nd = k; break; } }
            const h = G.heldDir(); if (!q && (h.x || h.y)) { const k = DIRS4.findIndex(a => a[0] === h.x && a[1] === h.y); if (k !== (sn.dir + 2) % 4) sn.nd = k; }
        }
        sim.tick(); t = sim.t * tickMs / 1000;
        for (const e of sim.events) {
            if (e.t === 'dead' && e.s === 0) G.vibrate(220);
            if (e.t === 'bonus' && e.s === 0) { sfx('unlock'); flash = [({ speed:'Ускорение!', shield:'Щит: один удар выдержан', poison:'Ядовитая еда: длина −3' })[e.kind], 2]; G.vibrate(40); }
            if (e.t === 'shield' && e.s === 0) { flash = ['Щит спас вас', 1.6]; G.vibrate(60); }
            if (e.t === 'dead' && e.s !== 0 && !shownDead.has(e.s)) { shownDead.add(e.s); if (sim.snakes[e.s].kills >= 0) { flash = [`${sim.snakes[e.s].name} погибает`, 1.4]; } }
        }
        if (me.ate > lastAte) { sfx('eat'); lastAte = me.ate; if (key === 'classic') { dailyHook('snake', me.body.length - 3); setMax('snakeBest', me.body.length - 3); } }
        if (key === 'aggro') { // боты возрождаются, чтобы давление не пропадало
            sim.snakes.forEach(s => { if (!s.alive && s.kind === 'bot' && !s.queued) { s.queued = true; respawn.push([sim.t + 40, s.bot]); } });
            respawn = respawn.filter(([at, b]) => { if (sim.t >= at) { const n = sim.addBot(b); return !n; } return true; });
        }
        const ms = performance.now() - t0; tickAvg = tickAvg * .85 + ms * .15;
        if (!reduced && key === 'exp' && tickAvg > 22) reduceLoad(G);
        if (!me.alive) return finish(G, false, me.why === 'wall' ? 'Врезались в стену.' : me.why === 'head' ? 'Лоб в лоб: погибли обе змеи.' : me.why === 'obstacle' ? 'Врезались в препятствие.' : 'Врезались в тело змеи.');
        const aliveBots = sim.snakes.filter(s => s.alive && s !== me).length;
        if ((key === 'last' || key === 'exp') && aliveBots === 0) return finish(G, true, 'Вы последний выживший.');
        if (key === 'arena' && t >= endAt) { const best = Math.max(...sim.snakes.filter(s => s.alive).map(s => s.body.length)); finish(G, me.body.length >= best, me.body.length >= best ? 'Время вышло: вы самая длинная змея.' : 'Время вышло: есть змея длиннее.'); }
    }
    function reduceLoad(G) {
        reduced = true; const bs = sim.snakes.filter(s => s.alive && s.kind === 'bot'), k = Math.ceil(bs.length * .25);
        bs.sort((a, b) => sim.manh(b.body[0], me.body[0]) - sim.manh(a.body[0], me.body[0])).slice(0, k).forEach(s => sim.kill(s, 'removed'));
        flash = [`Нагрузка снижена: ботов стало меньше на ${k}`, 3];
    }
    print(`═══ ЗМЕЙКА · ${label}${bots.length ? ' · ботов ' + bots.length : ''}${o.wrap ? ' · сквозь стены' : ''}${key === 'arena' ? ' · ' + o.minutes + ' мин' : ''} ═══`, 'head');
    if (bots.length) print('Боты: W блуждающий, C осторожный, S стратег, A агрессор, H охотник. Бонусы: » ускорение, ◎ щит, ✕ яд (длина −3), порталы. Врезавшийся в чужое тело погибает; лоб в лоб — погибают обе.', 'dim');
    else print('Стрелки/WASD, свайп или джойстик. P — пауза, Q — выход.', 'dim');
    const G = geRun({ name:'snake', title:'Змейка', aspect:key === 'classic' ? .5 : .64,
        onQuit(G) { finish(G, false, 'Вы вышли из игры.'); },
        onCancel() { if (key === 'classic') setMax('snakeBest', me.body.length - 3); },
        onLowFps(G) { if (key === 'exp' && !reduced) G.offer('Мало кадров: убрать часть ботов', () => reduceLoad(G)); },
        update(dt, G) { if (over) return; if (flash) { flash[1] -= dt; if (flash[1] <= 0) flash = null; } acc += dt * 1000; let n = 0; while (acc >= tickMs && n++ < 3 && !over) { tickOnce(G); acc -= tickMs; } if (n >= 3) acc = 0; },
        draw(c, G) {
            const T = G.T, bigBoard = W * H > 900, view = bigBoard ? (G.w < 480 ? 16 : 32) : W, ts = Math.max(12, Math.min(34, Math.floor(G.w / Math.min(W, view))));
            c.fillStyle = T.bg; c.fillRect(0, 0, G.w, G.h);
            const wpx = W * ts, hpx = H * ts, hd = me.body[0];
            geCamera(G, ((hd % W) + .5) * ts, (((hd / W) | 0) + .5) * ts, wpx, hpx);
            c.save(); c.translate(-G.cam.x, -G.cam.y);
            c.strokeStyle = o.wrap ? T.dim : T.fg; c.lineWidth = 2; c.setLineDash(o.wrap ? [6, 6] : []); c.strokeRect(0, 0, wpx, hpx); c.setLineDash([]);
            const x0 = Math.max(0, Math.floor(G.cam.x / ts)), y0 = Math.max(0, Math.floor(G.cam.y / ts)), x1 = Math.min(W - 1, Math.ceil((G.cam.x + G.w) / ts)), y1 = Math.min(H - 1, Math.ceil((G.cam.y + G.h) / ts));
            c.fillStyle = T.dim; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (sim.obs[y * W + x]) { c.fillRect(x * ts + 1, y * ts + 1, ts - 2, ts - 2); c.strokeStyle = T.bg; c.beginPath(); c.moveTo(x * ts + 3, y * ts + 3); c.lineTo((x + 1) * ts - 3, (y + 1) * ts - 3); c.stroke(); }
            const inV = i => { const x = i % W, y = (i / W) | 0; return x >= x0 && x <= x1 && y >= y0 && y <= y1; };
            sim.foods.forEach((kind, i) => { if (!inV(i)) return; const X = (i % W) * ts + ts / 2, Y = ((i / W) | 0) * ts + ts / 2;
                if (kind === 'food') { c.fillStyle = T.warn; c.beginPath(); c.arc(X, Y, ts * .26, 0, 7); c.fill(); }
                else { c.strokeStyle = kind === 'poison' ? T.err : T.ok; c.lineWidth = 2; c.beginPath(); c.arc(X, Y, ts * .36, 0, 7); c.stroke(); geText(c, ({ speed:'»', shield:'◎', poison:'✕' })[kind], X, Y, ts * .55, kind === 'poison' ? T.err : T.ok, 'center', true); } });
            if (sim.portals) sim.portals.cells.forEach((p, k) => { if (!inV(p)) return; const X = (p % W) * ts + ts / 2, Y = ((p / W) | 0) * ts + ts / 2; c.strokeStyle = GE_HUES[1 + k * 3]; c.lineWidth = 3; c.beginPath(); c.arc(X, Y, ts * .38, 0, 7); c.stroke(); geText(c, 'O', X, Y, ts * .5, GE_HUES[1 + k * 3], 'center', true); });
            sim.snakes.forEach(s => {
                if (!s.alive) return; const col = s.color || T.fg;
                s.body.forEach((cell, k) => { if (!inV(cell)) return; const X = (cell % W) * ts, Y = ((cell / W) | 0) * ts; c.globalAlpha = k === 0 ? 1 : .82; c.fillStyle = col; c.fillRect(X + 1, Y + 1, ts - 2, ts - 2);
                    if (k > 0 && k % 3 === 0) { c.fillStyle = 'rgba(0,0,0,.28)'; c.fillRect(X + ts * .3, Y + ts * .3, ts * .4, ts * .4); } c.globalAlpha = 1; });
                const h = s.body[0]; if (inV(h)) { const X = (h % W) * ts + ts / 2, Y = ((h / W) | 0) * ts + ts / 2; geText(c, s.letter, X, Y, ts * .62, T.bg, 'center', true); if (s.shield > 0) { c.strokeStyle = T.ok; c.lineWidth = 2; c.beginPath(); c.arc(X, Y, ts * .62, 0, 7); c.stroke(); } if (s.boost > 0) geText(c, '»', X + ts * .55, Y - ts * .5, ts * .5, T.warn); }
            });
            c.restore();
            c.fillStyle = 'rgba(0,0,0,.6)'; c.fillRect(0, 0, Math.min(G.w, 360), 34);
            geText(c, `${M.title}${endAt ? ' · осталось ' + Math.max(0, Math.ceil(endAt - t)) + ' с' : ''} · длина ${me.body.length} · очки ${key === 'classic' || key === 'big' ? me.body.length - 3 : scoreOf(false)}`, G.hudX, 12, 13, T.fg, 'left');
            geText(c, `${me.shield ? 'щит ' : ''}${me.boost ? 'ускорение ' : ''}${bots.length ? 'живых ботов ' + sim.snakes.filter(s => s.alive && s !== me).length : ''}`.trim() || ' ', G.hudX, 27, 12, T.warn, 'left');
            if (bots.length && G.w >= 520) { const top = sim.snakes.filter(s => s.alive).sort((a, b) => b.body.length - a.body.length).slice(0, 5); top.forEach((s, i) => geText(c, `${s.letter} ${s.name} ${s.body.length}`, G.w - 8, 100 + i * 14, 12, s.color || T.fg, 'right')); }
            if (flash) geText(c, flash[0], G.w / 2, G.h - 18, 15, T.warn, 'center', true);
            if (bigBoard) {
                if (!miniL || G.frames - miniAt > 7) { miniAt = G.frames; miniL = geMiniLayer(W, H, (x, y) => { const i = y * W + x; if (sim.obs[i]) return 'rgba(120,160,120,.9)'; const sn = sim.occ[i] ? sim.snakes[sim.occ[i] - 1] : null; return sn ? (sn.color || T.fg) : null; }, key === 'exp' ? 1 : 2); }
                geDrawMini(c, miniL, G.w - (G.w < 480 ? 82 : 112), 6, G.w < 480 ? 76 : 106, G.w < 480 ? 50 : 70, [], { x:Math.floor(G.cam.x / ts), y:Math.floor(G.cam.y / ts), w:G.w / ts, h:G.h / ts });
            }
        }
    });
    G.snake = sim; return G;
}
def('snake', { d:'змейка: классика, арены с ботами, экспериментальное поле', u:'snake [classic|big|last|arena|aggro|exp] [боты 1-5] [3|5|10] [wrap] [slow|fast] [large]',
    ex:['snake','snake big','snake last 3','snake arena 4 5','snake aggro 3','snake exp'],
    more:'  Режимы: classic — как раньше (28×14); big — увеличенная; last — классическая арена с ботами (последний выживший); arena — арена на время (3, 5 или 10 минут, нужно быть живым и самым длинным);\n  aggro — агрессивная арена (только агрессоры и охотники, цель — вы; считается время выживания); exp — ЭКСПЕРИМЕНТАЛЬНЫЙ огромный режим (10–20 ботов, без достижений).\n  Число после режима — ботов (в exp до 20), следом минуты для arena. wrap — сквозь стены; slow/fast — скорость; large — поле 48×24 (в exp 100×70).\n  Боты: W блуждающий, C осторожный, S стратег, A агрессор, H охотник. Бонусы: » ускорение, ◎ щит, ✕ яд, порталы; со временем появляются препятствия.\n  Стрелки/WASD, свайп или джойстик. P — пауза, Q — выход. Размеры режимов — в SNAKE_MODES (js/75-snake.js).',
    fn(args) {
        let key = 'classic', bots = null, minutes = 5, wrap = false, speed = 'normal', large = false; const nums = [];
        for (const a of args.map(x => x.toLowerCase())) { if (SNAKE_MODES[a]) key = a; else if (a === 'wrap') wrap = true; else if (SNAKE_SPEED[a]) speed = a; else if (a === 'large') large = true; else if (/^\d+$/.test(a)) nums.push(+a); else return err('Формат: snake [classic|big|last|arena|aggro|exp] [боты] [минуты] [wrap] [slow|fast] [large]'); }
        const M = SNAKE_MODES[key];
        if (key === 'arena') { if (nums.length === 1) { if (nums[0] === 10) minutes = 10; else bots = nums[0]; } else if (nums.length >= 2) { bots = nums[0]; minutes = nums[1]; } if (![3, 5, 10].includes(minutes)) return err('Время арены: 3, 5 или 10 минут.'); }
        else if (nums.length) bots = nums[0];
        if (bots === null) bots = M.bots; if (!M.bots && args.some(a => /^\d+$/.test(a))) return err('В этом режиме ботов нет.');
        const maxB = key === 'exp' ? 20 : 5, minB = key === 'exp' ? 10 : M.bots ? 1 : 0;
        if (bots < minB || bots > maxB) return err(`Число ботов в этом режиме: ${minB}–${maxB}.`);
        const go = () => runSnake(key, { bots, minutes, wrap, speed, large });
        if (M.experimental) { print('⚠ Экспериментальный режим: огромное поле и много ботов. Нагрузка высокая, достижения не даются, рекорды отдельные.', 'warn'); ask('Продолжить? [Y/N]> ', t => { const k = t.trim().toLowerCase(); if (YES.includes(k)) { endGame(); go(); } else if (NO.includes(k)) endGame('Отменено.'); else print('Введите Y или N.', 'dim'); }); return; }
        go();
    } });
