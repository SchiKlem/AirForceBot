const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const db = require('./database.js');

const COLOR = '#8B0000';

function isImage(attachment) {
    return attachment.contentType?.startsWith('image/');
}

function messageUrl(quote) {
    return `https://discord.com/channels/${quote.guild_id}/${quote.channel_id}/${quote.message_id}`;
}

// Discord-Bild-Links laufen nach einiger Zeit ab, deshalb holen wir sie bei jeder Anzeige frisch aus der Originalnachricht
async function fetchImageUrl(guild, quote) {
    if (!quote.has_image) return null;
    const channel = await guild.channels.fetch(quote.channel_id).catch(() => null);
    const message = await channel?.messages.fetch(quote.message_id).catch(() => null);
    return message?.attachments.find(isImage)?.url ?? null;
}

async function buildQuoteMessage(guild, quote, filterUserId = null) {
    const author = await guild.client.users.fetch(quote.author_id).catch(() => null);
    const imageUrl = await fetchImageUrl(guild, quote);
    const createdAt = Math.floor(quote.created_at / 1000);

    const text = quote.content.length > 3500 ? quote.content.slice(0, 3500) + '…' : quote.content;
    const lines = [];
    if (text) lines.push(`„${text}“`, '');
    lines.push(`— **${quote.author_name}**, <t:${createdAt}:D>`);

    const embed = new EmbedBuilder()
        .setColor(COLOR)
        .setAuthor({ name: quote.author_name, iconURL: author?.displayAvatarURL() ?? undefined })
        .setDescription(lines.join('\n'))
        .setFooter({ text: `Zitat #${quote.id} • gespeichert von ${quote.saved_by_name}` });

    if (imageUrl) embed.setImage(imageUrl);

    const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId(`quote_random_${filterUserId ?? 'all'}_${quote.id}`)
            .setLabel('Noch eins')
            .setEmoji('🎲')
            .setStyle(ButtonStyle.Secondary),
        new ButtonBuilder()
            .setLabel('Zur Nachricht')
            .setStyle(ButtonStyle.Link)
            .setURL(messageUrl(quote)),
    );

    return { embeds: [embed], components: [row] };
}

// Zufälliges Zitat, wenn möglich nicht dasselbe wie gerade eben
function getRandomQuote(guildId, userId = null, excludeId = null) {
    const userFilter = userId ? 'AND author_id = ?' : '';
    const params = userId ? [guildId, userId] : [guildId];

    if (excludeId) {
        const other = db.prepare(`SELECT * FROM quotes WHERE guild_id = ? ${userFilter} AND id != ? ORDER BY RANDOM() LIMIT 1`)
            .get(...params, excludeId);
        if (other) return other;
    }
    return db.prepare(`SELECT * FROM quotes WHERE guild_id = ? ${userFilter} ORDER BY RANDOM() LIMIT 1`).get(...params);
}

async function handleQuoteInteraction(interaction) {
    // Button "Noch eins": quote_random_<userId|all>_<letzteId>
    if (interaction.isButton() && interaction.customId.startsWith('quote_random_')) {
        const [, , filter, lastId] = interaction.customId.split('_');
        const userId = filter === 'all' ? null : filter;
        const quote = getRandomQuote(interaction.guild.id, userId, Number(lastId));

        if (!quote) {
            return interaction.reply({ content: '❌ Hier gibt es keine Zitate mehr.', ephemeral: true });
        }

        await interaction.deferUpdate();
        return interaction.editReply(await buildQuoteMessage(interaction.guild, quote, userId));
    }
}

module.exports = { buildQuoteMessage, getRandomQuote, handleQuoteInteraction, isImage };
