const {
    EmbedBuilder,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    ModalBuilder,
    LabelBuilder,
    TextInputBuilder,
    TextInputStyle,
    StringSelectMenuBuilder,
    AttachmentBuilder,
} = require('discord.js');
const db = require('./database.js');
const { renderTimeline, renderCongratsCard } = require('./birthdayCard.js');

const COLOR = '#f0b43c';
const TIME_ZONE = 'Europe/Berlin';
const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];

const WISHES = [
    'Heute dreht sich alles um dich. Lass dich feiern!',
    'Ein Jahr mehr Erfahrung, null Prozent weniger Chaos. Alles Gute!',
    'Der ganze Server stößt heute auf dich an. 🥂',
    'Möge dein Ping niedrig und dein Kuchen groß sein. 🎂',
    'Level up! 🎮 Alles Gute zum neuen Lebensjahr.',
    'Heute gibt es keine Ausreden: Du wirst gefeiert.',
];

// ---------- Datum (immer deutsche Zeit, egal wo der Bot läuft) ----------

function today() {
    const [year, month, day] = new Intl.DateTimeFormat('en-CA', {
        timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit',
    }).format(new Date()).split('-').map(Number);
    return { year, month, day, key: `${year}-${month}-${day}` };
}

function isLeapYear(year) {
    return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function daysInMonth(month, year = 2024) {
    return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

// Wer am 29. Februar Geburtstag hat, feiert in normalen Jahren am 28.
function celebrationDay(entry, year) {
    return entry.month === 2 && entry.day === 29 && !isLeapYear(year) ? 28 : entry.day;
}

function nextBirthday(entry, now) {
    const todayUtc = Date.UTC(now.year, now.month - 1, now.day);
    let year = now.year;
    let date = Date.UTC(year, entry.month - 1, celebrationDay(entry, year));
    if (date < todayUtc) {
        year += 1;
        date = Date.UTC(year, entry.month - 1, celebrationDay(entry, year));
    }
    return {
        daysUntil: Math.round((date - todayUtc) / 86_400_000),
        turning: entry.year ? year - entry.year : null,
    };
}

// ---------- Daten ----------

// Nur Leute, die noch auf dem Server sind. Ausgetretene bleiben gespeichert, falls sie wiederkommen
async function loadEntries(guild) {
    const rows = db.prepare('SELECT * FROM birthdays WHERE guild_id = ?').all(guild.id);
    const ids = rows.map(row => row.user_id);
    const members = new Map();

    for (let i = 0; i < ids.length; i += 100) {
        const fetched = await guild.members.fetch({ user: ids.slice(i, i + 100) }).catch(() => null);
        fetched?.forEach(member => members.set(member.id, member));
    }

    return rows
        .filter(row => members.has(row.user_id))
        .map(row => ({ ...row, member: members.get(row.user_id) }));
}

// Pro Server immer nur ein Update gleichzeitig, sonst entstehen doppelte Übersichten
const locks = new Map();
function withLock(guildId, task) {
    const run = (locks.get(guildId) ?? Promise.resolve()).then(task, task);
    locks.set(guildId, run.catch(() => null));
    return run;
}

// ---------- Übersicht ----------

async function buildOverview(guild) {
    const now = today();
    const entries = await loadEntries(guild);

    const upcoming = entries
        .map(entry => ({ ...entry, ...nextBirthday(entry, now) }))
        .sort((a, b) => a.daysUntil - b.daysUntil || a.member.displayName.localeCompare(b.member.displayName));

    const monthCounts = Array(12).fill(0);
    entries.forEach(entry => monthCounts[entry.month - 1]++);

    const image = await renderTimeline({
        serverName: guild.name,
        today: now,
        total: entries.length,
        monthCounts,
        upcoming: upcoming.map(entry => ({
            name: entry.member.displayName,
            avatarUrl: entry.member.displayAvatarURL({ extension: 'png', size: 256 }),
            day: entry.day,
            month: entry.month,
            daysUntil: entry.daysUntil,
            turning: entry.turning,
        })),
    });

    // Komplette Liste als Text, nach Monat sortiert
    const lines = [];
    for (let month = 1; month <= 12; month++) {
        const inMonth = upcoming
            .filter(entry => entry.month === month)
            .sort((a, b) => a.day - b.day);
        if (!inMonth.length) continue;

        const people = inMonth.map(entry =>
            entry.daysUntil === 0 ? `🎂 **${entry.day}.** <@${entry.user_id}>` : `\`${String(entry.day).padStart(2, '0')}.\` <@${entry.user_id}>`,
        );
        lines.push(`${month === now.month ? '📍 ' : ''}**${MONTHS[month - 1]}**`, people.join('  ·  '), '');
    }

    let description =
        'Trag deinen Geburtstag ein, dann gratuliert dir der Bot an deinem Tag. 🎉\n' +
        '-# Das Jahr ist freiwillig und wird nur für „wird 25“ genutzt. Austragen geht jederzeit.\n\n' +
        (lines.length ? lines.join('\n') : '*Noch niemand eingetragen. Mach den Anfang!*');
    if (description.length > 4000) description = description.slice(0, 3990) + '\n…';

    const embed = new EmbedBuilder()
        .setColor(COLOR)
        .setTitle('🎂 Geburtstagskalender')
        .setDescription(description)
        .setImage('attachment://geburtstage.png')
        .setFooter({ text: 'Aktualisiert sich automatisch' })
        .setTimestamp();

    const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId('bday_add')
            .setLabel('Geburtstag eintragen')
            .setEmoji('🎂')
            .setStyle(ButtonStyle.Primary),
        new ButtonBuilder()
            .setCustomId('bday_remove')
            .setLabel('Austragen')
            .setStyle(ButtonStyle.Secondary),
    );

    return {
        embeds: [embed],
        components: [row],
        files: [new AttachmentBuilder(image, { name: 'geburtstage.png' })],
    };
}

// Übersicht neu zeichnen. repost: alte Nachricht löschen und unten neu posten (z. B. nach einem Glückwunsch)
async function updateOverview(guild, { repost = false } = {}) {
    const config = db.prepare('SELECT * FROM birthday_config WHERE guild_id = ?').get(guild.id);
    const channel = config && await guild.channels.fetch(config.channel_id).catch(() => null);
    if (!channel) return null;

    const payload = await buildOverview(guild);
    const old = config.message_id && await channel.messages.fetch(config.message_id).catch(() => null);

    if (old && !repost) {
        await old.edit({ ...payload, attachments: [] });
        return old;
    }

    await old?.delete().catch(() => null);
    const message = await channel.send(payload);
    db.prepare('UPDATE birthday_config SET message_id = ? WHERE guild_id = ?').run(message.id, guild.id);
    return message;
}

// ---------- Glückwunsch ----------

async function congratulate(channel, entry, now) {
    const { member } = entry;
    const turning = entry.year ? now.year - entry.year : null;

    const card = await renderCongratsCard({
        name: member.displayName,
        avatarUrl: member.displayAvatarURL({ extension: 'png', size: 512 }),
        turning,
        day: now.day,
        month: now.month,
        year: now.year,
        serverName: member.guild.name,
    });

    const wish = WISHES[Math.floor(Math.random() * WISHES.length)];
    const message = await channel.send({
        content: `## 🎉 Happy Birthday, ${member}!\n${wish}`,
        files: [new AttachmentBuilder(card, { name: 'happy-birthday.png' })],
        allowedMentions: { users: [member.id] },
    });

    // Glückwünsche landen im Thread, damit der Kanal übersichtlich bleibt
    const thread = await message.startThread({
        name: `🎉 Glückwünsche für ${member.displayName}`.slice(0, 100),
        autoArchiveDuration: 1440,
    }).catch(() => null);
    await thread?.send('Schreibt eure Glückwünsche hier rein! 👇').catch(() => null);
}

// Gratuliert allen, die heute Geburtstag haben (jedem nur einmal pro Jahr) und hält die Übersicht aktuell
async function runGuild(guild) {
    return withLock(guild.id, async () => {
        const config = db.prepare('SELECT * FROM birthday_config WHERE guild_id = ?').get(guild.id);
        const channel = config && await guild.channels.fetch(config.channel_id).catch(() => null);
        if (!channel) return;

        const now = today();
        const alreadyDone = db.prepare('SELECT 1 FROM birthday_congrats WHERE guild_id = ? AND user_id = ? AND year = ?');
        const due = db.prepare('SELECT * FROM birthdays WHERE guild_id = ? AND month = ?').all(guild.id, now.month)
            .filter(row => celebrationDay(row, now.year) === now.day && !alreadyDone.get(guild.id, row.user_id, now.year));

        let congratulated = false;
        if (due.length) {
            const present = new Map((await loadEntries(guild)).map(entry => [entry.user_id, entry]));
            for (const row of due) {
                const entry = present.get(row.user_id);
                if (!entry) continue;
                try {
                    await congratulate(channel, entry, now);
                    db.prepare('INSERT OR IGNORE INTO birthday_congrats (guild_id, user_id, year) VALUES (?, ?, ?)').run(guild.id, row.user_id, now.year);
                    congratulated = true;
                } catch (error) {
                    console.error(`Geburtstagsgruß fehlgeschlagen (Guild ${guild.id}, User ${row.user_id}): ${error}`);
                }
            }
        }

        // Countdowns ändern sich einmal am Tag, nach einem Glückwunsch muss die Übersicht wieder nach unten
        if (congratulated || config.last_refresh !== now.key) {
            await updateOverview(guild, { repost: congratulated });
            db.prepare('UPDATE birthday_config SET last_refresh = ? WHERE guild_id = ?').run(now.key, guild.id);
        }
    });
}

async function checkAllBirthdays(client) {
    const configs = db.prepare('SELECT guild_id FROM birthday_config').all();
    for (const { guild_id } of configs) {
        const guild = client.guilds.cache.get(guild_id);
        if (!guild) continue;
        try {
            await runGuild(guild);
        } catch (error) {
            console.error(`Fehler bei den Geburtstagen (Guild ${guild_id}): ${error}`);
        }
    }
}

// ---------- Formular & Buttons ----------

function buildModal(existing) {
    const day = new TextInputBuilder()
        .setCustomId('bday_day')
        .setStyle(TextInputStyle.Short)
        .setPlaceholder('z. B. 16')
        .setMinLength(1)
        .setMaxLength(2)
        .setRequired(true);
    if (existing) day.setValue(String(existing.day));

    const month = new StringSelectMenuBuilder()
        .setCustomId('bday_month')
        .setPlaceholder('Monat auswählen')
        .setMinValues(1)
        .setMaxValues(1)
        .addOptions(MONTHS.map((name, i) => ({ label: name, value: String(i + 1), default: existing?.month === i + 1 })));

    const year = new TextInputBuilder()
        .setCustomId('bday_year')
        .setStyle(TextInputStyle.Short)
        .setPlaceholder('z. B. 2002')
        .setMinLength(4)
        .setMaxLength(4)
        .setRequired(false);
    if (existing?.year) year.setValue(String(existing.year));

    return new ModalBuilder()
        .setCustomId('bday_modal')
        .setTitle('🎂 Geburtstag eintragen')
        .addLabelComponents(
            new LabelBuilder().setLabel('Tag').setTextInputComponent(day),
            new LabelBuilder().setLabel('Monat').setStringSelectMenuComponent(month),
            new LabelBuilder()
                .setLabel('Geburtsjahr (optional)')
                .setDescription('Nur für die Anzeige „wird 25“. Kann leer bleiben.')
                .setTextInputComponent(year),
        );
}

async function handleBirthdayInteraction(interaction) {
    const guild = interaction.guild;

    if (interaction.isButton() && interaction.customId === 'bday_add') {
        const existing = db.prepare('SELECT * FROM birthdays WHERE guild_id = ? AND user_id = ?').get(guild.id, interaction.user.id);
        return interaction.showModal(buildModal(existing));
    }

    if (interaction.isButton() && interaction.customId === 'bday_remove') {
        const result = db.prepare('DELETE FROM birthdays WHERE guild_id = ? AND user_id = ?').run(guild.id, interaction.user.id);
        if (!result.changes) {
            return interaction.reply({ content: 'Du bist gar nicht eingetragen. 🤷', ephemeral: true });
        }
        await interaction.reply({ content: '🗑️ Dein Geburtstag wurde entfernt.', ephemeral: true });
        return withLock(guild.id, () => updateOverview(guild));
    }

    if (interaction.isModalSubmit() && interaction.customId === 'bday_modal') {
        const now = today();
        const day = Number(interaction.fields.getTextInputValue('bday_day').trim());
        const month = Number(interaction.fields.getStringSelectValues('bday_month')[0]);
        const yearText = interaction.fields.getTextInputValue('bday_year').trim();
        const year = yearText ? Number(yearText) : null;

        if (!Number.isInteger(day)) {
            return interaction.reply({ content: '❌ Bitte gib den Tag als Zahl ein, z. B. **16**.', ephemeral: true });
        }
        if (day < 1 || day > daysInMonth(month)) {
            return interaction.reply({ content: `❌ Den **${interaction.fields.getTextInputValue('bday_day')}.** gibt es im ${MONTHS[month - 1]} nicht.`, ephemeral: true });
        }
        if (year !== null && (!Number.isInteger(year) || year < 1900 || year > now.year)) {
            return interaction.reply({ content: '❌ Das Geburtsjahr sieht nicht richtig aus. Lass das Feld einfach leer, wenn du es nicht angeben willst.', ephemeral: true });
        }
        if (year !== null && month === 2 && day === 29 && !isLeapYear(year)) {
            return interaction.reply({ content: `❌ ${year} war kein Schaltjahr, da gab es keinen 29. Februar.`, ephemeral: true });
        }

        db.prepare(`INSERT INTO birthdays (guild_id, user_id, day, month, year) VALUES (?, ?, ?, ?, ?)
                    ON CONFLICT(guild_id, user_id) DO UPDATE SET day = excluded.day, month = excluded.month, year = excluded.year`)
            .run(guild.id, interaction.user.id, day, month, year);

        const isToday = month === now.month && celebrationDay({ day, month }, now.year) === now.day;
        await interaction.reply({
            content: `✅ Eingetragen: **${day}. ${MONTHS[month - 1]}**${year ? ` ${year}` : ''}.` +
                (isToday ? '\nMoment… das ist ja heute! 🎉' : ''),
            ephemeral: true,
        });

        // Schaut auch gleich, ob heute gratuliert werden muss, und zeichnet die Übersicht neu
        await withLock(guild.id, () => updateOverview(guild));
        if (isToday) await runGuild(guild);
    }
}

module.exports = { checkAllBirthdays, handleBirthdayInteraction, updateOverview, withLock };
