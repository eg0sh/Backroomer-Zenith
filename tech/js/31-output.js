// ---------- Вывод ----------
function printLine(text = '', cls = '', style = '') {
    const div = document.createElement('div');
    div.className = 'line ' + cls;
    if (style) div.style.cssText = style;
    div.textContent = text;
    output.appendChild(div);
    output.scrollTop = output.scrollHeight;
    return div;
}
function print(text = '', cls = '', style = '') {
    String(text).split('\n').forEach(l => printLine(l, cls, style));
}
const rand = a => a[Math.floor(Math.random() * a.length)];
let busy = false, skipType = false;

function typeLine(text, cls = '', delay = 18) {
    return new Promise(res => {
        const div = document.createElement('div'); div.className = 'line ' + cls; output.appendChild(div);
        if (instantText()) { div.textContent = text; output.scrollTop = output.scrollHeight; res(); return; }
        let i = 0;
        const t = setInterval(() => {
            if (skipType) i = text.length; else { i++; if (i % 3 === 0) sfx('key'); }
            div.textContent = text.slice(0, i);
            output.scrollTop = output.scrollHeight;
            if (i >= text.length) { clearInterval(t); res(); }
        }, delay);
    });
}
async function typeText(text, cls = '', delay = 18) {
    for (const l of String(text).split('\n')) await typeLine(l, cls, delay);
}

// ---------- Звук ----------
let audioCtx = null, userActive = false, waking = false;
['keydown', 'pointerdown', 'touchstart'].forEach(ev => document.addEventListener(ev, () => { userActive = true; }, true));

const SFX = {
    key:[900,.02,'square',.02], enter:[500,.05,'square',.04], error:[140,.25,'sawtooth',.06],
    ach:[880,.35,'sine',.08], glitch:[60,.3,'sawtooth',.05],
    stageA:[1047,.4,'sine',.1], stageB:[1319,.4,'sine',.1], stageC:[1568,.9,'sine',.12],
    tick:[320,.04,'square',.03], eat:[760,.07,'square',.04], win:[1175,.3,'sine',.08],
    lose:[110,.5,'sawtooth',.06], login:[660,.18,'triangle',.07], unlock:[990,.25,'triangle',.07]
};
function tone(type) {
    const P = SFX[type]; if (!P) return;
    const o = audioCtx.createOscillator(), g = audioCtx.createGain(), t = audioCtx.currentTime;
    o.frequency.value = P[0]; o.type = P[2];
    g.gain.setValueAtTime(P[3] * (state.settings.volSfx / 100), t);
    g.gain.exponentialRampToValueAtTime(.0001, t + P[1]);
    o.connect(g); g.connect(audioCtx.destination);
    o.start(t); o.stop(t + P[1]);
}
function sfx(type) {
    if (state.sound === false || !userActive || !state.settings.volSfx) return;
    try {
        audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
        if (audioCtx.state !== 'running') {
            if (!waking) { waking = true; audioCtx.resume().then(() => { waking = false; tone(type); }).catch(() => { waking = false; }); }
            return;
        }
        tone(type);
    } catch (e) {}
}

