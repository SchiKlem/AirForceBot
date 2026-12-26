// Kleiner GIF-Encoder für das Glücksrad. Der eingebaute Encoder von @napi-rs/canvas speichert jedes Bild komplett,
// hier landen nur die Pixel im GIF, die sich geändert haben. Das hält lange Animationen unter dem Upload-Limit von Discord.

const TRANSPARENT = 255;
const MAX_COLORS = 255;

// ---------- Farbpalette (Median-Cut) ----------

// Farben werden in ein Raster mit 6 Bit pro Kanal einsortiert
const GRID_SIZE = 1 << 18;

function countColors(histogram, rgba) {
    for (let i = 0; i < rgba.length; i += 4) {
        histogram[((rgba[i] >> 2) << 12) | ((rgba[i + 1] >> 2) << 6) | (rgba[i + 2] >> 2)]++;
    }
}

function makeBox(colors) {
    const min = [63, 63, 63];
    const max = [0, 0, 0];
    let count = 0;
    for (const c of colors) {
        count += c.weight;
        for (let k = 0; k < 3; k++) {
            if (c.v[k] < min[k]) min[k] = c.v[k];
            if (c.v[k] > max[k]) max[k] = c.v[k];
        }
    }
    const range = max.map((m, k) => m - min[k]);
    const axis = range.indexOf(Math.max(...range));
    return { colors, count, axis, score: range[axis] * Math.sqrt(count) };
}

function buildPalette(histogram) {
    const colors = [];
    for (let key = 0; key < histogram.length; key++) {
        // Wurzel, damit kleine, aber wichtige Farben (Text, Lichter) nicht vom Hintergrund verdrängt werden
        if (histogram[key]) colors.push({ v: [key >> 12, (key >> 6) & 63, key & 63], weight: Math.sqrt(histogram[key]) });
    }

    const boxes = [makeBox(colors)];
    while (boxes.length < MAX_COLORS) {
        let best = -1;
        for (let i = 0; i < boxes.length; i++) {
            if (boxes[i].colors.length > 1 && (best < 0 || boxes[i].score > boxes[best].score)) best = i;
        }
        if (best < 0) break;

        const { colors: list, axis, count } = boxes[best];
        list.sort((a, b) => a.v[axis] - b.v[axis]);
        let sum = 0;
        let cut = 0;
        while (cut < list.length - 1 && sum + list[cut].weight <= count / 2) sum += list[cut++].weight;
        cut = Math.max(1, cut);
        boxes.splice(best, 1, makeBox(list.slice(0, cut)), makeBox(list.slice(cut)));
    }

    return boxes.map(box => [0, 1, 2].map(k => {
        const mean = box.colors.reduce((s, c) => s + c.v[k] * c.weight, 0) / box.count;
        return Math.min(255, Math.round(mean * 255 / 63));
    }));
}

// Nächste Palettenfarbe für jede Rasterfarbe, erst bei Bedarf berechnet
function createMapper(palette) {
    const cache = new Int16Array(GRID_SIZE).fill(-1);
    return key => {
        if (cache[key] >= 0) return cache[key];
        const r = (key >> 12) * 255 / 63;
        const g = ((key >> 6) & 63) * 255 / 63;
        const b = (key & 63) * 255 / 63;
        let best = 0;
        let bestDistance = Infinity;
        for (let i = 0; i < palette.length; i++) {
            const dr = r - palette[i][0];
            const dg = g - palette[i][1];
            const db = b - palette[i][2];
            const distance = dr * dr * 3 + dg * dg * 4 + db * db * 2;
            if (distance < bestDistance) {
                bestDistance = distance;
                best = i;
            }
        }
        cache[key] = best;
        return best;
    };
}

// ---------- LZW ----------

class ByteWriter {
    constructor() {
        this.buffer = Buffer.allocUnsafe(1 << 20);
        this.length = 0;
    }

    byte(value) {
        if (this.length === this.buffer.length) {
            const bigger = Buffer.allocUnsafe(this.buffer.length * 2);
            this.buffer.copy(bigger);
            this.buffer = bigger;
        }
        this.buffer[this.length++] = value;
    }

    short(value) {
        this.byte(value & 255);
        this.byte((value >> 8) & 255);
    }

    bytes(values) {
        for (const value of values) this.byte(value);
    }

    finish() {
        return Buffer.from(this.buffer.subarray(0, this.length));
    }
}

const HASH_SIZE = 1 << 14;
const hashKeys = new Int32Array(HASH_SIZE);
const hashCodes = new Int16Array(HASH_SIZE);

function writeLzw(out, pixels) {
    const CLEAR = 256;
    const END = 257;
    out.byte(8);

    // Daten werden in Blöcke zu höchstens 255 Bytes geteilt
    const block = Buffer.allocUnsafe(255);
    let blockLength = 0;
    let bits = 0;
    let bitCount = 0;
    let codeSize = 9;
    let next = 258;

    const flush = () => {
        if (!blockLength) return;
        out.byte(blockLength);
        for (let i = 0; i < blockLength; i++) out.byte(block[i]);
        blockLength = 0;
    };
    const emit = code => {
        bits |= code << bitCount;
        bitCount += codeSize;
        while (bitCount >= 8) {
            block[blockLength++] = bits & 255;
            if (blockLength === 255) flush();
            bits >>>= 8;
            bitCount -= 8;
        }
    };

    hashKeys.fill(-1);
    emit(CLEAR);
    let prefix = pixels[0];

    for (let i = 1; i < pixels.length; i++) {
        const value = pixels[i];
        const key = (prefix << 8) | value;
        let slot = Math.imul(key, 0x9E3779B1) >>> 18;
        while (hashKeys[slot] !== -1 && hashKeys[slot] !== key) slot = (slot + 1) & (HASH_SIZE - 1);

        if (hashKeys[slot] === key) {
            prefix = hashCodes[slot];
            continue;
        }

        emit(prefix);
        if (next === 4096) {
            emit(CLEAR);
            hashKeys.fill(-1);
            next = 258;
            codeSize = 9;
        } else {
            if (next === 1 << codeSize) codeSize++;
            hashKeys[slot] = key;
            hashCodes[slot] = next++;
        }
        prefix = value;
    }

    emit(prefix);
    emit(END);
    if (bitCount > 0) block[blockLength++] = bits & 255;
    flush();
    out.byte(0);
}

// ---------- Encoder ----------

// sampleFrames: einige typische Bilder (RGBA), aus denen die gemeinsame Farbpalette entsteht
function createGif(width, height, sampleFrames) {
    const histogram = new Uint32Array(GRID_SIZE);
    for (const frame of sampleFrames) countColors(histogram, frame);
    const palette = buildPalette(histogram);
    const nearest = createMapper(palette);

    const out = new ByteWriter();
    out.bytes(Buffer.from('GIF89a'));
    out.short(width);
    out.short(height);
    out.bytes([0xF7, 0, 0]);
    for (let i = 0; i < 256; i++) out.bytes(palette[i] ?? [0, 0, 0]);
    // Ohne Loop-Erweiterung läuft das GIF genau einmal und bleibt auf dem letzten Bild stehen

    const shown = new Uint8Array(width * height).fill(TRANSPARENT);
    const current = new Uint8Array(width * height);

    return {
        // delay in Hundertstelsekunden
        addFrame(rgba, delay) {
            let left = width;
            let right = -1;
            let top = height;
            let bottom = -1;

            for (let y = 0, p = 0; y < height; y++) {
                for (let x = 0; x < width; x++, p++) {
                    const i = p * 4;
                    const index = nearest(((rgba[i] >> 2) << 12) | ((rgba[i + 1] >> 2) << 6) | (rgba[i + 2] >> 2));
                    if (index === shown[p]) {
                        current[p] = TRANSPARENT;
                        continue;
                    }
                    current[p] = index;
                    shown[p] = index;
                    if (x < left) left = x;
                    if (x > right) right = x;
                    if (y < top) top = y;
                    bottom = y;
                }
            }

            // Nichts geändert: ein durchsichtiger Pixel hält die Zeit
            if (right < 0) left = right = top = bottom = 0;

            const w = right - left + 1;
            const h = bottom - top + 1;
            const pixels = new Uint8Array(w * h);
            for (let y = 0; y < h; y++) {
                const start = (top + y) * width + left;
                pixels.set(current.subarray(start, start + w), y * w);
            }

            out.bytes([0x21, 0xF9, 4, 0x05]);
            out.short(delay);
            out.bytes([TRANSPARENT, 0, 0x2C]);
            out.short(left);
            out.short(top);
            out.short(w);
            out.short(h);
            out.byte(0);
            writeLzw(out, pixels);
        },
        finish() {
            out.byte(0x3B);
            return out.finish();
        },
    };
}

module.exports = { createGif };
