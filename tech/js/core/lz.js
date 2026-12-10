// ============================================================================
//  core/lz.js — LZW-сжатие текста в строку UTF-16 (15 бит на символ), без потерь.
//  LZ.pack(текст) -> строка;  LZ.unpack(строка) -> текст или null (если данные испорчены).
//  Формат: 3 символа заголовка (число бит, база 2^15) + биты по 15 в символе (+32, без управляющих).
//  Коды LZW: 0..255 — байты UTF-8, новые записи с 258, ширина кода растёт от 9 до 16 бит.
// ============================================================================
const LZ = (() => {
    const OFF = 32, MAXB = 16, FIRST = 258, B15 = 32768;
    const enc = new TextEncoder(), dec = new TextDecoder('utf-8', { fatal: true });

    function pack(text) {
        const data = enc.encode(String(text));
        if (!data.length) return '';
        const dict = new Map();
        let next = FIRST, width = 9, acc = 0, nb = 0, totalBits = 0;
        const out = [];
        const put = code => {
            acc = (acc << width) | code; nb += width; totalBits += width;
            while (nb >= 15) { const sh = nb - 15; out.push(String.fromCharCode(((acc >>> sh) & 0x7FFF) + OFF)); acc &= (1 << sh) - 1; nb = sh; }
        };
        let cur = data[0];
        for (let i = 1; i < data.length; i++) {
            const b = data[i], k = cur * 256 + b, hit = dict.get(k);
            if (hit !== undefined) { cur = hit; continue; }
            put(cur);
            if (next < (1 << MAXB)) { dict.set(k, next++); if (next > (1 << width) && width < MAXB) width++; }
            cur = b;
        }
        put(cur);
        if (nb > 0) out.push(String.fromCharCode(((acc << (15 - nb)) & 0x7FFF) + OFF));
        const h = [totalBits % B15, Math.floor(totalBits / B15) % B15, Math.floor(totalBits / (B15 * B15))];
        return h.map(v => String.fromCharCode(v + OFF)).join('') + out.join('');
    }

    function unpack(str) {
        try {
            str = String(str);
            if (str === '') return '';
            if (str.length < 4) return null;
            const total = (str.charCodeAt(0) - OFF) + (str.charCodeAt(1) - OFF) * B15 + (str.charCodeAt(2) - OFF) * B15 * B15;
            const body = str.slice(3);
            if (Math.ceil(total / 15) !== body.length) return null;
            let pos = 0;
            const read = w => {
                let v = 0;
                for (let i = 0; i < w; i++, pos++) {
                    const ch = body.charCodeAt((pos / 15) | 0) - OFF, bit = (ch >>> (14 - pos % 15)) & 1;
                    v = (v << 1) | bit;
                }
                return v;
            };
            const dP = [], dB = [];
            let next = FIRST, width = 9, prev = -1;
            const out = [];
            const expand = code => { const t = []; while (code >= FIRST) { t.push(dB[code]); code = dP[code]; } t.push(code); return t.reverse(); };
            while (pos + width <= total) {
                const code = read(width);
                let bytes;
                if (code < 256) bytes = [code];
                else if (code >= FIRST && code < next) bytes = expand(code);
                else if (code === next && prev >= 0) { bytes = expand(prev); bytes.push(bytes[0]); }
                else return null;
                for (let i = 0; i < bytes.length; i++) out.push(bytes[i]);
                if (prev >= 0 && next < (1 << MAXB)) { dP[next] = prev; dB[next] = bytes[0]; next++; }
                if (next + 1 > (1 << width) && width < MAXB) width++;
                prev = code;
            }
            if (pos !== total) return null;
            return dec.decode(Uint8Array.from(out));
        } catch (e) { return null; }
    }
    return { pack, unpack };
})();
