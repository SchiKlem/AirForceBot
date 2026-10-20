const fs = require('node:fs');
const path = require('node:path');
const { MessageType, MessageFlags } = require('discord.js');
const db = require('./database.js');

// Bilder werden lokal gespeichert, weil Discord-Links nach ca. 24 Stunden ablaufen
const MEDIA_DIR = path.join(__dirname, 'web_media');
const MAX_IMAGE_SIZE = 25 * 1024 * 1024;
const SYNC_LIMIT = 50;
const IMAGE_EXTENSIONS = /^(png|jpe?g|gif|webp|avif)$/;

fs.mkdirSync(MEDIA_DIR, { recursive: true });

function isFeedChannel(channelId) {
    return Boolean(db.prepare('SELECT 1 FROM web_feed_config WHERE channel_id = ?').get(channelId));
}

// Nur echte Beiträge speichern, keine Systemnachrichten wie "... folgt jetzt diesem Kanal"
function isPost(message) {
    if (message.type !== MessageType.Default && message.type !== MessageType.Reply) return false;
    return Boolean(message.content || message.embeds.length || message.attachments.size);
}

function imageExtension(url, contentType) {
    const fromUrl = path.extname(new URL(url).pathname).slice(1).toLowerCase();
    if (IMAGE_EXTENSIONS.test(fromUrl)) return fromUrl;
    const fromType = contentType.split('/')[1]?.split(';')[0] ?? '';
    return IMAGE_EXTENSIONS.test(fromType) ? fromType : 'png';
}

// Lädt ein Bild herunter und gibt den lokalen Dateinamen zurück, oder null, wenn es nicht klappt
async function downloadImage(url, baseName) {
    try {
        const response = await fetch(url);
        const contentType = response.headers.get('content-type') ?? '';
        if (!response.ok || !contentType.startsWith('image/')) return null;

        const buffer = Buffer.from(await response.arrayBuffer());
        if (buffer.length > MAX_IMAGE_SIZE) return null;

        const fileName = `${baseName}.${imageExtension(url, contentType)}`;
        fs.writeFileSync(path.join(MEDIA_DIR, fileName), buffer);
        return fileName;
    } catch (error) {
        console.error(`Fehler beim Herunterladen eines Bildes für die Webseite: ${error}`);
        return null;
    }
}

function deleteMedia(messageId) {
    for (const file of fs.readdirSync(MEDIA_DIR)) {
        if (file.startsWith(`${messageId}-`)) fs.rmSync(path.join(MEDIA_DIR, file), { force: true });
    }
}

// Gefolgte Beiträge verlinken auf das Original im anderen Server, eigene auf sich selbst
function sourceUrl(message) {
    const ref = message.reference;
    if (message.flags.has(MessageFlags.IsCrosspost) && ref?.messageId) {
        return `https://discord.com/channels/${ref.guildId}/${ref.channelId}/${ref.messageId}`;
    }
    return message.url;
}

// Wandelt eine Nachricht in Rohdaten für die Webseite um und lädt dabei alle Bilder herunter
async function serialize(message) {
    deleteMedia(message.id);
    let index = 0;

    const saveImage = async (media) => {
        if (!media?.url) return null;
        const baseName = `${message.id}-${index++}`;
        const file = await downloadImage(media.url, baseName)
            ?? (media.proxyURL ? await downloadImage(media.proxyURL, baseName) : null);
        return file ? { file, width: media.width ?? null, height: media.height ?? null } : null;
    };

    const attachments = [];
    for (const attachment of message.attachments.values()) {
        if (!attachment.contentType?.startsWith('image/')) continue;
        const saved = await saveImage(attachment);
        if (saved) attachments.push(saved);
    }

    const embeds = [];
    for (const embed of message.embeds) {
        embeds.push({
            type: embed.data.type ?? 'rich',
            title: embed.title,
            description: embed.description,
            url: embed.url,
            color: embed.hexColor,
            author: embed.author?.name ?? null,
            footer: embed.footer?.text ?? null,
            timestamp: embed.timestamp,
            fields: embed.fields.map(({ name, value, inline }) => ({ name, value, inline: Boolean(inline) })),
            image: await saveImage(embed.image),
            thumbnail: await saveImage(embed.thumbnail),
        });
    }

    return {
        message_id: message.id,
        guild_id: message.guildId,
        channel_id: message.channelId,
        url: sourceUrl(message),
        author_name: message.member?.displayName ?? message.author.displayName,
        author_avatar: message.author.displayAvatarURL({ size: 128 }),
        content: message.content,
        clean_content: message.cleanContent,
        embeds: JSON.stringify(embeds),
        attachments: JSON.stringify(attachments),
        created_at: message.createdTimestamp,
        edited_at: message.editedTimestamp ?? null,
    };
}

function removeMessage(messageId) {
    db.prepare('DELETE FROM web_announcements WHERE message_id = ?').run(messageId);
    deleteMedia(messageId);
}

function removeChannelEntries(channelId) {
    const rows = db.prepare('SELECT message_id FROM web_announcements WHERE channel_id = ?').all(channelId);
    for (const { message_id } of rows) removeMessage(message_id);
}

async function saveMessage(message) {
    if (!isPost(message)) return removeMessage(message.id);

    const entry = await serialize(message);
    db.prepare(`
        INSERT INTO web_announcements
            (message_id, guild_id, channel_id, url, author_name, author_avatar, content, clean_content, embeds, attachments, created_at, edited_at)
        VALUES
            (@message_id, @guild_id, @channel_id, @url, @author_name, @author_avatar, @content, @clean_content, @embeds, @attachments, @created_at, @edited_at)
        ON CONFLICT(message_id) DO UPDATE SET
            url = excluded.url, author_name = excluded.author_name, author_avatar = excluded.author_avatar,
            content = excluded.content, clean_content = excluded.clean_content, embeds = excluded.embeds,
            attachments = excluded.attachments, edited_at = excluded.edited_at
    `).run(entry);
}

// Gleicht die letzten Beiträge eines Kanals ab und gibt zurück, wie viele es sind
async function syncChannel(channel) {
    const messages = await channel.messages.fetch({ limit: SYNC_LIMIT });
    const posts = messages.filter(isPost);
    const getEntry = db.prepare('SELECT edited_at FROM web_announcements WHERE message_id = ?');

    for (const message of posts.values()) {
        const entry = getEntry.get(message.id);
        if (entry && entry.edited_at === (message.editedTimestamp ?? null)) continue;
        await saveMessage(message);
    }

    // Was im abgefragten Zeitraum nicht mehr existiert, wurde gelöscht, während der Bot offline war
    const oldest = messages.size < SYNC_LIMIT ? 0 : Math.min(...messages.map(m => m.createdTimestamp));
    const stored = db.prepare('SELECT message_id FROM web_announcements WHERE channel_id = ? AND created_at >= ?').all(channel.id, oldest);
    for (const { message_id } of stored) {
        if (!posts.has(message_id)) removeMessage(message_id);
    }

    return posts.size;
}

async function syncAllFeeds(client) {
    const configs = db.prepare('SELECT * FROM web_feed_config').all();

    for (const config of configs) {
        try {
            const channel = await client.channels.fetch(config.channel_id);
            await syncChannel(channel);
        } catch (error) {
            // 10003 = Unknown Channel: Kanal wurde gelöscht, Feed abschalten
            if (error.code === 10003) {
                db.prepare('DELETE FROM web_feed_config WHERE guild_id = ?').run(config.guild_id);
                removeChannelEntries(config.channel_id);
                console.warn(`Web-Feed-Kanal (Guild ${config.guild_id}) existiert nicht mehr, Feed wurde abgeschaltet.`);
                continue;
            }
            console.error(`Fehler beim Abgleich des Web-Feeds (Guild ${config.guild_id}): ${error}`);
        }
    }
}

async function handleFeedMessage(message) {
    if (!isFeedChannel(message.channelId)) return;
    if (message.partial) message = await message.fetch();
    await saveMessage(message);
}

function handleFeedDelete(message) {
    if (!isFeedChannel(message.channelId)) return;
    removeMessage(message.id);
}

module.exports = { handleFeedMessage, handleFeedDelete, syncChannel, syncAllFeeds, removeChannelEntries };
