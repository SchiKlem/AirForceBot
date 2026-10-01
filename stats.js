const { ChannelType, PermissionFlagsBits } = require('discord.js');
const db = require('./database.js');

const VOICE_TICK_SECONDS = 60;

// Monat als "2026-10", damit später auch Monats-Rückblicke möglich sind
function currentMonth() {
    return new Date().toISOString().slice(0, 7);
}

const COUNTER_COLUMNS = ['voice_seconds', 'messages', 'images'];

function addStat(guildId, userId, column, amount) {
    if (!COUNTER_COLUMNS.includes(column)) throw new Error(`Unbekannte Statistik: ${column}`);
    db.prepare(`
        INSERT INTO user_stats (guild_id, user_id, month, ${column}) VALUES (?, ?, ?, ?)
        ON CONFLICT(guild_id, user_id, month) DO UPDATE SET ${column} = ${column} + excluded.${column}
    `).run(guildId, userId, currentMonth(), amount);
}

function recordMessage(message) {
    if (!message.inGuild() || message.author.bot || message.system) return;

    addStat(message.guild.id, message.author.id, 'messages', 1);
    const images = message.attachments.filter(a => a.contentType?.startsWith('image/')).size;
    if (images > 0) addStat(message.guild.id, message.author.id, 'images', images);
}

// Läuft jede Minute: Wer gerade im Voice ist (außer AFK-Kanal), bekommt eine Minute gutgeschrieben.
// So geht bei einem Bot-Neustart höchstens eine Minute verloren.
function tickVoice(client) {
    for (const guild of client.guilds.cache.values()) {
        for (const state of guild.voiceStates.cache.values()) {
            if (!state.channelId || state.channelId === guild.afkChannelId) continue;
            if (state.member?.user.bot ?? true) continue;
            addStat(guild.id, state.id, 'voice_seconds', VOICE_TICK_SECONDS);
        }
    }
}

function formatNumber(n) {
    return n.toLocaleString('de-DE');
}

function formatVoice(seconds) {
    const hours = Math.floor(seconds / 3600);
    return hours >= 1 ? `${formatNumber(hours)} Std` : `${Math.floor(seconds / 60)} Min`;
}

function formatDays(joinedTimestamp) {
    const days = Math.floor((Date.now() - joinedTimestamp) / 86400000);
    return days === 1 ? '1 Tag' : `${formatNumber(days)} Tage`;
}

// Bestenliste aus der Datenbank, nur Leute, die noch auf dem Server sind
function topFromCounter(guild, members, column, limit, format) {
    const rows = db.prepare(`
        SELECT user_id, SUM(${column}) AS total FROM user_stats
        WHERE guild_id = ? GROUP BY user_id HAVING total > 0 ORDER BY total DESC LIMIT 50
    `).all(guild.id);

    return rows
        .filter(row => members.has(row.user_id))
        .slice(0, limit)
        .map(row => ({ member: members.get(row.user_id), value: format(row.total) }));
}

// Reihenfolge = Reihenfolge der Kanäle in der Kategorie
const STATS = [
    {
        key: 'members',
        emoji: '👥',
        title: 'Mitglieder',
        summary: members => formatNumber(members.filter(m => !m.user.bot).size),
    },
    {
        key: 'voice',
        emoji: '🎙️',
        title: 'Meiste Voice-Zeit',
        leaders: (guild, members, limit) => topFromCounter(guild, members, 'voice_seconds', limit, formatVoice),
    },
    {
        key: 'messages',
        emoji: '💬',
        title: 'Meiste Nachrichten',
        leaders: (guild, members, limit) => topFromCounter(guild, members, 'messages', limit, formatNumber),
    },
    {
        key: 'images',
        emoji: '🖼️',
        title: 'Meiste Bilder',
        leaders: (guild, members, limit) => topFromCounter(guild, members, 'images', limit, formatNumber),
    },
    {
        key: 'quotes',
        emoji: '📌',
        title: 'Meistzitiert',
        leaders: (guild, members, limit) => db.prepare(`
            SELECT author_id, COUNT(*) AS total FROM quotes
            WHERE guild_id = ? GROUP BY author_id ORDER BY total DESC LIMIT 50
        `).all(guild.id)
            .filter(row => members.has(row.author_id))
            .slice(0, limit)
            .map(row => ({ member: members.get(row.author_id), value: `${row.total}×` })),
    },
    {
        key: 'oldest',
        emoji: '🏛️',
        title: 'Am längsten dabei',
        leaders: (guild, members, limit) => [...members.filter(m => !m.user.bot && m.joinedTimestamp).values()]
            .sort((a, b) => a.joinedTimestamp - b.joinedTimestamp)
            .slice(0, limit)
            .map(member => ({ member, value: formatDays(member.joinedTimestamp) })),
    },
];

function channelName(guild, members, stat) {
    let text;
    if (stat.summary) {
        text = `${stat.emoji} ${stat.title}: ${stat.summary(members)}`;
    } else {
        const [first] = stat.leaders(guild, members, 1);
        text = first
            ? `${stat.emoji} ${stat.title}: ${first.member.displayName} · ${first.value}`
            : `${stat.emoji} ${stat.title}: noch niemand`;
    }
    return text.slice(0, 100);
}

// Alle dürfen die Kanäle sehen, aber niemand kann beitreten
function lockedOverwrites(guild) {
    return [
        {
            id: guild.roles.everyone.id,
            allow: [PermissionFlagsBits.ViewChannel],
            deny: [PermissionFlagsBits.Connect],
        },
        {
            id: guild.client.user.id,
            allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.Connect, PermissionFlagsBits.ManageChannels],
        },
    ];
}

// Legt Kategorie und fehlende Kanäle an. Bestehende Kanäle bleiben, damit man den Bereich auch reparieren kann.
async function createStatsChannels(guild) {
    const saved = db.prepare('SELECT * FROM stats_config WHERE guild_id = ?').get(guild.id);
    const channelIds = saved ? JSON.parse(saved.channels) : {};
    const members = await guild.members.fetch();

    let category = saved && await guild.channels.fetch(saved.category_id).catch(() => null);
    if (!category) {
        category = await guild.channels.create({
            name: '📊 Server-Stats',
            type: ChannelType.GuildCategory,
            position: 0,
            permissionOverwrites: lockedOverwrites(guild),
        });
    }

    for (const stat of STATS) {
        const existing = channelIds[stat.key] && await guild.channels.fetch(channelIds[stat.key]).catch(() => null);
        if (existing) continue;

        const channel = await guild.channels.create({
            name: channelName(guild, members, stat),
            type: ChannelType.GuildVoice,
            parent: category.id,
            permissionOverwrites: lockedOverwrites(guild),
        });
        channelIds[stat.key] = channel.id;
    }

    db.prepare('INSERT OR REPLACE INTO stats_config (guild_id, category_id, channels) VALUES (?, ?, ?)')
        .run(guild.id, category.id, JSON.stringify(channelIds));
    return category;
}

async function removeStatsChannels(guild) {
    const saved = db.prepare('SELECT * FROM stats_config WHERE guild_id = ?').get(guild.id);
    if (!saved) return false;

    for (const id of [...Object.values(JSON.parse(saved.channels)), saved.category_id]) {
        const channel = await guild.channels.fetch(id).catch(() => null);
        await channel?.delete().catch(() => null);
    }
    db.prepare('DELETE FROM stats_config WHERE guild_id = ?').run(guild.id);
    return true;
}

// Läuft alle 10 Minuten (Discord erlaubt nur 2 Umbenennungen pro Kanal in 10 Minuten)
async function updateStatsChannels(client) {
    for (const config of db.prepare('SELECT * FROM stats_config').all()) {
        const guild = client.guilds.cache.get(config.guild_id);
        if (!guild) continue;

        try {
            const members = await guild.members.fetch();
            const channelIds = JSON.parse(config.channels);

            for (const stat of STATS) {
                const channel = guild.channels.cache.get(channelIds[stat.key]);
                const name = channelName(guild, members, stat);
                if (channel && channel.name !== name) await channel.setName(name);
            }
        } catch (error) {
            console.error(`Fehler beim Aktualisieren der Stats-Kanäle (Guild ${guild.id}): ${error}`);
        }
    }
}

module.exports = {
    STATS,
    recordMessage,
    tickVoice,
    createStatsChannels,
    removeStatsChannels,
    updateStatsChannels,
    VOICE_TICK_SECONDS,
};
