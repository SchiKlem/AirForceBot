const path = require('node:path');
const { createCanvas, loadImage, GlobalFonts } = require('@napi-rs/canvas');

// Schrift liegt im Repo, damit das Bild auf jedem Server gleich aussieht (keine Systemschriften nötig)
for (const weight of ['Regular', 'SemiBold', 'Bold', 'ExtraBold']) {
    GlobalFonts.registerFromPath(path.join(__dirname, 'assets', 'fonts', `Poppins-${weight}.ttf`), 'Poppins');
}

const MONTHS_SHORT = ['JAN', 'FEB', 'MÄR', 'APR', 'MAI', 'JUN', 'JUL', 'AUG', 'SEP', 'OKT', 'NOV', 'DEZ'];
const MONTHS_LONG = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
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
 * Glückwunsch-Karte für den Geburtstag selbst.
 */
async function renderCongratsCard({ name, avatarUrl, turning, day, month, year }) {
    const W = 1400;
    const H = 560;
    const canvas = createCanvas(W, H);
    const ctx = canvas.getContext('2d');
    const AX = 300;
    const AY = H / 2;

    drawBackground(ctx, W, H, year * 400 + month * 32 + day + name.length, {
        x: AX, y: AY, r: 460, color: 'rgba(255, 201, 77, 0.32)',
    });

    drawAvatar(ctx, await loadAvatar(avatarUrl), name, AX, AY, 170, [C.gold, C.pink, C.violet, C.gold], 12);

    const textX = 560;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = C.gold;
    ctx.font = '700 26px Poppins';
    ctx.letterSpacing = '8px';
    ctx.fillText('HAPPY BIRTHDAY', textX, 170);
    ctx.letterSpacing = '0px';

    ctx.fillStyle = C.text;
    ctx.font = '800 76px Poppins';
    ctx.fillText('Alles Gute,', textX, 260);
    const nameGradient = ctx.createLinearGradient(textX, 0, W - 80, 0);
    nameGradient.addColorStop(0, C.pink);
    nameGradient.addColorStop(1, C.violet);
    ctx.fillStyle = nameGradient;
    ctx.fillText(fitText(ctx, `${cleanName(name)}!`, W - textX - 70), textX, 350);

    if (turning) {
        ctx.font = '700 30px Poppins';
        const label = `wird heute ${turning}`;
        const width = ctx.measureText(label).width + 48;
        ctx.beginPath();
        ctx.roundRect(textX, 392, width, 54, 27);
        ctx.fillStyle = C.gold;
        ctx.fill();
        ctx.fillStyle = C.bgBottom;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, textX + 24, 420);
    } else {
        ctx.fillStyle = C.muted;
        ctx.font = '400 30px Poppins';
        ctx.fillText(`${day}. ${MONTHS_LONG[month - 1]} – dein Tag.`, textX, 425);
    }

    return canvas.toBuffer('image/png');
}

module.exports = { renderTimeline, renderCongratsCard };
