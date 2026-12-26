// Zeichnet das Glücksrad und die Dreh-Animation. Aussehen und Dreh-Physik stammen aus der Desktop-App "gluecksrad".
// Läuft in einem eigenen Thread (siehe renderInWorker), damit der Bot während des Zeichnens weiter antwortet.
const path = require('node:path');
const { randomInt } = require('node:crypto');
const { Worker, isMainThread, parentPort, workerData } = require('node:worker_threads');
const { createCanvas, loadImage, GlobalFonts } = require('@napi-rs/canvas');
const { createGif } = require('./wheelGif.js');

const TAU = Math.PI * 2;
const POINTER_ANGLE = -Math.PI / 2;

const WIDTH = 480;
const HEIGHT = 530;
const CX = WIDTH / 2;
const CY = 252;
const R = 200;
const R_RIM = R * 1.085;
const HUB_R = R * 0.165;
const PILL_Y = 503;

const WIND_TIME = 0.42;
const CELEBRATION_TIME = 2.6;
const RENDER_TIMEOUT = 90_000;
const MAX_GIF_BYTES = 9_500_000; // Discord erlaubt Bots 10 MB pro Datei

const PALETTES = {
    neon: { name: 'Neon', colors: ['#a855f7', '#ec4899', '#f43f5e', '#f97316', '#facc15', '#22c55e', '#06b6d4', '#3b82f6'] },
    airforce: { name: 'Air Force', colors: ['#8b0000', '#1f2937', '#b91c1c', '#475569', '#dc2626', '#334155', '#7f1d1d', '#94a3b8'] },
    pastell: { name: 'Pastell', colors: ['#ffb3ba', '#ffdfba', '#ffffba', '#baffc9', '#bae1ff', '#d5baff', '#ffbaf0', '#bafff5'] },
    sunset: { name: 'Sunset', colors: ['#ff5e4d', '#ff8a4c', '#ffb74d', '#ffd666', '#f06292', '#ba68c8', '#7e57c2', '#5c6bc0'] },
    ozean: { name: 'Ozean', colors: ['#023e8a', '#0077b6', '#0096c7', '#00b4d8', '#48cae4', '#90e0ef', '#03045e', '#006064'] },
    inferno: { name: 'Inferno', colors: ['#141418', '#991b1b', '#28282e', '#dc2626', '#1c1917', '#b91c1c', '#404048', '#ef4444'] },
    wald: { name: 'Wald', colors: ['#14532d', '#166534', '#15803d', '#65a30d', '#84cc16', '#4d7c0f', '#365314', '#a3e635'] },
    candy: { name: 'Candy', colors: ['#ff006e', '#fb5607', '#ffbe0b', '#8338ec', '#3a86ff', '#ff006e', '#06d6a0', '#ef476f'] },
    mono: { name: 'Mono', colors: ['#f5f5fa', '#282834', '#d2d2dc', '#3c3c4c', '#b4b4c4', '#505062', '#9696aa', '#64647a'] },
};

const RIM = [38, 30, 66];
const HUB = [250, 204, 21];
const POINTER = [255, 72, 120];
const LIGHT = [255, 226, 140];
const LIGHT_COUNT = 24;
const CONFETTI_EXTRA = PALETTES.neon.colors;

// ---------- Farben ----------

const WHITE = [255, 255, 255];
const BLACK = [0, 0, 0];

function hex(color) {
    return [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16));
}
function mix(a, b, t) {
    const k = Math.min(Math.max(t, 0), 1);
    return a.map((v, i) => Math.round(v + (b[i] - v) * k));
}
const lighten = (c, t) => mix(c, WHITE, t);
const darken = (c, t) => mix(c, BLACK, t);
const css = (c, alpha = 1) => `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${alpha})`;

function textColorOn(bg) {
    return 0.2126 * bg[0] + 0.7152 * bg[1] + 0.0722 * bg[2] > 165 ? [25, 22, 35] : WHITE;
}

// Palettenfarbe für den n-ten Eintrag. Erstes und letztes Segment sollen nicht dieselbe Farbe haben
function paletteColor(paletteKey, index, total) {
    const { colors } = PALETTES[paletteKey] ?? PALETTES.neon;
    const lastSameAsFirst = index === total - 1 && total > 2 && index % colors.length === 0;
    return colors[lastSameAsFirst ? 3 : index % colors.length];
}

// ---------- Segmente & Dreh-Plan ----------

function mod(value, n) {
    return ((value % n) + n) % n;
}

function segmentsOf(items) {
    const total = items.reduce((sum, item) => sum + item.weight, 0);
    let start = 0;
    return items.map(item => {
        const span = item.weight / total * TAU;
        const segment = { start, end: start + span, span, mid: start + span / 2 };
        start += span;
        return segment;
    });
}

function segmentAt(segments, rotation) {
    const local = mod(POINTER_ANGLE - rotation, TAU);
    const index = segments.findIndex(s => local >= s.start && local < s.end);
    return index < 0 ? segments.length - 1 : index;
}

const random = () => randomInt(0, 2 ** 40) / 2 ** 40;

// Der Gewinner wird zuerst gewichtet ausgelost, danach wird die Drehung so berechnet,
// dass das Rad an einer zufälligen Stelle in seinem Segment stehen bleibt.
function planSpin({ items, rotation, easing, duration }) {
    const segments = segmentsOf(items);
    let ticket = random() * items.reduce((sum, item) => sum + item.weight, 0);
    let winner = items.findIndex(item => (ticket -= item.weight) < 0);
    if (winner < 0) winner = items.length - 1;

    const segment = segments[winner];
    const local = segment.start + segment.span * (0.12 + random() * 0.76);
    const start = mod(rotation, TAU);
    const minEnd = start + (4 + random() * 2) * TAU;
    const end = minEnd + mod(POINTER_ANGLE - local - minEnd, TAU);

    return {
        winner,
        start,
        delta: end - start,
        end: mod(end, TAU),
        overshoot: easing === 'bounce' ? Math.min(Math.max(segment.span * 0.45, 0.08), 0.3) : 0,
        easing,
        duration,
    };
}

function rotationAt(plan, t) {
    if (t <= 0) return plan.start;
    if (t < WIND_TIME) {
        // Ausholen: kurz zurück, dann Schwung
        const s = t / WIND_TIME;
        return plan.start - 0.2 * Math.sin(Math.PI * s) * (1 - s * 0.3);
    }
    const p = Math.min((t - WIND_TIME) / plan.duration, 1);
    const ease = x => 1 - (1 - x) ** (plan.easing === 'suspense' ? 6.5 : 4);
    if (!plan.overshoot) return plan.start + plan.delta * ease(p);

    // Federnd: bis 82 % übers Ziel hinaus, danach zurück
    const SPLIT = 0.82;
    if (p < SPLIT) return plan.start + (plan.delta + plan.overshoot) * ease(p / SPLIT);
    const q = (p - SPLIT) / (1 - SPLIT);
    return plan.start + plan.delta + plan.overshoot * (1 - q * q * (3 - 2 * q));
}

// ---------- Zeichen-Helfer ----------

function circle(ctx, x, y, r, fill) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fillStyle = fill;
    ctx.fill();
}

function sector(ctx, r, a0, a1) {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, r, a0, a1);
    ctx.closePath();
}

// Poppins kennt keine Emojis und keine exotischen Zeichen, die würden als Kästchen erscheinen
function drawableText(text, fallback) {
    const cleaned = text
        .replace(/[\p{Extended_Pictographic}\u200d\ufe0f]/gu, '')
        .replace(/[^\p{Script=Latin}\p{N}\p{P}\p{Zs}\p{S}]/gu, '')
        .trim();
    return cleaned || fallback;
}

// Verkleinert die Schrift, bis der Text passt, und kürzt ihn erst danach
function fitFont(ctx, text, size, minSize, maxWidth) {
    ctx.font = `700 ${size}px Poppins`;
    const width = ctx.measureText(text).width;
    if (width <= maxWidth) return { text, size };

    const smaller = Math.max(size * maxWidth / width * 0.98, Math.min(minSize, size));
    ctx.font = `700 ${smaller}px Poppins`;
    let short = text;
    while (short.length > 1 && ctx.measureText(short === text ? short : `${short}…`).width > maxWidth) {
        short = [...short].slice(0, -1).join('').trimEnd();
    }
    return { text: short === text ? text : `${short}…`, size: smaller };
}

function drawCover(ctx, image, x, y, w, h) {
    const scale = Math.max(w / image.width, h / image.height);
    const iw = image.width * scale;
    const ih = image.height * scale;
    ctx.drawImage(image, x + (w - iw) / 2, y + (h - ih) / 2, iw, ih);
}

// Licht kommt von oben links
const lightFactor = angle => Math.cos(angle + 2.3);

function metalGradient(ctx, x, y, base, light, dark) {
    const gradient = ctx.createConicGradient(0, x, y);
    for (let i = 0; i <= 32; i++) {
        const l = lightFactor(i / 32 * TAU);
        gradient.addColorStop(i / 32, css(l > 0 ? lighten(base, l * light) : darken(base, -l * dark)));
    }
    return gradient;
}

// ---------- Ebenen, die sich während der Drehung nicht ändern ----------

function drawBackdrop() {
    const canvas = createCanvas(WIDTH, HEIGHT);
    const ctx = canvas.getContext('2d');

    const bg = ctx.createLinearGradient(0, 0, 0, HEIGHT);
    bg.addColorStop(0, 'rgb(28, 22, 58)');
    bg.addColorStop(1, 'rgb(8, 8, 18)');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    // Sterne an festen Plätzen, damit der Himmel nicht bei jedem Bild springt
    let seed = 1337;
    const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 70; i++) {
        const [x, y, size, alpha] = [next() * WIDTH, next() * HEIGHT, 0.6 + next() * 1.4, 0.2 + next() * 0.5];
        circle(ctx, x, y, size * 2.4, css([170, 150, 255], alpha * 0.12));
        circle(ctx, x, y, size * 0.8, css(WHITE, alpha));
    }

    for (let i = 13; i >= 0; i--) {
        circle(ctx, CX, CY + R * 0.05, R_RIM + R * 0.09 * i / 14, css(BLACK, 0.1 * (1 - i / 14)));
    }

    circle(ctx, CX, CY, R_RIM + 1.5, css(darken(RIM, 0.6)));
    circle(ctx, CX, CY, R_RIM, metalGradient(ctx, CX, CY, RIM, 0.35, 0.45));
    ctx.beginPath();
    ctx.arc(CX, CY, R_RIM - 1, 0, TAU);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = css(lighten(RIM, 0.35));
    ctx.stroke();
    return canvas;
}

const DISC_SCALE = 2;

// Die drehbare Scheibe, doppelt aufgelöst, damit sie beim Drehen scharf bleibt.
// readableAt: Rotation, bei der die Beschriftung nicht auf dem Kopf stehen soll
function drawDisc(items, segments, images, fillImages, readableAt) {
    const size = (R + 2) * 2 * DISC_SCALE;
    const canvas = createCanvas(size, size);
    const ctx = canvas.getContext('2d');
    ctx.scale(DISC_SCALE, DISC_SCALE);
    ctx.translate(R + 2, R + 2);

    items.forEach((item, i) => {
        const { start, end, mid, span } = segments[i];
        const color = hex(item.color);
        sector(ctx, R, start, end);

        if (fillImages && images[i]) {
            ctx.save();
            ctx.clip();
            ctx.rotate(mid + Math.PI / 2);
            const half = span >= Math.PI ? R : R * Math.sin(span / 2);
            drawCover(ctx, images[i], -half, -R, half * 2, span >= Math.PI ? R * 2 : R);
            ctx.restore();
            // Farbiger Schleier, damit die Schrift lesbar bleibt
            const veil = ctx.createRadialGradient(0, 0, 0, 0, 0, R);
            veil.addColorStop(0, css(darken(color, 0.75), 0.6));
            veil.addColorStop(1, css(color, 0.1));
            sector(ctx, R, start, end);
            ctx.fillStyle = veil;
        } else {
            const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, R);
            gradient.addColorStop(0, css(darken(color, 0.28)));
            gradient.addColorStop(0.55, css(color));
            gradient.addColorStop(1, css(lighten(color, 0.12)));
            ctx.fillStyle = gradient;
        }
        ctx.fill();
    });

    if (segments.length > 1) {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.59)';
        ctx.lineWidth = segments.length > 30 ? 1 : 1.6;
        for (const { start } of segments) {
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(Math.cos(start) * R, Math.sin(start) * R);
            ctx.stroke();
        }
    }

    ctx.beginPath();
    ctx.arc(0, 0, R, 0, TAU);
    ctx.lineWidth = 3;
    ctx.strokeStyle = css(darken(RIM, 0.55));
    ctx.stroke();

    const pin = segments.length > 30 ? 2.2 : 3.4;
    for (const { start } of segments) {
        const x = Math.cos(start) * R * 0.955;
        const y = Math.sin(start) * R * 0.955;
        circle(ctx, x + 0.8, y + 1.2, pin, css(BLACK, 0.35));
        circle(ctx, x, y, pin, 'rgb(250, 214, 120)');
        circle(ctx, x - pin * 0.3, y - pin * 0.3, pin * 0.4, 'rgb(255, 248, 220)');
    }

    items.forEach((item, i) => drawSegmentContent(ctx, item, i, segments[i], fillImages ? null : images[i], readableAt));
    return canvas;
}

function drawSegmentContent(ctx, item, index, { mid, span }, image, readableAt) {
    const color = hex(item.color);
    const halfSpan = Math.min(span / 2, Math.PI / 2);
    const rStart = HUB_R * 1.18;
    let rEnd = R * 0.9;

    ctx.save();
    ctx.rotate(mid);

    if (image) {
        const rt = R * 0.72;
        const tr = Math.max(Math.min(R * 0.16, rt * Math.sin(halfSpan) * 0.86, (R - rt) * 0.92), 4);
        circle(ctx, rt + 1.5, 2, tr + 2.5, css(BLACK, 0.3));
        circle(ctx, rt, 0, tr + 2.5, '#ffffff');
        ctx.save();
        ctx.translate(rt, 0);
        ctx.rotate(Math.PI / 2);
        ctx.beginPath();
        ctx.arc(0, 0, tr, 0, TAU);
        ctx.clip();
        drawCover(ctx, image, -tr, -tr, tr * 2, tr * 2);
        ctx.restore();
        rEnd = rt - tr - 7;
    }

    const available = Math.max(rEnd - rStart, 10);
    // Platz quer zum Radius im inneren Textbereich
    const chord = 2 * (rStart + available * 0.35) * Math.sin(halfSpan) * 0.85;
    const label = fitFont(ctx, drawableText(item.label, `#${index + 1}`), Math.max(Math.min(17, chord / 1.35), 6), 9, available);
    ctx.font = `700 ${label.size}px Poppins`;
    ctx.textBaseline = 'middle';

    // Auf der linken Seite des Rades steht die Schrift sonst auf dem Kopf
    ctx.translate(rEnd, 0);
    ctx.textAlign = 'right';
    if (Math.cos(mid + readableAt) < -0.02) {
        ctx.rotate(Math.PI);
        ctx.textAlign = 'left';
    }
    ctx.fillStyle = css(BLACK, 0.47);
    ctx.fillText(label.text, 0.9, label.size * 0.06 + 1.3);
    ctx.fillStyle = css(textColorOn(color));
    ctx.fillText(label.text, 0, label.size * 0.06);
    ctx.restore();
}

// Glanz, Vignette und Nabe liegen über der Scheibe
function drawOverlay(centerText) {
    const canvas = createCanvas(WIDTH, HEIGHT);
    const ctx = canvas.getContext('2d');

    const vignette = ctx.createRadialGradient(CX, CY, R * 0.78, CX, CY, R);
    vignette.addColorStop(0, css(BLACK, 0));
    vignette.addColorStop(1, css(BLACK, 0.23));
    circle(ctx, CX, CY, R, vignette);
    const gloss = ctx.createLinearGradient(0, CY - R, 0, CY);
    gloss.addColorStop(0, css(WHITE, 0.15));
    gloss.addColorStop(1, css(WHITE, 0));
    circle(ctx, CX, CY, R, gloss);

    circle(ctx, CX, CY + HUB_R * 0.12, HUB_R * 1.08, css(BLACK, 0.43));
    circle(ctx, CX, CY, HUB_R, metalGradient(ctx, CX, CY, HUB, 0.45, 0.45));
    circle(ctx, CX, CY, HUB_R * 0.82, metalGradient(ctx, CX, CY, lighten(HUB, 0.08), -0.2, -0.2));
    ctx.beginPath();
    ctx.arc(CX, CY, HUB_R, 0, TAU);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = css(darken(HUB, 0.5));
    ctx.stroke();

    const text = drawableText(centerText, '');
    if (text) {
        const label = fitFont(ctx, text, HUB_R * 0.48, 7, HUB_R * 1.35);
        ctx.font = `700 ${label.size}px Poppins`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = css(textColorOn(HUB));
        ctx.fillText(label.text, CX, CY + label.size * 0.06);
    }
    circle(ctx, CX - HUB_R * 0.35, CY - HUB_R * 0.4, HUB_R * 0.16, css(WHITE, 0.18));
    return canvas;
}

// ---------- Bewegliche Teile ----------

function drawLights(ctx, brightnessAt) {
    const radius = (R + R_RIM) / 2;
    const bulb = (R_RIM - R) * 0.3;
    for (let i = 0; i < LIGHT_COUNT; i++) {
        const angle = i / LIGHT_COUNT * TAU - Math.PI / 2;
        const x = CX + Math.cos(angle) * radius;
        const y = CY + Math.sin(angle) * radius;
        const b = brightnessAt(i);
        circle(ctx, x, y, bulb * 2.2, css(LIGHT, 0.16 * b));
        circle(ctx, x, y, bulb * 1.5, css(LIGHT, 0.22 * b));
        circle(ctx, x, y, bulb, css(mix(darken(LIGHT, 0.65), lighten(LIGHT, 0.3), b)));
        circle(ctx, x - bulb * 0.3, y - bulb * 0.35, bulb * 0.35, css(WHITE, 0.4 + 0.6 * b));
    }
}

function drawPointer(ctx, angle) {
    const length = R * 0.24;
    const pr = R * 0.072;
    const tangent = Math.acos(pr / length);
    const shape = () => {
        ctx.beginPath();
        ctx.moveTo(0, length);
        ctx.arc(0, 0, pr, Math.PI / 2 - tangent, Math.PI / 2 + tangent, true);
        ctx.closePath();
    };

    ctx.save();
    ctx.translate(CX + 2, CY - R * 0.9 - length + 3.5);
    ctx.rotate(angle);
    shape();
    ctx.fillStyle = css(BLACK, 0.35);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(CX, CY - R * 0.9 - length);
    ctx.rotate(angle);
    shape();
    ctx.fillStyle = css(POINTER);
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = css(lighten(POINTER, 0.5), 0.35);
    ctx.fillRect(-pr * 0.65, -pr * 0.8, pr * 0.65, length);
    ctx.restore();
    shape();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = css(darken(POINTER, 0.45));
    ctx.stroke();
    circle(ctx, 0, 0, pr * 0.42, css(darken(HUB, 0.25)));
    circle(ctx, 0, 0, pr * 0.32, css(lighten(HUB, 0.15)));
    ctx.restore();
}

// Kleines Schild unter dem Rad: zeigt live, worauf der Zeiger gerade steht
function drawPill(ctx, text, color) {
    const label = fitFont(ctx, text, 17, 11, WIDTH - 90);
    ctx.font = `700 ${label.size}px Poppins`;
    const w = ctx.measureText(label.text).width + 36;
    ctx.beginPath();
    ctx.roundRect(CX - w / 2, PILL_Y - 17, w, 34, 17);
    ctx.fillStyle = css(darken(color, 0.45));
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = css(lighten(color, 0.1));
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label.text, CX, PILL_Y + label.size * 0.06);
}

function drawHighlight(ctx, segments, winner, rotation, t, pulse) {
    ctx.save();
    ctx.translate(CX, CY);
    ctx.rotate(rotation);
    segments.forEach((segment, i) => {
        sector(ctx, R, segment.start, segment.end);
        ctx.fillStyle = i === winner ? css(WHITE, (0.05 + 0.2 * pulse) * t) : css(BLACK, 0.48 * t);
        ctx.fill();
    });
    ctx.restore();
}

function drawWinnerCard(ctx, item, index, image, t) {
    const color = hex(item.color);
    const accent = lighten(color, 0.25);
    const scale = 0.7 + 0.3 * t;
    const w = 330;
    const h = image ? 168 : 116;

    ctx.save();
    ctx.translate(CX, CY + 8);
    ctx.scale(scale, scale);
    ctx.globalAlpha = t;

    for (let i = 4; i >= 1; i--) {
        ctx.beginPath();
        ctx.roundRect(-w / 2 - i * 3, -h / 2 - i * 3, w + i * 6, h + i * 6, 18 + i * 3);
        ctx.fillStyle = css(color, 0.1);
        ctx.fill();
    }
    ctx.beginPath();
    ctx.roundRect(-w / 2, -h / 2, w, h, 18);
    ctx.fillStyle = 'rgb(24, 21, 42)';
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = css(accent);
    ctx.stroke();

    let y = -h / 2 + 30;
    if (image) {
        const ar = 30;
        const ay = -h / 2 + 46;
        circle(ctx, 0, ay, ar + 3, css(accent));
        ctx.save();
        ctx.beginPath();
        ctx.arc(0, ay, ar, 0, TAU);
        ctx.clip();
        drawCover(ctx, image, -ar, ay - ar, ar * 2, ar * 2);
        ctx.restore();
        y = ay + ar + 20;
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 13px Poppins';
    ctx.fillStyle = css(accent);
    ctx.fillText('G E W I N N E R', 0, y);
    const label = fitFont(ctx, drawableText(item.label, `#${index + 1}`), 34, 13, w - 40);
    ctx.font = `700 ${label.size}px Poppins`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(label.text, 0, y + 36);
    ctx.restore();
}

// ---------- Partikel ----------

function burstConfetti(particles, colors, count) {
    for (let i = 0; i < count; i++) {
        const angle = Math.random() * TAU;
        const speed = 430 * (0.35 + Math.random() * 0.9);
        const color = Math.random() < 0.3 ? CONFETTI_EXTRA : colors;
        const life = 2.4 + Math.random() * 1.8;
        particles.push({
            x: CX, y: CY, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 190,
            rot: Math.random() * TAU, rotVel: (Math.random() - 0.5) * 14,
            flip: Math.random() * TAU, flipVel: 4 + Math.random() * 10,
            w: 6 + Math.random() * 5, h: 3.5 + Math.random() * 3,
            color: hex(color[Math.floor(Math.random() * color.length)]), life, maxLife: life,
        });
    }
}

function burstSparks(particles, direction, count) {
    for (let i = 0; i < count; i++) {
        const speed = 90 + Math.random() * 150;
        const life = 0.25 + Math.random() * 0.3;
        particles.push({
            spark: true, x: CX, y: CY - R * 0.9,
            vx: (direction + (Math.random() - 0.5) * 1.6) * speed, vy: (-0.4 + (Math.random() - 0.5) * 1.6) * speed,
            size: 1.2 + Math.random() * 1.2, life, maxLife: life,
        });
    }
}

function stepParticles(particles, dt) {
    for (const p of particles) {
        p.vy += (p.spark ? 300 : 420) * dt;
        const drag = 1 - (p.spark ? 3 : 2.2) * dt;
        p.vx *= drag;
        p.vy *= drag;
        if (!p.spark) {
            p.vx += Math.sin(p.flip * 0.7) * 40 * dt;
            p.rot += p.rotVel * dt;
            p.flip += p.flipVel * dt;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.life -= dt;
    }
    return particles.filter(p => p.life > 0 && p.y < HEIGHT + 20);
}

function drawParticles(ctx, particles) {
    for (const p of particles) {
        const fade = Math.min(p.life / p.maxLife * 3, 1);
        if (p.spark) {
            ctx.beginPath();
            ctx.moveTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03);
            ctx.lineTo(p.x, p.y);
            ctx.lineWidth = p.size;
            ctx.strokeStyle = css(LIGHT, fade);
            ctx.stroke();
            continue;
        }
        const f = Math.abs(Math.cos(p.flip));
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = css(darken(p.color, 0.35 * (1 - f)), fade);
        const h = p.h * Math.max(f, 0.15);
        ctx.fillRect(-p.w / 2, -h / 2, p.w, h);
        ctx.restore();
    }
}

// ---------- Szene ----------

async function createScene({ items, centerText, fillImages, rotation: startRotation }, endRotation = startRotation) {
    const images = await Promise.all(items.map(item => (item.image ? loadImage(item.image).catch(() => null) : null)));
    const segments = segmentsOf(items);
    const canvas = createCanvas(WIDTH, HEIGHT);
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.imageSmoothingQuality = 'high';

    const backdrop = drawBackdrop();
    const startDisc = drawDisc(items, segments, images, fillImages, startRotation);
    const endDisc = endRotation === startRotation ? startDisc : drawDisc(items, segments, images, fillImages, endRotation);
    const overlay = drawOverlay(centerText);
    const size = (R + 2) * 2;

    return {
        canvas,
        ctx,
        images,
        segments,
        // Bei schnellen Drehungen wird über den Weg seit dem letzten Bild gemittelt (Bewegungsunschärfe)
        drawWheel(rotation, previous = rotation, atEnd = false) {
            ctx.drawImage(backdrop, 0, 0);
            const travel = Math.abs(rotation - previous);
            const samples = Math.min(Math.max(Math.ceil(travel / 0.05), 1), 14);
            for (let i = 0; i < samples; i++) {
                ctx.save();
                ctx.globalAlpha = 1 / (i + 1);
                ctx.translate(CX, CY);
                ctx.rotate(rotation - (rotation - previous) * 0.8 * i / samples);
                ctx.drawImage(atEnd ? endDisc : startDisc, -size / 2, -size / 2, size, size);
                ctx.restore();
            }
        },
        drawTop() {
            ctx.drawImage(overlay, 0, 0);
        },
    };
}

// Standbild für das Panel
async function renderStill(job) {
    const scene = await createScene(job);
    const { ctx } = scene;
    scene.drawWheel(job.rotation);
    scene.drawTop();
    drawLights(ctx, i => (i % 2 ? 0.45 : 1));
    drawPointer(ctx, 0);
    drawPill(ctx, drawableText(job.name, 'Glücksrad'), [120, 90, 255]);
    return { png: scene.canvas.toBuffer('image/png') };
}

// Komplette Drehung als GIF, dazu das letzte Bild als PNG. frameDelay in Hundertstelsekunden
async function renderSpinWith(job, frameDelay) {
    const { items, plan, confetti } = job;
    const scene = await createScene(job, plan.end);
    const { ctx, segments } = scene;
    const labels = items.map((item, i) => drawableText(item.label, `#${i + 1}`));
    const colors = items.map(item => hex(item.color));
    const itemColors = items.map(item => item.color);

    const frameTime = frameDelay / 100;
    const spinFrames = Math.ceil((WIND_TIME + plan.duration) / frameTime);
    const frameCount = spinFrames + Math.round(CELEBRATION_TIME / frameTime);

    const compose = ({ rotation, previous, pointer, lightPhase, celebration, particles, atEnd }) => {
        const celebrating = celebration >= 0;
        scene.drawWheel(rotation, previous, atEnd);
        if (celebrating) {
            const pulse = 0.5 + 0.5 * Math.sin(celebration * 6);
            drawHighlight(ctx, segments, plan.winner, rotation, Math.min(celebration / 0.4, 1), pulse);
        }
        scene.drawTop();
        drawLights(ctx, i => {
            if (celebrating) return (Math.floor(celebration * 5) + i) % 2 ? 0.25 : 1;
            const x = i / LIGHT_COUNT * 3 - lightPhase * 0.35;
            return 0.25 + 0.75 * (0.5 + 0.5 * Math.cos(x * TAU)) ** 3;
        });
        drawPointer(ctx, pointer);
        const current = segmentAt(segments, rotation);
        drawPill(ctx, labels[current], colors[current]);

        const cardTime = Math.min(Math.max((celebration - 0.45) / 0.3, 0), 1);
        if (cardTime > 0) drawWinnerCard(ctx, items[plan.winner], plan.winner, scene.images[plan.winner], 1 - (1 - cardTime) ** 3);
        drawParticles(ctx, particles);
        return ctx.getImageData(0, 0, WIDTH, HEIGHT).data;
    };

    // Vorab ein paar typische Bilder zeichnen, aus denen die Farbpalette entsteht.
    // So muss nie mehr als ein Bild der Animation gleichzeitig im Speicher liegen
    const sampleConfetti = [];
    if (confetti) burstConfetti(sampleConfetti, itemColors, 110);
    const settled = stepParticles(sampleConfetti, 0.3);
    const still = { rotation: plan.start, previous: plan.start, pointer: 0, lightPhase: 0, celebration: -1, particles: [], atEnd: false };
    const final = { ...still, rotation: plan.end, previous: plan.end, atEnd: true };
    const gif = createGif(WIDTH, HEIGHT, [
        compose(still),
        compose({ ...still, previous: plan.start - 0.6 }),
        compose(final),
        compose({ ...final, celebration: 0.4, particles: settled }),
        compose({ ...final, celebration: 1.5, particles: settled }),
    ]);

    let particles = [];
    let rotation = plan.start;
    let lastSegment = segmentAt(segments, rotation);
    let pointer = 0;
    let pointerVelocity = 0;
    let lightPhase = 0;

    for (let frame = 0; frame < frameCount; frame++) {
        const previous = rotation;

        // Physik in kleinen Schritten, damit der Zeiger auch schnelle Segmentwechsel mitbekommt
        const steps = frameDelay * 2;
        const dt = frameTime / steps;
        for (let step = 1; step <= steps; step++) {
            const next = rotationAt(plan, (frame - 1) * frameTime + step * dt);
            const moved = next - rotation;
            const speed = Math.abs(moved / dt);
            rotation = next;
            lightPhase += dt * (1.2 + speed * 0.6);

            const segment = segmentAt(segments, rotation);
            if (segment !== lastSegment) {
                const kick = 0.22 + 0.25 * Math.min(speed / 20, 1);
                pointer = -Math.sign(moved) * Math.max(kick, Math.abs(pointer));
                pointerVelocity = 0;
                lastSegment = segment;
                if (particles.length < 40) burstSparks(particles, Math.sign(moved), 2);
            }
            pointerVelocity += (-520 * pointer - 16 * pointerVelocity) * dt;
            pointer = Math.min(Math.max(pointer + pointerVelocity * dt, -0.6), 0.6);
        }

        if (frame === spinFrames && confetti) burstConfetti(particles, itemColors, 110);
        particles = stepParticles(particles, frameTime);

        const pixels = compose({
            rotation, previous, pointer, lightPhase, particles,
            celebration: (frame - spinFrames) * frameTime,
            // Mitten im schnellsten Teil fällt der Wechsel zur Beschriftung der Endlage nicht auf
            atEnd: frame * frameTime > WIND_TIME + 0.4,
        });
        gif.addFrame(pixels, frame === frameCount - 1 ? 2000 : frameDelay);
    }

    return { gif: gif.finish(), png: scene.canvas.toBuffer('image/png'), duration: Math.round(frameCount * frameTime * 1000) };
}

// Viele Einträge ergeben größere Dateien. Passt das GIF nicht unter das Upload-Limit, läuft es mit weniger Bildern pro Sekunde
async function renderSpin(job) {
    let result;
    for (const frameDelay of job.items.length > 20 ? [6, 9, 13] : [4, 6, 9, 13]) {
        result = await renderSpinWith(job, frameDelay);
        if (result.gif.length <= MAX_GIF_BYTES) return result;
    }
    throw new Error(`Glücksrad-GIF ist zu groß (${result.gif.length} Bytes)`);
}

// ---------- Eigener Thread ----------

function renderInWorker(job) {
    return new Promise((resolve, reject) => {
        const worker = new Worker(__filename, { workerData: job });
        const timer = setTimeout(() => {
            worker.terminate();
            reject(new Error('Zeichnen des Glücksrads hat zu lange gedauert'));
        }, RENDER_TIMEOUT);

        worker.once('message', result => {
            clearTimeout(timer);
            // Buffer kommen aus dem Thread als Uint8Array an
            for (const key of ['gif', 'png']) if (result[key]) result[key] = Buffer.from(result[key]);
            resolve(result);
        });
        worker.once('error', error => {
            clearTimeout(timer);
            reject(error);
        });
        worker.once('exit', code => {
            clearTimeout(timer);
            reject(new Error(`Glücksrad-Thread wurde beendet (Code ${code})`));
        });
    });
}

if (!isMainThread && workerData?.type) {
    GlobalFonts.registerFromPath(path.join(__dirname, 'assets', 'fonts', 'Poppins-Bold.ttf'), 'Poppins');
    (workerData.type === 'spin' ? renderSpin(workerData) : renderStill(workerData))
        .then(result => parentPort.postMessage(result));
}

module.exports = { PALETTES, paletteColor, planSpin, renderInWorker, rotationAt, segmentAt, segmentsOf, WIND_TIME };
