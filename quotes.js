const {
    EmbedBuilder,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    ModalBuilder,
    LabelBuilder,
    TextInputBuilder,
    TextInputStyle,
    UserSelectMenuBuilder,
} = require('discord.js');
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
    const signature = quote.context
        ? `— **${quote.author_name}**, ${quote.context} (<t:${createdAt}:D>)`
        : `— **${quote.author_name}**, <t:${createdAt}:D>`;
    const lines = [];
    if (text) lines.push(`„${text}“`, '');
    lines.push(signature);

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
    );

    // Zitate aus dem Formular haben keine Originalnachricht
    if (quote.message_id) {
        row.addComponents(
            new ButtonBuilder()
                .setLabel('Zur Nachricht')
                .setStyle(ButtonStyle.Link)
                .setURL(messageUrl(quote)),
        );
    }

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

function buildPanel(guildId) {
    const count = db.prepare('SELECT COUNT(*) AS n FROM quotes WHERE guild_id = ?').get(guildId).n;

    const embed = new EmbedBuilder()
        .setColor(COLOR)
        .setTitle('💬 Zitate-Wand')
        .setDescription(
            'Jemand hat etwas gesagt, das man nicht vergessen darf? Halte es hier fest.\n\n' +
            '**➕ Zitat hinzufügen** öffnet ein Formular.\n' +
            '**🎲 Zufälliges Zitat** zeigt dir ein Zitat aus dem Archiv.\n\n' +
            '-# Chat-Nachrichten kannst du auch per Rechtsklick → Apps → Zitat speichern festhalten.'
        )
        .setFooter({ text: `${count} ${count === 1 ? 'Zitat' : 'Zitate'} im Archiv` });

    const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId('quote_panel_add')
            .setLabel('Zitat hinzufügen')
            .setEmoji('➕')
            .setStyle(ButtonStyle.Primary),
        new ButtonBuilder()
            .setCustomId('quote_panel_random')
            .setLabel('Zufälliges Zitat')
            .setEmoji('🎲')
            .setStyle(ButtonStyle.Secondary),
    );

    return { embeds: [embed], components: [row] };
}

// Löscht das alte Panel und postet es neu, damit es immer ganz unten im Kanal steht
async function repostPanel(guild, channel) {
    const config = db.prepare('SELECT * FROM quote_config WHERE guild_id = ?').get(guild.id);
    if (config?.panel_message_id) {
        const old = await channel.messages.fetch(config.panel_message_id).catch(() => null);
        await old?.delete().catch(() => null);
    }

    const panel = await channel.send(buildPanel(guild.id));
    db.prepare('UPDATE quote_config SET panel_message_id = ? WHERE guild_id = ?').run(panel.id, guild.id);
    return panel;
}

// Neues Zitat in die Zitate-Wand posten. Gibt die Nachricht zurück, oder null, wenn es keine Wand gibt
async function postToWall(guild, quote, savedByName) {
    const config = db.prepare('SELECT * FROM quote_config WHERE guild_id = ?').get(guild.id);
    const wall = config && await guild.channels.fetch(config.channel_id).catch(() => null);
    if (!wall) return null;

    try {
        const posted = await wall.send({
            content: `📌 **${savedByName}** hat ein Zitat gespeichert:`,
            ...await buildQuoteMessage(guild, quote),
        });
        await repostPanel(guild, wall);
        return posted;
    } catch (error) {
        console.error(`Zitat konnte nicht in die Zitate-Wand gepostet werden (Guild ${guild.id}): ${error}`);
        return null;
    }
}

function saveQuote(fields) {
    const result = db.prepare(`
        INSERT INTO quotes (guild_id, channel_id, message_id, author_id, author_name, content, context, has_image, created_at, saved_by_id, saved_by_name, saved_at)
        VALUES (@guild_id, @channel_id, @message_id, @author_id, @author_name, @content, @context, @has_image, @created_at, @saved_by_id, @saved_by_name, @saved_at)
    `).run({ channel_id: null, message_id: null, context: null, has_image: 0, saved_at: Date.now(), ...fields });

    return db.prepare('SELECT * FROM quotes WHERE id = ?').get(result.lastInsertRowid);
}

function buildAddModal() {
    return new ModalBuilder()
        .setCustomId('quote_add_modal')
        .setTitle('Zitat hinzufügen')
        .addLabelComponents(
            new LabelBuilder()
                .setLabel('Wer hat\'s gesagt?')
                .setUserSelectMenuComponent(
                    new UserSelectMenuBuilder()
                        .setCustomId('quote_person')
                        .setMinValues(1)
                        .setMaxValues(1),
                ),
            new LabelBuilder()
                .setLabel('Zitat')
                .setTextInputComponent(
                    new TextInputBuilder()
                        .setCustomId('quote_text')
                        .setStyle(TextInputStyle.Paragraph)
                        .setMaxLength(1000)
                        .setRequired(true),
                ),
            new LabelBuilder()
                .setLabel('Kontext (optional)')
                .setDescription('Wann oder wobei wurde es gesagt?')
                .setTextInputComponent(
                    new TextInputBuilder()
                        .setCustomId('quote_context')
                        .setStyle(TextInputStyle.Short)
                        .setPlaceholder('z. B. um 3 Uhr nachts im Voice')
                        .setMaxLength(100)
                        .setRequired(false),
                ),
        );
}

async function handleQuoteInteraction(interaction) {
    // Panel-Button: Formular öffnen
    if (interaction.isButton() && interaction.customId === 'quote_panel_add') {
        return interaction.showModal(buildAddModal());
    }

    // Panel-Button: zufälliges Zitat, nur für den Klickenden sichtbar
    if (interaction.isButton() && interaction.customId === 'quote_panel_random') {
        const quote = getRandomQuote(interaction.guild.id);
        if (!quote) {
            return interaction.reply({ content: '❌ Es gibt noch keine Zitate. Sei der Erste!', ephemeral: true });
        }
        await interaction.deferReply({ ephemeral: true });
        return interaction.editReply(await buildQuoteMessage(interaction.guild, quote));
    }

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

    // Formular abgeschickt
    if (interaction.isModalSubmit() && interaction.customId === 'quote_add_modal') {
        const user = interaction.fields.getSelectedUsers('quote_person', true).first();
        const member = interaction.fields.getSelectedMembers('quote_person')?.first();
        const text = interaction.fields.getTextInputValue('quote_text').trim();
        const context = interaction.fields.getTextInputValue('quote_context').trim() || null;

        await interaction.deferReply({ ephemeral: true });

        const quote = saveQuote({
            guild_id: interaction.guild.id,
            author_id: user.id,
            author_name: member?.displayName ?? user.displayName,
            content: text,
            context,
            created_at: Date.now(),
            saved_by_id: interaction.user.id,
            saved_by_name: interaction.member.displayName,
        });

        const posted = await postToWall(interaction.guild, quote, interaction.member.displayName);
        if (posted) {
            return interaction.editReply({ content: `✅ Gespeichert als **Zitat #${quote.id}**.` });
        }

        // Keine Zitate-Wand eingerichtet: Zitat direkt hier zeigen
        await interaction.editReply({ content: `✅ Gespeichert als **Zitat #${quote.id}**.` });
        return interaction.channel.send({
            content: `📌 **${interaction.member.displayName}** hat ein Zitat gespeichert:`,
            ...await buildQuoteMessage(interaction.guild, quote),
        }).catch(() => null);
    }
}

module.exports = { buildQuoteMessage, buildPanel, getRandomQuote, handleQuoteInteraction, isImage, postToWall, repostPanel, saveQuote };
