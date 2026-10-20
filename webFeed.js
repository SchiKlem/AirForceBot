const fs = require('node:fs');
const path = require('node:path');
const db = require('./database.js');

// Spiegelt die Nachrichten eines Kanals in die Datenbank, damit die Webseite sie als News anzeigen kann.
// Bilder werden nach web_media/ geladen, weil Discord-Anhang-Links nach einiger Zeit ablaufen.

const MEDIA_DIR = path.join(__dirname, 'web_media');
const IMAGE_TYPES = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'avif'];
const BACKFILL_LIMIT = 50;

// Speichervorgänge pro Nachricht nacheinander ausführen (z. B. Senden und direkt danach Ping wegbearbeiten)
const queues = new Map();

function enqueue(messageId, task) {
    const next = (queues.get(messageId) ?? Promise.resolve()).then(task).catch(error =>
        console.error(`Fehler beim Web-Feed (Nachricht ${messageId}): ${error}`));
    queues.set(messageId, next);
    next.finally(() => {
        if (queues.get(messageId) === next) queues.delete(messageId);
    });
    return next;
}

function getFeedChannelId(guildId) {
    return db.prepare('SELECT channel_id FROM web_feed_config WHERE guild_id = ?').get(guildId)?.channel_id ?? null;
}

function isFeedMessage(message) {
    return Boolean(message.guildId) && getFeedChannelId(message.guildId) === message.channelId;
}

// Erwähnungen von Personen und Kanälen in Namen auflösen. Rollen-Pings und @everyone bleiben roh,
// die Webseite blendet sie aus
function resolveMentions(text, message) {
    return text
        .replace(/<@!?(\d+)>/g, (match, id) => {
            const member = message.guild?.members.cache.get(id);
            const user = message.client.users.cache.get(id);
            const name = member?.displayName ?? user?.displayName;
            return name ? `@${name}` : match;
        })
        .replace(/<#(\d+)>/g, (match, id) => {
            const channel = message.guild?.channels.cache.get(id);
            return channel ? `#${channel.name}` : match;
        });
}

function imageExtension(url, contentType) {
    const fromType = contentType?.match(/^image\/(\w+)/)?.[1];
    const fromUrl = url && new URL(url).pathname.split('.').pop()?.toLowerCase();
    const extension = IMAGE_TYPES.includes(fromType) ? fromType : fromUrl;
    return IMAGE_TYPES.includes(extension) ? extension : null;
}

function removeMedia(messageId) {
    if (!fs.existsSync(MEDIA_DIR)) return;
    for (const file of fs.readdirSync(MEDIA_DIR)) {
        if (file.startsWith(`${messageId}-`)) fs.rmSync(path.join(MEDIA_DIR, file), { force: true });
    }
}

// Lädt ein Bild herunter und gibt es im Format der Webseite zurück: { file, width, height }
async function downloadImage(messageId, index, source) {
    const extension = imageExtension(source?.url, source?.contentType);
    if (!extension) return null;

    // Der Proxy-Link funktioniert auch für Bilder von fremden Seiten (z. B. Embed-Vorschauen)
    const response = await fetch(source.proxyURL ?? source.url);
    if (!response.ok) throw new Error(`Bild ${source.url} lieferte ${response.status}`);

    const file = `${messageId}-${index}.${extension}`;
    fs.mkdirSync(MEDIA_DIR, { recursive: true });
    fs.writeFileSync(path.join(MEDIA_DIR, file), Buffer.from(await response.arrayBuffer()));
    return { file, width: source.width ?? null, height: source.height ?? null };
}

async function saveMessage(message) {
    // Bilder zählen über alle Anhänge und Embeds hinweg, damit jeder Dateiname eindeutig ist
    let index = 0;
    const download = async source => {
        if (!source?.url) return null;
        try {
            return await downloadImage(message.id, index++, source);
        } catch (error) {
            console.error(`Web-Feed: Bild konnte nicht geladen werden: ${error}`);
            return null;
        }
    };

    removeMedia(message.id);

    const attachments = [];
    for (const attachment of message.attachments.values()) {
        const image = await download(attachment);
        if (image) attachments.push(image);
    }

    const embeds = [];
    for (const embed of message.embeds) {
        embeds.push({
            type: embed.data.type ?? 'rich',
            title: embed.title ?? null,
            description: embed.description ? resolveMentions(embed.description, message) : null,
            url: embed.url ?? null,
            color: embed.hexColor ?? null,
            author: embed.author?.name ?? null,
            footer: embed.footer?.text ?? null,
            timestamp: embed.timestamp ?? null,
            fields: embed.fields.map(field => ({
                name: field.name,
                value: resolveMentions(field.value, message),
                inline: Boolean(field.inline),
            })),
            image: await download(embed.image),
            thumbnail: await download(embed.thumbnail),
        });
    }

    // Ankündigungen schickt der Bot selbst, auf der Webseite steht dann der Server als Absender
    const fromBot = message.author.id === message.client.user.id;
    const authorName = fromBot ? message.guild.name : (message.member?.displayName ?? message.author.displayName);
    const authorAvatar = fromBot && message.guild.iconURL()
        ? message.guild.iconURL({ extension: 'png', size: 128 })
        : (message.member ?? message.author).displayAvatarURL({ extension: 'png', size: 128 });

    db.prepare(`
        INSERT INTO web_announcements
            (message_id, guild_id, channel_id, url, author_name, author_avatar, content, clean_content,
             embeds, attachments, created_at, edited_at)
        VALUES (@id, @guild, @channel, @url, @authorName, @authorAvatar, @content, @cleanContent,
                @embeds, @attachments, @createdAt, @editedAt)
        ON CONFLICT(message_id) DO UPDATE SET
            channel_id = excluded.channel_id, url = excluded.url, author_name = excluded.author_name,
            author_avatar = excluded.author_avatar, content = excluded.content, clean_content = excluded.clean_content,
            embeds = excluded.embeds, attachments = excluded.attachments, edited_at = excluded.edited_at
    `).run({
        id: message.id,
        guild: message.guildId,
        channel: message.channelId,
        url: message.url,
        authorName,
        authorAvatar,
        content: message.content,
        cleanContent: resolveMentions(message.content, message),
        embeds: JSON.stringify(embeds),
        attachments: JSON.stringify(attachments),
        createdAt: message.createdTimestamp,
        editedAt: message.editedTimestamp ?? null,
    });
}

function deleteMessage(messageId) {
    db.prepare('DELETE FROM web_announcements WHERE message_id = ?').run(messageId);
    removeMedia(messageId);
}

// Nur Beiträge mit Inhalt (keine leeren Systemnachrichten wie "hat eine Nachricht angepinnt")
function hasContent(message) {
    return !message.system && (message.content || message.embeds.length || message.attachments.size);
}

function handleCreate(message) {
    if (!isFeedMessage(message) || !hasContent(message)) return;
    enqueue(message.id, () => saveMessage(message));
}

async function handleUpdate(message) {
    if (!isFeedMessage(message)) return;
    // Nach einem Neustart kennt der Bot alte Nachrichten nicht, dann wird sie nachgeladen
    const full = message.partial ? await message.fetch().catch(() => null) : message;
    if (!full) return;
    enqueue(full.id, () => (hasContent(full) ? saveMessage(full) : deleteMessage(full.id)));
}

function handleDelete(message) {
    if (!isFeedMessage(message)) return;
    enqueue(message.id, () => deleteMessage(message.id));
}

// Holt die letzten Nachrichten des Kanals und gleicht Änderungen ab, die passiert sind, während der Bot offline war
async function syncChannel(channel) {
    const messages = [...(await channel.messages.fetch({ limit: BACKFILL_LIMIT })).values()]
        .filter(hasContent)
        .sort((a, b) => a.createdTimestamp - b.createdTimestamp);

    const stored = new Map(db.prepare('SELECT message_id, edited_at FROM web_announcements WHERE channel_id = ?')
        .all(channel.id).map(row => [row.message_id, row.edited_at]));

    let saved = 0;
    for (const message of messages) {
        const known = stored.has(message.id) && stored.get(message.id) === (message.editedTimestamp ?? null);
        if (known) continue;
        await enqueue(message.id, () => saveMessage(message));
        saved++;
    }

    // Gespeicherte Beiträge im abgeglichenen Zeitraum, die es im Kanal nicht mehr gibt, wurden gelöscht
    const oldest = messages[0]?.createdTimestamp ?? 0;
    const present = new Set(messages.map(message => message.id));
    const gone = db.prepare('SELECT message_id FROM web_announcements WHERE channel_id = ? AND created_at >= ?')
        .all(channel.id, oldest).filter(row => !present.has(row.message_id));
    for (const row of gone) await enqueue(row.message_id, () => deleteMessage(row.message_id));

    return { total: messages.length, saved, removed: gone.length };
}

async function syncAllFeeds(client) {
    for (const { guild_id, channel_id } of db.prepare('SELECT * FROM web_feed_config').all()) {
        try {
            const channel = await client.channels.fetch(channel_id).catch(() => null);
            if (!channel || channel.guildId !== guild_id) continue;
            await syncChannel(channel);
        } catch (error) {
            console.error(`Fehler beim Abgleichen des Web-Feeds (Guild ${guild_id}): ${error}`);
        }
    }
}

module.exports = { handleCreate, handleUpdate, handleDelete, syncChannel, syncAllFeeds };
