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
const MONTH_LETTERS =['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];

const C = {
    bgTop: '#1c1038',
    bgBottom: '#0b0818',
    text: '#ffffff',
    muted: '#a99cc9',
    faint: 'rgba(255, 255, 255, 0.08)',
    gold: '#ffc94d',
    pink: '#ff6fae',
    violet: '#9b7bff',
    cyan: '#4fd6e8',
};
// Farben der Bordkarte
const T = {
    paper: '#efe5cf',
    ink: '#231d19',
    muted: '#75685a',
    line: '#cdbfa2',
    red: '#a3201b',
    slate: '#334155',
};
const RING_COLORS = [C.pink, C.violet, C.cyan, C.gold];
const CONFETTI_COLORS = [C.gold, C.pink, C.violet, C.cyan, '#ffffff'];

// Fester Zufall, damit das Konfetti bei jedem Neuzeichnen am selben Tag gleich aussieht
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

// Poppins kennt keine Emojis und keine exotischen Zeichen, die würden als Kästchen erscheinen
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

function drawBackground(ctx, width, height, seed, glow) {
    const bg = ctx.createLinearGradient(0, 0, 0, height);
    bg.addColorStop(0, C.bgTop);
    bg.addColorStop(1, C.bgBottom);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    if (glow) {
        const radial = ctx.createRadialGradient(glow.x, glow.y, 0, glow.x, glow.y, glow.r);
        radial.addColorStop(0, glow.color);
        radial.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = radial;
        ctx.fillRect(0, 0, width, height);
    }

    const rand = seededRandom(seed);
    for (let i = 0; i < 90; i++) {
        ctx.save();
        ctx.translate(rand() * width, rand() * height);
        ctx.rotate(rand() * Math.PI);
        ctx.globalAlpha = 0.12 + rand() * 0.3;
        ctx.fillStyle = CONFETTI_COLORS[Math.floor(rand() * CONFETTI_COLORS.length)];
        if (rand() < 0.5) {
            ctx.fillRect(-6, -2.5, 12, 5);
        } else {
            ctx.beginPath();
            ctx.arc(0, 0, 2 + rand() * 2.5, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.restore();
    }
}

async function loadAvatar(url) {
    if (!url) return null;
    try {
        return await loadImage(url);
    } catch {
        return null;
    }
}

// Rundes Profilbild mit farbigem Ring. Ohne Bild: Anfangsbuchstabe auf Farbfläche
function drawAvatar(ctx, image, name, x, y, r, ringColors, ringWidth) {
    const ring = ctx.createLinearGradient(x - r, y - r, x + r, y + r);
    ringColors.forEach((color, i) => ring.addColorStop(i / Math.max(ringColors.length - 1, 1), color));
    ctx.beginPath();
    ctx.arc(x, y, r + ringWidth, 0, Math.PI * 2);
    ctx.fillStyle = ring;
    ctx.fill();

    ctx.beginPath();
    ctx.arc(x, y, r + 2, 0, Math.PI * 2);
    ctx.fillStyle = C.bgBottom;
    ctx.fill();

    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.clip();
    if (image) {
        ctx.drawImage(image, x - r, y - r, r * 2, r * 2);
    } else {
        ctx.fillStyle = ringColors[0];
        ctx.fillRect(x - r, y - r, r * 2, r * 2);
        ctx.fillStyle = C.bgBottom;
        ctx.font = `800 ${Math.round(r)}px Poppins`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(cleanName(name).charAt(0).toUpperCase(), x, y + r * 0.06);
    }
    ctx.restore();
}

function drawPill(ctx, text, x, y, { fill, color, font, padX = 14, height = 32 }) {
    ctx.font = font;
    const width = ctx.measureText(text).width + padX * 2;
    ctx.beginPath();
    ctx.roundRect(x - width / 2, y - height / 2, width, height, height / 2);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y + 1);
}

function countdownText(days) {
    if (days === 0) return 'Heute!';
    if (days === 1) return 'Morgen';
    return `in ${days} Tagen`;
}

function formatDate(day, month) {
    return `${day}. ${MONTHS_SHORT[month - 1]}`;
}

/**
 * Zeichnet den Geburtstags-Zeitstrahl.
 * @param {object} data
 * @param {string} data.serverName
 * @param {{day:number, month:number, year:number}} data.today
 * @param {Array<{name:string, avatarUrl:string|null, day:number, month:number, daysUntil:number, turning:number|null}>} data.upcoming  sortiert, nächster zuerst
 * @param {number[]} data.monthCounts  Anzahl Geburtstage pro Monat (12 Einträge)
 * @param {number} data.total
 */
async function renderTimeline({ serverName, today, upcoming, monthCounts, total }) {
    const W = 1600;
    const H = 780;
    const canvas = createCanvas(W, H);
    const ctx = canvas.getContext('2d');

    const shown = upcoming.slice(0, 6);
    const hero = shown[0];
    const heroToday = hero?.daysUntil === 0;
    const LINE_Y = 380;
    const START_X = 120;
    const HERO_X = 360;

    drawBackground(ctx, W, H, today.year * 400 + today.month * 32 + today.day, hero && {
        x: HERO_X, y: LINE_Y, r: 420,
        color: heroToday ? 'rgba(255, 201, 77, 0.30)' : 'rgba(255, 111, 174, 0.20)',
    });

    // Kopfzeile
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = C.pink;
    ctx.font = '600 22px Poppins';
    ctx.letterSpacing = '6px';
    ctx.fillText('GEBURTSTAGE', 80, 82);
    ctx.letterSpacing = '0px';
    ctx.fillStyle = C.text;
    ctx.font = '800 54px Poppins';
    ctx.fillText(heroToday ? 'Heute wird gefeiert!' : 'Wer feiert als Nächstes?', 80, 146);

    ctx.textAlign = 'right';
    ctx.fillStyle = C.muted;
    ctx.font = '400 22px Poppins';
    ctx.fillText(fitText(ctx, cleanName(serverName), 520), W - 80, 82);
    ctx.font = '600 22px Poppins';
    ctx.fillStyle = C.text;
    ctx.fillText(`${total} ${total === 1 ? 'Geburtstag' : 'Geburtstage'} eingetragen`, W - 80, 118);
    if (upcoming.length > shown.length) {
        ctx.fillStyle = C.muted;
        ctx.font = '400 19px Poppins';
        ctx.fillText(`Die nächsten ${shown.length} · alle weiteren in der Liste`, W - 80, 150);
    }

    if (!hero) {
        ctx.textAlign = 'center';
        ctx.fillStyle = C.text;
        ctx.font = '700 44px Poppins';
        ctx.fillText('Noch keine Geburtstage eingetragen', W / 2, LINE_Y);
        ctx.fillStyle = C.muted;
        ctx.font = '400 26px Poppins';
        ctx.fillText('Klick unten auf „Geburtstag eintragen“ und sei der Erste.', W / 2, LINE_Y + 50);
        drawMonthStrip(ctx, W, H, monthCounts, today.month);
        return canvas.toBuffer('image/png');
    }

    // Zeitstrahl mit Pfeilspitze
    const END_X = W - 70;
    const line = ctx.createLinearGradient(START_X, 0, END_X, 0);
    line.addColorStop(0, C.gold);
    line.addColorStop(0.45, C.pink);
    line.addColorStop(1, C.violet);
    ctx.strokeStyle = line;
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(START_X, LINE_Y);
    ctx.lineTo(END_X - 14, LINE_Y);
    ctx.stroke();
    ctx.fillStyle = C.violet;
    ctx.beginPath();
    ctx.moveTo(END_X + 6, LINE_Y);
    ctx.lineTo(END_X - 18, LINE_Y - 14);
    ctx.lineTo(END_X - 18, LINE_Y + 14);
    ctx.closePath();
    ctx.fill();

    // "Heute"-Markierung am Anfang
    ctx.beginPath();
    ctx.arc(START_X, LINE_Y, 20, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 201, 77, 0.25)';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(START_X, LINE_Y, 10, 0, Math.PI * 2);
    ctx.fillStyle = C.gold;
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.fillStyle = C.gold;
    ctx.font = '700 20px Poppins';
    ctx.letterSpacing = '3px';
    ctx.fillText('HEUTE', START_X, LINE_Y - 42);
    ctx.letterSpacing = '0px';
    ctx.fillStyle = C.muted;
    ctx.font = '400 18px Poppins';
    ctx.fillText(formatDate(today.day, today.month), START_X, LINE_Y + 50);

    const avatars = await Promise.all(shown.map(entry => loadAvatar(entry.avatarUrl)));

    // Der Nächste: groß und hervorgehoben
    const heroR = 104;
    drawPill(ctx, formatDate(hero.day, hero.month), HERO_X, LINE_Y - heroR - 44, {
        fill: heroToday ? C.gold : C.pink, color: C.bgBottom, font: '700 20px Poppins', height: 36, padX: 18,
    });
    drawAvatar(ctx, avatars[0], hero.name, HERO_X, LINE_Y, heroR, heroToday ? [C.gold, '#ffe9a8', C.gold] : [C.gold, C.pink, C.violet], 9);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = C.text;
    ctx.font = '700 36px Poppins';
    ctx.fillText(fitText(ctx, cleanName(hero.name), 400), HERO_X, LINE_Y + heroR + 62);
    ctx.fillStyle = heroToday ? C.gold : C.pink;
    ctx.font = '800 28px Poppins';
    const heroLine = heroToday ? 'Hat heute Geburtstag!' : countdownText(hero.daysUntil);
    ctx.fillText(hero.turning ? `${heroLine}  ·  wird ${hero.turning}` : heroLine, HERO_X, LINE_Y + heroR + 102);

    // Die Nächsten danach, gleichmäßig verteilt und kleiner
    const rest = shown.slice(1);
    if (rest.length) {
        const from = 640;
        const to = W - 170;
        const step = rest.length === 1 ? 0 : Math.min((to - from) / (rest.length - 1), 250);
        const slot = rest.length === 1 ? 240 : Math.min(step - 16, 220);
        const r = rest.length > 3 ? 60 : 68;

        rest.forEach((entry, i) => {
            const x = from + step * i;
            const color = entry.daysUntil === 0 ? C.gold : RING_COLORS[i % RING_COLORS.length];
            drawPill(ctx, formatDate(entry.day, entry.month), x, LINE_Y - r - 36, {
                fill: C.faint, color: C.text, font: '600 17px Poppins', height: 30,
            });
            drawAvatar(ctx, avatars[i + 1], entry.name, x, LINE_Y, r, [color, color], 5);

            ctx.textAlign = 'center';
            ctx.textBaseline = 'alphabetic';
            ctx.fillStyle = C.text;
            ctx.font = '600 23px Poppins';
            ctx.fillText(fitText(ctx, cleanName(entry.name), slot), x, LINE_Y + r + 44);
            ctx.fillStyle = entry.daysUntil === 0 ? C.gold : C.muted;
            ctx.font = `${entry.daysUntil <= 1 ? 700 : 400} 19px Poppins`;
            ctx.fillText(countdownText(entry.daysUntil), x, LINE_Y + r + 74);
            if (entry.turning) {
                ctx.fillStyle = C.muted;
                ctx.font = '400 17px Poppins';
                ctx.fillText(`wird ${entry.turning}`, x, LINE_Y + r + 100);
            }
        });
    }

    drawMonthStrip(ctx, W, H, monthCounts, today.month);
    return canvas.toBuffer('image/png');
}

// Mini-Diagramm unten: Wie viele Geburtstage fallen in welchen Monat?
function drawMonthStrip(ctx, W, H, monthCounts, currentMonth) {
    const top = H - 128;
    const left = 80;
    const right = W - 80;

    ctx.fillStyle = C.faint;
    ctx.fillRect(left, top - 26, right - left, 1);

    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = C.muted;
    ctx.font = '600 16px Poppins';
    ctx.letterSpacing = '3px';
    ctx.fillText('GEBURTSTAGE PRO MONAT', left, top + 4);
    ctx.letterSpacing = '0px';

    const chartLeft = left + 300;
    const colW = (right - chartLeft) / 12;
    const barMax = 54;
    const baseY = top + 52;
    const max = Math.max(...monthCounts, 1);

    monthCounts.forEach((count, i) => {
        const x = chartLeft + colW * i + colW / 2;
        const isCurrent = i + 1 === currentMonth;
        const barW = Math.min(colW * 0.5, 44);
        const h = count ? Math.max(8, (count / max) * barMax) : 3;

        ctx.beginPath();
        ctx.roundRect(x - barW / 2, baseY - h, barW, h, Math.min(6, h / 2));
        ctx.fillStyle = isCurrent ? C.gold : count ? 'rgba(155, 123, 255, 0.75)' : C.faint;
        ctx.fill();

        ctx.textAlign = 'center';
        if (count) {
            ctx.fillStyle = isCurrent ? C.gold : C.text;
            ctx.font = '600 15px Poppins';
            ctx.fillText(String(count), x, baseY - h - 8);
        }
        ctx.fillStyle = isCurrent ? C.gold : C.muted;
        ctx.font = `${isCurrent ? 700 : 400} 16px Poppins`;
        ctx.fillText(MONTH_LETTERS[i], x, baseY + 26);
    });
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
