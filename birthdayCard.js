const path = require('node:path');
const { createCanvas, loadImage, GlobalFonts } = require('@napi-rs/canvas');

// Schrift liegt im Repo, damit das Bild auf jedem Server gleich aussieht (keine Systemschriften nötig)
for (const weight of ['Regular', 'SemiBold', 'Bold', 'ExtraBold']) {
    GlobalFonts.registerFromPath(path.join(__dirname, 'assets', 'fonts', `Poppins-${weight}.ttf`), 'Poppins');
}

// B612 wurde für Cockpit-Anzeigen entworfen und steht auf der Bordkarte
GlobalFonts.registerFromPath(path.join(__dirname, 'assets', 'fonts', 'B612-Regular.ttf'), 'B612');
GlobalFonts.registerFromPath(path.join(__dirname, 'assets', 'fonts', 'B612-Bold.ttf'), 'B612');

const MONTHS_SHORT = ['JAN', 'FEB', 'MÄR', 'APR', 'MAI', 'JUN', 'JUL', 'AUG', 'SEP', 'OKT', 'NOV', 'DEZ'];

// Farben der Bordkarte
const T = {
    paper: '#efe5cf',
    ink: '#231d19',
    muted: '#75685a',
    line: '#cdbfa2',
    red: '#a3201b',
    slate: '#334155',
};

// Farben der Abflugtafel
const B = {
    board: '#111315',
    flapTop: '#2a2d31',
    flapBottom: '#222529',
    text: '#f1ead9',
    muted: '#98948b',
    line: '#33363a',
    amber: '#f0b43c',
};

// Fester Zufall, damit Papier und Strichcode einer Karte immer gleich aussehen
function seededRandom(seed) {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6D2B79F5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

// Die Schriften kennen keine Emojis und keine exotischen Zeichen, die würden als Kästchen erscheinen
function cleanName(name) {
    const cleaned = name
        .replace(/[\p{Extended_Pictographic}‍️]/gu, '')
        .replace(/[^\p{Script=Latin}\p{N}\p{P}\p{Zs}\p{S}]/gu, '')
        .trim();
    return cleaned || '???';
}

function fitText(ctx, text, maxWidth) {
    if (ctx.measureText(text).width <= maxWidth) return text;
    let short = text;
    while (short.length > 1 && ctx.measureText(short + '…').width > maxWidth) short = short.slice(0, -1);
    return short.trimEnd() + '…';
}

async function loadAvatar(url) {
    if (!url) return null;
    try {
        return await loadImage(url);
    } catch {
        return null;
    }
}

// Reihe aus Klappkärtchen wie auf alten Flughafentafeln, ein Zeichen pro Karte
function drawFlaps(ctx, value, x, y, cells, { w = 36, h = 60, size = 38, color = B.text } = {}) {
    const chars = Array.from(value);
    const shown = chars.length > cells ? [...chars.slice(0, cells - 1), '…'] : chars;
    for (let i = 0; i < cells; i++) {
        const cx = x + i * w;
        ctx.fillStyle = B.flapTop;
        ctx.beginPath();
        ctx.roundRect(cx + 1.5, y, w - 3, h, 4);
        ctx.fill();
        ctx.fillStyle = B.flapBottom;
        ctx.beginPath();
        ctx.roundRect(cx + 1.5, y + h / 2, w - 3, h / 2, [0, 0, 4, 4]);
        ctx.fill();
        if (shown[i] && shown[i] !== ' ') {
            ctx.font = `700 ${size}px B612, Poppins`;
            ctx.fillStyle = color;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'alphabetic';
            ctx.fillText(shown[i], cx + w / 2, y + h / 2 + size * 0.36, w - 6);
        }
        // Spalt zwischen oberer und unterer Klappe
        ctx.fillStyle = B.board;
        ctx.fillRect(cx + 1.5, y + h / 2 - 1, w - 3, 2);
    }
}

function departureText(days) {
    if (days === 0) return 'Boarding';
    if (days === 1) return 'Morgen';
    return `In ${days} Tagen`;
}

/**
 * Zeichnet die Geburtstage als Abflugtafel: Jeder fliegt an seinem Tag ins nächste Lebensjahr.
 * @param {object} data
 * @param {string} data.serverName
 * @param {{day:number, month:number, year:number}} data.today
 * @param {Array<{name:string, avatarUrl:string|null, day:number, month:number, daysUntil:number, turning:number|null}>} data.upcoming  sortiert, nächster zuerst
 * @param {number[]} data.monthCounts  Anzahl Geburtstage pro Monat (12 Einträge)
 * @param {number} data.total
 */
async function renderTimeline({ serverName, today, upcoming, monthCounts, total }) {
    const shown = upcoming.slice(0, 6);
    const rows = Math.max(shown.length, 3);
    const W = 1400;
    const ROW = 80;
    const TOP = 206;
    const H = TOP + rows * ROW + 176;
    const X = { photo: 48, date: 134, name: 372, age: 974, status: 1104 };
    const canvas = createCanvas(W, H);
    const ctx = canvas.getContext('2d');

    const text = (value, x, y, font, color, align = 'left', maxWidth) => {
        ctx.font = font;
        ctx.fillStyle = color;
        ctx.textAlign = align;
        ctx.textBaseline = 'alphabetic';
        ctx.fillText(maxWidth ? fitText(ctx, value, maxWidth) : value, x, y);
    };

    ctx.beginPath();
    ctx.roundRect(0, 0, W, H, 18);
    ctx.fillStyle = B.board;
    ctx.fill();

    // Kopfzeile
    drawPlane(ctx, 84, 74, 36, B.amber);
    text('Abflug', 142, 95, '700 60px B612', B.text);
    text(cleanName(serverName), W - 48, 66, '700 28px B612, Poppins', B.text, 'right', 620);
    const rest = upcoming.length - shown.length;
    const count = `${total} ${total === 1 ? 'Geburtstag' : 'Geburtstage'} eingetragen`;
    text(rest > 0 ? `${count}, ${rest} ${rest === 1 ? 'weiterer' : 'weitere'} in der Liste` : count, W - 48, 102, '400 22px B612', B.muted, 'right');

    ctx.fillStyle = B.line;
    ctx.fillRect(48, 136, W - 96, 2);
    for (const [label, x] of [['Datum', X.date], ['Passagier', X.name], ['Nach', X.age], ['Status', X.status]]) {
        text(label, x + 2, 180, '400 22px B612', B.muted);
    }

    // Abflüge, unbesetzte Zeilen bleiben leer wie auf einer echten Tafel
    const ageCells = shown.some(entry => entry.turning > 99) ? 3 : 2;
    const avatars = await Promise.all(shown.map(entry => loadAvatar(entry.avatarUrl)));
    for (let i = 0; i < rows; i++) {
        const y = TOP + i * ROW;
        const entry = shown[i];
        const color = entry?.daysUntil === 0 ? B.amber : B.text;

        if (entry) {
            ctx.save();
            ctx.beginPath();
            ctx.roundRect(X.photo, y, 60, 60, 4);
            ctx.clip();
            if (avatars[i]) {
                ctx.drawImage(avatars[i], X.photo, y, 60, 60);
            } else {
                ctx.fillStyle = T.slate;
                ctx.fillRect(X.photo, y, 60, 60);
                text(cleanName(entry.name).charAt(0).toUpperCase(), X.photo + 30, y + 43, '700 36px B612, Poppins', B.text, 'center');
            }
            ctx.restore();
        }

        const date = entry ? `${String(entry.day).padStart(2, '0')} ${MONTHS_SHORT[entry.month - 1]}` : '';
        const empty = !shown.length && i === 0 ? 'Niemand gebucht' : '';
        drawFlaps(ctx, date, X.date, y, 6, { color });
        drawFlaps(ctx, entry ? cleanName(entry.name) : empty, X.name, y, 16, { color });
        drawFlaps(ctx, entry?.turning ? String(entry.turning).padStart(ageCells, ' ') : '', X.age, y, ageCells, { color });
        if (entry) text(departureText(entry.daysUntil), X.status, y + 43, `${entry.daysUntil <= 1 ? 700 : 400} 34px B612`, entry.daysUntil <= 1 ? B.amber : B.text);
    }

    // Wie viele Geburtstage fallen in welchen Monat?
    const base = TOP + rows * ROW + 24;
    ctx.fillStyle = B.line;
    ctx.fillRect(48, base - 14, W - 96, 2);
    text('Flüge pro', 48, base + 52, '400 22px B612', B.muted);
    text('Monat', 48, base + 80, '400 22px B612', B.muted);
    const step = (W - 48 - 200) / 12;
    monthCounts.forEach((flights, i) => {
        const x = 200 + step * i;
        const current = i + 1 === today.month;
        const digits = String(flights);
        drawFlaps(ctx, flights ? digits.padStart(2, ' ') : '', x, base + 16, Math.max(2, digits.length), { w: 32, h: 52, size: 32, color: current ? B.amber : B.text });
        text(MONTHS_SHORT[i], x + 32, base + 104, `${current ? 700 : 400} 21px B612`, current ? B.amber : B.muted, 'center');
    });

    return canvas.toBuffer('image/png');
}

/**
 * Glückwunsch-Karte für den Geburtstag selbst: eine Bordkarte vom alten ins neue Lebensjahr.
 */
async function renderCongratsCard({ name, avatarUrl, turning, day, month, year, serverName }) {
    const W = 1400;
    const H = 560;
    const TEAR = 1040; // hier wird der Abschnitt abgerissen
    const canvas = createCanvas(W, H);
    const ctx = canvas.getContext('2d');
    const rand = seededRandom(year * 400 + month * 32 + day + name.length);
    const passenger = cleanName(name);
    const shortDate = `${String(day).padStart(2, '0')}. ${MONTHS_SHORT[month - 1]}`;

    const text = (value, x, y, font, color, align = 'left') => {
        ctx.font = font;
        ctx.fillStyle = color;
        ctx.textAlign = align;
        ctx.textBaseline = 'alphabetic';
        ctx.fillText(value, x, y);
    };
    const field = (label, value, x, y, size = 32) => {
        text(label, x, y, '400 19px B612', T.muted);
        text(value, x, y + size + 6, `700 ${size}px B612`, T.ink);
    };
    // Schrift verkleinern, bis der Text passt, erst danach kürzen
    const fitted = (value, x, y, maxWidth, size, minSize) => {
        for (; size > minSize; size -= 2) {
            ctx.font = `700 ${size}px B612, Poppins`;
            if (ctx.measureText(value).width <= maxWidth) break;
        }
        ctx.font = `700 ${size}px B612, Poppins`;
        text(fitText(ctx, value, maxWidth), x, y, ctx.font, T.ink);
    };

    // Papier mit Kerben an der Abrisskante, drumherum bleibt das Bild durchsichtig
    ctx.beginPath();
    ctx.roundRect(0, 0, W, H, 26);
    ctx.fillStyle = T.paper;
    ctx.fill();
    ctx.save();
    ctx.clip();
    for (let i = 0; i < 1400; i++) {
        ctx.fillStyle = rand() < 0.5 ? 'rgba(90, 66, 30, 0.10)' : 'rgba(255, 255, 255, 0.35)';
        ctx.fillRect(rand() * W, rand() * H, 1 + rand() * 5, 1);
    }

    // Kopfzeile
    ctx.fillStyle = T.red;
    ctx.fillRect(0, 0, W, 92);
    drawPlane(ctx, 74, 46, 27, T.paper);
    ctx.font = '700 36px B612, Poppins';
    text(fitText(ctx, cleanName(serverName || 'Geburtstagsflug'), 560), 120, 59, ctx.font, T.paper);
    text('Bordkarte', TEAR - 44, 58, '400 32px B612', T.paper, 'right');
    text('Abschnitt', W - 44, 58, '400 26px B612', T.paper, 'right');
    ctx.restore();

    // Passfoto
    const photo = { x: 48, y: 136, w: 276, h: 330 };
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(photo.x, photo.y, photo.w, photo.h, 6);
    ctx.clip();
    const avatar = await loadAvatar(avatarUrl);
    if (avatar) {
        const s = Math.max(photo.w / avatar.width, photo.h / avatar.height);
        ctx.drawImage(avatar, photo.x + (photo.w - avatar.width * s) / 2, photo.y + (photo.h - avatar.height * s) / 2, avatar.width * s, avatar.height * s);
    } else {
        ctx.fillStyle = T.slate;
        ctx.fillRect(photo.x, photo.y, photo.w, photo.h);
        text(passenger.charAt(0).toUpperCase(), photo.x + photo.w / 2, photo.y + photo.h / 2 + 62, '700 170px B612, Poppins', T.paper, 'center');
    }
    ctx.restore();

    // Passagier und Strecke
    const x = 372;
    const width = TEAR - 44 - x;
    text('Passagier', x, 158, '400 19px B612', T.muted);
    fitted(passenger, x, 222, width, 60, 34);

    if (turning) {
        text('Von', x, 276, '400 19px B612', T.muted);
        text('Nach', x + 430, 276, '400 19px B612', T.muted);
        text(String(turning - 1), x - 4, 372, '700 104px B612', T.ink);
        text(String(turning), x + 426, 372, '700 104px B612', T.red);
        const from = x + 170;
        const to = x + 390;
        ctx.strokeStyle = T.ink;
        ctx.lineWidth = 4;
        ctx.setLineDash([4, 12]);
        ctx.beginPath();
        ctx.moveTo(from, 336);
        ctx.lineTo(to, 336);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = T.paper;
        ctx.fillRect((from + to) / 2 - 42, 300, 84, 72);
        drawPlane(ctx, (from + to) / 2, 336, 32, T.ink);
    } else {
        text('Dein Tag', x, 276, '400 19px B612', T.muted);
        text(shortDate, x - 4, 372, '700 104px B612', T.red);
    }

    ctx.fillStyle = T.line;
    ctx.fillRect(x, 404, width, 2);
    field('Datum', `${String(day).padStart(2, '0')}.${String(month).padStart(2, '0')}.${year}`, x, 440, 30);
    field('Gate', 'Kuchen', x + 270, 440, 30);
    field('Platz', '1A', x + 450, 440, 30);
    text('Boarding läuft. Geschenke bitte griffbereit halten.', x, 520, '400 21px B612', T.muted);

    // Stempel auf der Unterkante des Fotos
    ctx.save();
    ctx.translate(photo.x + photo.w / 2, photo.y + photo.h - 6);
    ctx.rotate(-0.1);
    ctx.globalAlpha = 0.95;
    ctx.strokeStyle = T.red;
    ctx.fillStyle = T.paper;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.roundRect(-112, -40, 224, 80, 8);
    ctx.fill();
    ctx.stroke();
    text('Alles Gute!', 0, 12, '700 33px B612', T.red, 'center');
    ctx.restore();

    // Abschnitt zum Abreißen
    const sx = TEAR + 44;
    const sw = W - 44 - sx;
    text('Passagier', sx, 158, '400 19px B612', T.muted);
    fitted(passenger, sx, 196, sw, 32, 22);
    if (turning) field('Strecke', `${turning - 1}–${turning}`, sx, 240, 40);
    else field('Datum', shortDate, sx, 240, 36);
    field('Platz', '1A', sx + 190, 240, 40);
    ctx.fillStyle = T.ink;
    for (let bx = sx; bx < sx + sw;) {
        const bar = 2 + Math.floor(rand() * 4) * 2;
        ctx.fillRect(bx, 330, Math.min(bar, sx + sw - bx), 146);
        bx += bar + 2 + Math.floor(rand() * 3) * 2;
    }
    text(`${year}${String(month).padStart(2, '0')}${String(day).padStart(2, '0')}`, sx, 510, '700 22px B612', T.muted);

    // Perforation und Kerben werden aus dem Papier gestanzt
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = '#000';
    for (let y = 40; y < H - 30; y += 20) {
        ctx.beginPath();
        ctx.arc(TEAR, y, 3.5, 0, Math.PI * 2);
        ctx.fill();
    }
    for (const y of [0, H]) {
        ctx.beginPath();
        ctx.arc(TEAR, y, 24, 0, Math.PI * 2);
        ctx.fill();
    }

    return canvas.toBuffer('image/png');
}

// Flugzeug von oben, fliegt nach rechts
function drawPlane(ctx, x, y, r, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(r / 10, r / 10);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(10, 0);
    ctx.quadraticCurveTo(9, -1.5, 6, -1.5);
    ctx.lineTo(2.5, -1.5);
    ctx.lineTo(-2.5, -9);
    ctx.lineTo(-4.8, -9);
    ctx.lineTo(-2.2, -1.5);
    ctx.lineTo(-6.2, -1.3);
    ctx.lineTo(-8.2, -4);
    ctx.lineTo(-9.8, -4);
    ctx.lineTo(-8.8, 0);
    ctx.lineTo(-9.8, 4);
    ctx.lineTo(-8.2, 4);
    ctx.lineTo(-6.2, 1.3);
    ctx.lineTo(-2.2, 1.5);
    ctx.lineTo(-4.8, 9);
    ctx.lineTo(-2.5, 9);
    ctx.lineTo(2.5, 1.5);
    ctx.lineTo(6, 1.5);
    ctx.quadraticCurveTo(9, 1.5, 10, 0);
    ctx.fill();
    ctx.restore();
}

module.exports = { renderTimeline, renderCongratsCard };
